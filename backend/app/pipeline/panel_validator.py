"""
Stage 4: Solar Panel Validation.

Determines whether the input (or selected ROI) contains a recognizable solar
photovoltaic panel before running clean/soiled classification so unrelated
objects are not confidently misclassified.

Uses a transparent multi-cue computer-vision scoring method:
  1. Orthogonal grid & busbar line coherence (Hough line segments)
  2. Regular cell-grid periodicity (1D autocorrelation of directional edges)
  3. Photovoltaic silicon + dust chromatic surface profile (HSV/Lab cues)
  4. Non-blank structural edge density (rejects blank walls / covered lenses)

If a scene scores below the configured threshold, the user can interactively
draw/select the panel region (ROI) or explicitly confirm that a solar panel is
present.
"""

from __future__ import annotations

import math
from typing import Optional

import cv2
import numpy as np

from ..schemas import PanelValidationResult, RoiBox


def _autocorr_periodicity(signal: np.ndarray) -> float:
    """Measure periodicity strength of a 1D edge projection in [0, 1]."""
    n = len(signal)
    if n < 32:
        return 0.0
    centered = signal.astype(np.float32) - float(np.mean(signal))
    std = float(np.std(centered))
    if std < 1e-4:
        return 0.0
    centered /= std
    corr = np.correlate(centered, centered, mode="full")[n - 1 :]
    corr = corr / (corr[0] + 1e-6)
    min_lag = max(6, n // 14)
    max_lag = max(min_lag + 2, n // 2)
    segment = corr[min_lag:max_lag]
    if len(segment) == 0:
        return 0.0
    peak = float(np.max(segment))
    return float(np.clip((peak - 0.06) / 0.34, 0.0, 1.0))


def validate_solar_panel(
    analysis_rgb: np.ndarray,
    threshold: float = 0.42,
    manual_confirmed: bool = False,
    roi: Optional[RoiBox] = None,
    enabled: bool = True,
) -> PanelValidationResult:
    """Score likelihood that the image region shows a photovoltaic solar panel."""
    work = cv2.resize(analysis_rgb, (256, 256), interpolation=cv2.INTER_AREA)
    gray = cv2.cvtColor(work, cv2.COLOR_RGB2GRAY)

    # 1. Edge density (rejects flat walls, covered lens, single-color blanks)
    edges = cv2.Canny(gray, 40, 120)
    edge_density = float(np.mean(edges > 0))
    if edge_density < 0.006:
        structure_presence = edge_density / 0.006 * 0.25
    elif edge_density > 0.36:
        # Very noisy high-frequency clutter (foliage, carpet, text page)
        structure_presence = max(0.2, 1.0 - (edge_density - 0.36) * 2.2)
    else:
        structure_presence = 1.0

    # 2. Orthogonal line detection (PV frames, cell gaps, busbars)
    lines = cv2.HoughLinesP(edges, 1, np.pi / 180.0, threshold=34, minLineLength=28, maxLineGap=10)
    ortho_lengths = 0.0
    total_lines = 0
    ortho_lines = 0
    has_horiz = False
    has_vert = False
    if lines is not None:
        for line in np.asarray(lines).reshape(-1, 4):
            x1, y1, x2, y2 = line
            dx = x2 - x1
            dy = y2 - y1
            length = math.hypot(dx, dy)
            angle = abs(math.degrees(math.atan2(dy, dx)))
            total_lines += 1
            if angle <= 15.0 or angle >= 165.0:
                ortho_lines += 1
                ortho_lengths += length
                has_horiz = True
            elif 75.0 <= angle <= 105.0:
                ortho_lines += 1
                ortho_lengths += length
                has_vert = True

    ortho_ratio = (ortho_lines / total_lines) if total_lines > 0 else 0.0
    length_score = min(1.0, ortho_lengths / 950.0)
    cross_bonus = 0.20 if (has_horiz and has_vert) else 0.0
    grid_score = float(np.clip(0.50 * length_score + 0.35 * ortho_ratio + cross_bonus, 0.0, 1.0))

    # 3. Regular grid periodicity along X and Y axes
    gx = np.abs(cv2.Sobel(gray, cv2.CV_32F, 1, 0, ksize=3))
    gy = np.abs(cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3))
    px = _autocorr_periodicity(np.mean(gx, axis=0))
    py = _autocorr_periodicity(np.mean(gy, axis=1))
    periodicity_score = float(np.clip(0.5 * (px + py) + 0.25 * max(px, py), 0.0, 1.0))

    # 4. Chromatic PV surface envelope (silicon blues/slates/blacks + earthy dust tones)
    hsv = cv2.cvtColor(work, cv2.COLOR_RGB2HSV)
    h_ch = hsv[:, :, 0]
    s_ch = hsv[:, :, 1]
    v_ch = hsv[:, :, 2]

    # Blue/indigo PV silicon
    pv_blue = (h_ch >= 90) & (h_ch <= 135) & (s_ch >= 28) & (v_ch >= 18) & (v_ch <= 235)
    # Dark monocrystalline slate/black cells
    pv_dark = (v_ch <= 85) & (s_ch <= 95)
    # Neutral/silver busbars & aluminum frame or beige/tan/gray dust overlay
    dust_or_frame = ((h_ch >= 8) & (h_ch <= 32) & (s_ch <= 135) & (v_ch >= 60)) | (s_ch <= 45)
    # Vivid non-PV colors (bright green leaves, neon pink/red, bright orange)
    non_pv_vivid = ((h_ch >= 38) & (h_ch <= 86) & (s_ch >= 75)) | ((h_ch <= 6) & (s_ch >= 130)) | ((h_ch >= 145) & (s_ch >= 95))

    pv_match_ratio = float(np.mean(pv_blue | pv_dark | dust_or_frame))
    non_pv_ratio = float(np.mean(non_pv_vivid))
    surface_score = float(np.clip((pv_match_ratio - 0.25) / 0.60 - non_pv_ratio * 1.4, 0.0, 1.0))

    # Weighted fusion
    panel_confidence = float(
        np.clip(
            structure_presence * (0.38 * grid_score + 0.24 * periodicity_score + 0.38 * surface_score),
            0.0,
            1.0,
        )
    )

    cues = {
        "grid_line_score": round(grid_score, 3),
        "periodicity_score": round(periodicity_score, 3),
        "surface_profile_score": round(surface_score, 3),
        "structure_presence": round(structure_presence, 3),
    }

    if not enabled:
        return PanelValidationResult(
            is_panel_detected=True,
            panel_confidence=round(panel_confidence, 3),
            manual_confirmed=manual_confirmed,
            roi_used=roi,
            cues=cues,
            message="Automatic panel validation is bypassed in Settings; proceeding to classification.",
        )

    if manual_confirmed:
        return PanelValidationResult(
            is_panel_detected=True,
            panel_confidence=round(panel_confidence, 3),
            manual_confirmed=True,
            roi_used=roi,
            cues=cues,
            message="Solar panel region manually confirmed by operator.",
        )

    detected = panel_confidence >= threshold
    if detected:
        msg = (
            f"Photovoltaic module structure verified (score {panel_confidence:.2f} >= {threshold:.2f})."
        )
    else:
        msg = (
            f"Could not reliably confirm a solar panel in frame (score {panel_confidence:.2f} < {threshold:.2f}). "
            "Select the panel region manually or confirm panel presence to run classification."
        )

    return PanelValidationResult(
        is_panel_detected=detected,
        panel_confidence=round(panel_confidence, 3),
        manual_confirmed=False,
        roi_used=roi,
        cues=cues,
        message=msg,
    )
