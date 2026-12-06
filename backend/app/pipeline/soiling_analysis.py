"""
Stage 6: Visible Soiling Coverage Estimation & Visual Overlay Rendering.

Combines optical surface contamination cues (earthy/dusty chromatic deviation,
desaturated particulate film, and local contrast attenuation relative to clean
PV silicon cells) with the MobileNetV3 spatial activation map to:
  1. Estimate visible soiling coverage percentage (0-100%) within the panel ROI.
  2. Render an inspection overlay image highlighting suspected soiling zones.

Note: Optical coverage is a visual inspection aid and does not directly measure
electrical power output loss.
"""

from __future__ import annotations

from typing import Optional, Tuple

import cv2
import numpy as np


def estimate_soiling_and_render_overlay(
    original_rgb: np.ndarray,
    analysis_rgb: np.ndarray,
    roi_pixels: Tuple[int, int, int, int],
    cam_heatmap: np.ndarray,
    prediction_label: str,
    soiled_probability: float,
) -> Tuple[Optional[float], np.ndarray]:
    """
    Estimate visible soiling coverage (%) and generate visual overlay image (RGB uint8).
    """
    x1, y1, x2, y2 = roi_pixels
    roi_h, roi_w = analysis_rgb.shape[:2]

    # Work at 224x224 for fast, deterministic optical analysis
    small = cv2.resize(analysis_rgb, (224, 224), interpolation=cv2.INTER_AREA)
    hsv = cv2.cvtColor(small, cv2.COLOR_RGB2HSV)
    lab = cv2.cvtColor(small, cv2.COLOR_RGB2LAB)

    h_ch = hsv[:, :, 0].astype(np.float32)
    s_ch = hsv[:, :, 1].astype(np.float32)
    v_ch = hsv[:, :, 2].astype(np.float32)
    l_ch = lab[:, :, 0].astype(np.float32)
    b_ch = lab[:, :, 2].astype(np.float32)  # yellow (+) vs blue (-)

    # Clean silicon cells typically have negative Lab-b (blue) or low luminance (black mono).
    # Dust, sand, pollen, mud, and bird droppings shift pixels toward positive b (yellow/tan)
    # and/or higher desaturated lightness without specular highlight saturation.
    yellow_shift = np.clip((b_ch - 122.0) / 28.0, 0.0, 1.0)
    chalk_or_bird = np.clip((l_ch - 155.0) / 55.0, 0.0, 1.0) * np.clip(1.0 - s_ch / 140.0, 0.0, 1.0)
    matte_film = np.clip((v_ch - 95.0) / 90.0, 0.0, 1.0) * np.clip((110.0 - s_ch) / 110.0, 0.0, 1.0) * np.clip((b_ch - 115.0) / 25.0, 0.0, 1.0)

    # Ignore narrow metallic silver busbars/frames using morphological opening
    optical_score = np.maximum.reduce([yellow_shift, chalk_or_bird * 0.9, matte_film * 0.85])
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    optical_score = cv2.morphologyEx(optical_score, cv2.MORPH_OPEN, kernel)
    optical_score = cv2.GaussianBlur(optical_score, (9, 9), 2.0)

    # Fuse CNN spatial attention map with optical soiling cue
    fused = 0.65 * optical_score + 0.35 * (optical_score * (0.4 + 0.6 * cam_heatmap))
    fused = np.clip(fused, 0.0, 1.0)

    if prediction_label == "Clean":
        # Clean panels have negligible surface contamination
        raw_cov = float(np.mean(fused > 0.42) * 100.0)
        coverage_pct = round(min(4.5, raw_cov * 0.35), 1)
    elif prediction_label == "Uncertain":
        raw_cov = float(np.mean(fused > 0.28) * 100.0)
        coverage_pct = round(float(np.clip(raw_cov * soiled_probability, 2.0, 65.0)), 1)
    else:
        # Soiled: compute coverage from fused mask calibrated to realistic coverage range
        mask_strong = fused > 0.24
        mask_light = fused > 0.14
        cov_est = 0.65 * float(np.mean(mask_strong) * 100.0) + 0.35 * float(np.mean(mask_light) * 100.0)
        # Ensure a panel classified as Soiled reports at least minimal visible coverage
        coverage_pct = round(float(np.clip(cov_est * (0.75 + 0.35 * soiled_probability), 6.0, 96.5)), 1)

    # Render overlay onto copy of original image
    overlay = original_rgb.copy()
    roi_overlay = overlay[y1:y2, x1:x2].copy()

    # Resize fused heatmap back to ROI size
    heat_roi = cv2.resize(fused, (roi_w, roi_h), interpolation=cv2.INTER_CUBIC)

    if prediction_label in ("Soiled", "Uncertain"):
        # Create amber -> red heatmap tint for areas above threshold
        active_mask = np.clip((heat_roi - 0.18) / 0.62, 0.0, 1.0)
        if prediction_label == "Uncertain":
            active_mask *= 0.65

        heat_u8 = np.clip(active_mask * 255.0, 0, 255).astype(np.uint8)
        # Apply colormap (BGR -> RGB)
        colored_bgr = cv2.applyColorMap(heat_u8, cv2.COLORMAP_INFERNO)
        colored_rgb = cv2.cvtColor(colored_bgr, cv2.COLOR_BGR2RGB)

        alpha = (active_mask * 0.46)[:, :, None]
        blended = roi_overlay.astype(np.float32) * (1.0 - alpha) + colored_rgb.astype(np.float32) * alpha
        roi_overlay = np.clip(blended, 0, 255).astype(np.uint8)

        # Draw crisp amber contour outlines around strong contamination pockets
        contour_bin = (heat_roi > 0.32).astype(np.uint8) * 255
        contours, _ = cv2.findContours(contour_bin, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        big_contours = [c for c in contours if cv2.contourArea(c) > max(40, (roi_w * roi_h) * 0.002)]
        cv2.drawContours(roi_overlay, big_contours, -1, (245, 158, 11), thickness=max(1, min(3, roi_w // 220)))

        overlay[y1:y2, x1:x2] = roi_overlay

    # Draw subtle ROI box indicator if user cropped a sub-region
    orig_h, orig_w = original_rgb.shape[:2]
    if (x1, y1, x2, y2) != (0, 0, orig_w, orig_h):
        box_color = (16, 185, 129) if prediction_label == "Clean" else (245, 158, 11)
        cv2.rectangle(overlay, (x1, y1), (x2 - 1, y2 - 1), box_color, thickness=max(2, orig_w // 240))

    return coverage_pct, overlay
