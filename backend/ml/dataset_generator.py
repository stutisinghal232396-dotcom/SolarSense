"""
SolarLens AI — Synthetic PV Panel Dataset & Reference Sample Generator.

Generates physically inspired clean and soiled photovoltaic (PV) panel images
with varied cell types (monocrystalline, polycrystalline, all-black), camera
perspectives, specular glare, shadows, and realistic contamination patterns
(dry dust film, patchy sand, mud streaks, pollen, and bird droppings).

Also outputs a CSV manifest with ground-truth labels and exact soiling coverage
percentages for classifier fine-tuning and coverage estimator calibration.
"""

from __future__ import annotations

import csv
import math
import random
from pathlib import Path
from typing import Tuple

import cv2
import numpy as np


def _apply_perspective(img: np.ndarray, mask: np.ndarray | None, rng: random.Random) -> Tuple[np.ndarray, np.ndarray | None]:
    """Apply mild realistic camera perspective tilt and zoom."""
    h, w = img.shape[:2]
    margin = 0.10
    src = np.float32([[0, 0], [w, 0], [w, h], [0, h]])
    dx = [rng.uniform(-margin, margin) * w for _ in range(4)]
    dy = [rng.uniform(-margin, margin) * h for _ in range(4)]
    # Zoom slightly inward so borders stay filled via reflect/border replication
    dst = np.float32([
        [dx[0], dy[0]],
        [w + dx[1], dy[1]],
        [w + dx[2], h + dy[2]],
        [dx[3], h + dy[3]],
    ])
    M = cv2.getPerspectiveTransform(src, dst)
    warped = cv2.warpPerspective(img, M, (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT_101)
    warped_mask = None
    if mask is not None:
        warped_mask = cv2.warpPerspective(mask, M, (w, h), flags=cv2.INTER_NEAREST, borderMode=cv2.BORDER_REFLECT_101)
    return warped, warped_mask


def _render_base_pv_panel(size: int, rng: random.Random, np_rng: np.random.Generator) -> np.ndarray:
    """Render a realistic PV panel surface (monocrystalline, polycrystalline, or all-black)."""
    panel_type = rng.choice(["mono_blue", "poly_blue", "mono_black"])
    # Render slightly oversized then perspective-warp to avoid edge artifacts
    canvas = np.zeros((size, size, 3), dtype=np.float32)

    if panel_type == "mono_blue":
        base_color = np.array([rng.uniform(18, 32), rng.uniform(42, 68), rng.uniform(95, 138)], dtype=np.float32)  # RGB
        backsheet_color = np.array([218, 224, 232], dtype=np.float32) if rng.random() < 0.7 else np.array([28, 32, 40], dtype=np.float32)
        grid_color = np.array([185, 198, 215], dtype=np.float32)
    elif panel_type == "poly_blue":
        base_color = np.array([rng.uniform(20, 38), rng.uniform(55, 92), rng.uniform(128, 178)], dtype=np.float32)
        backsheet_color = np.array([212, 218, 226], dtype=np.float32)
        grid_color = np.array([192, 205, 220], dtype=np.float32)
    else:  # mono_black
        base_color = np.array([rng.uniform(16, 28), rng.uniform(22, 34), rng.uniform(34, 52)], dtype=np.float32)
        backsheet_color = np.array([14, 18, 24], dtype=np.float32)
        grid_color = np.array([88, 96, 110], dtype=np.float32)

    canvas[:, :] = base_color

    # Polycrystalline silicon grain mottling
    if panel_type == "poly_blue":
        grain_low = np_rng.normal(0, 14, (size // 12, size // 12)).astype(np.float32)
        grain = cv2.resize(grain_low, (size, size), interpolation=cv2.INTER_NEAREST)
        grain = cv2.GaussianBlur(grain, (5, 5), 1.2)
        # Subtle blue/cyan crystalline variance
        canvas[:, :, 0] += grain * 0.45
        canvas[:, :, 1] += grain * 0.65
        canvas[:, :, 2] += grain * 1.15
    else:
        # Subtle wafer sheen
        sheen = np_rng.normal(0, 3.0, (size, size, 1)).astype(np.float32)
        canvas += sheen

    # Cell grid dimensions (zoomed in or full module view)
    cols = rng.choice([3, 4, 5, 6])
    rows = rng.choice([3, 4, 5, 6])
    cell_w = size / cols
    cell_h = size / rows
    gap = max(2, int(size * 0.012))

    # Draw cell gaps / backsheet lines and monocrystalline corner chamfers
    for r in range(rows + 1):
        y = int(round(r * cell_h))
        cv2.line(canvas, (0, y), (size, y), backsheet_color.tolist(), thickness=gap)
    for c in range(cols + 1):
        x = int(round(c * cell_w))
        cv2.line(canvas, (x, 0), (x, size), backsheet_color.tolist(), thickness=gap)

    # Monocrystalline corner diamonds on cell intersections
    if panel_type in ("mono_blue", "mono_black"):
        chamfer = max(3, int(min(cell_w, cell_h) * 0.14))
        for r in range(rows + 1):
            for c in range(cols + 1):
                cx = int(round(c * cell_w))
                cy = int(round(r * cell_h))
                pts = np.array([
                    [cx, cy - chamfer],
                    [cx + chamfer, cy],
                    [cx, cy + chamfer],
                    [cx - chamfer, cy],
                ], dtype=np.int32)
                cv2.fillPoly(canvas, [pts], backsheet_color.tolist())

    # Draw horizontal busbars and subtle vertical fingers inside each cell
    busbars_per_cell = rng.choice([2, 3, 4])
    for r in range(rows):
        y0 = int(round(r * cell_h))
        y1 = int(round((r + 1) * cell_h))
        for b in range(1, busbars_per_cell + 1):
            by = int(y0 + (y1 - y0) * (b / (busbars_per_cell + 1)))
            cv2.line(canvas, (0, by), (size, by), grid_color.tolist(), thickness=max(1, size // 220))

    # Fine vertical silver fingers (subtle)
    finger_step = max(5, int(cell_w / 10))
    finger_color = (base_color * 0.78 + grid_color * 0.22).tolist()
    for x in range(0, size, finger_step):
        cv2.line(canvas, (x, 0), (x, size), finger_color, thickness=1)

    # Optional aluminum frame border (45% of samples)
    if rng.random() < 0.45:
        frame_w = rng.randint(max(6, size // 30), max(12, size // 14))
        frame_col = (182, 188, 196) if panel_type != "mono_black" else (38, 42, 48)
        cv2.rectangle(canvas, (0, 0), (size - 1, size - 1), frame_col, thickness=frame_w * 2)
        cv2.rectangle(canvas, (frame_w, frame_w), (size - frame_w, size - frame_w), (95, 102, 112), thickness=2)

    return np.clip(canvas, 0, 255).astype(np.uint8)


def _add_lighting_and_shadows(img: np.ndarray, rng: random.Random, np_rng: np.random.Generator) -> np.ndarray:
    """Add realistic sky reflection gradients, specular glare, or clean shadows."""
    h, w = img.shape[:2]
    out = img.astype(np.float32)

    # Smooth illumination gradient
    gx = np.linspace(rng.uniform(-0.18, 0.18), rng.uniform(-0.18, 0.18), w, dtype=np.float32)
    gy = np.linspace(rng.uniform(-0.18, 0.18), rng.uniform(-0.18, 0.18), h, dtype=np.float32)
    grad = 1.0 + gy[:, None] + gx[None, :]
    out *= grad[:, :, None]

    # Optional specular sky/sun sheen on glass (happens on BOTH clean and soiled panels)
    if rng.random() < 0.55:
        cx = rng.uniform(0.1, 0.9) * w
        cy = rng.uniform(0.1, 0.9) * h
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        sigma_x = rng.uniform(0.2, 0.55) * w
        sigma_y = rng.uniform(0.15, 0.45) * h
        glare = np.exp(-(((xx - cx) ** 2) / (2 * sigma_x ** 2) + ((yy - cy) ** 2) / (2 * sigma_y ** 2)))
        intensity = rng.uniform(18, 62)
        out += glare[:, :, None] * intensity

    # Optional cast shadow (clean panels often have tree/pole shadows — must not confuse model!)
    if rng.random() < 0.30:
        shadow_mask = np.ones((h, w), dtype=np.float32)
        angle = rng.uniform(0, math.pi)
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        proj = (xx - w / 2) * math.cos(angle) + (yy - h / 2) * math.sin(angle)
        offset = rng.uniform(-w * 0.2, w * 0.2)
        softness = rng.uniform(6.0, 24.0)
        transition = 1.0 / (1.0 + np.exp(-(proj - offset) / softness))
        darkness = rng.uniform(0.45, 0.72)
        shadow_mask = darkness + (1.0 - darkness) * transition
        out *= shadow_mask[:, :, None]

    # Sensor noise
    noise = np_rng.normal(0, rng.uniform(1.5, 4.5), out.shape).astype(np.float32)
    out += noise
    return np.clip(out, 0, 255).astype(np.uint8)


def _fractal_noise(h: int, w: int, np_rng: np.random.Generator) -> np.ndarray:
    """Multi-octave 2D noise in [0, 1] for realistic dust/sand distribution."""
    acc = np.zeros((h, w), dtype=np.float32)
    weights = [0.50, 0.28, 0.14, 0.08]
    scales = [6, 14, 32, 64]
    for weight, sc in zip(weights, scales):
        small = np_rng.uniform(0.0, 1.0, (max(2, sc), max(2, sc))).astype(np.float32)
        up = cv2.resize(small, (w, h), interpolation=cv2.INTER_CUBIC)
        acc += weight * up
    acc = (acc - acc.min()) / (acc.max() - acc.min() + 1e-6)
    return acc


def _apply_soiling(
    img: np.ndarray,
    rng: random.Random,
    np_rng: np.random.Generator,
    severity: str | None = None,
) -> Tuple[np.ndarray, float]:
    """
    Overlay realistic dust, sand, mud streaks, pollen, or bird droppings.
    Returns (soiled_rgb, coverage_percent_0_to_100).
    """
    h, w = img.shape[:2]
    out = img.astype(np.float32)
    alpha_map = np.zeros((h, w), dtype=np.float32)

    if severity is None:
        severity = rng.choices(["light", "moderate", "heavy"], weights=[0.28, 0.42, 0.30])[0]

    mode = rng.choice(["dust_film", "patchy_sand", "bird_droppings", "mud_streaks", "mixed"])

    # Choose realistic particulate tint (RGB)
    dust_palettes = [
        np.array([186, 166, 134], dtype=np.float32),  # dry beige sand
        np.array([158, 136, 108], dtype=np.float32),  # earthy brown dust
        np.array([178, 174, 164], dtype=np.float32),  # grey urban particulate
        np.array([196, 178, 112], dtype=np.float32),  # yellow-tan pollen/desert dust
        np.array([164, 122, 98], dtype=np.float32),   # red-clay dust
    ]
    dust_color = rng.choice(dust_palettes) + np_rng.normal(0, 8, 3).astype(np.float32)
    dust_color = np.clip(dust_color, 70, 235)

    # 1. Base dust haze / patchy dust
    if mode in ("dust_film", "patchy_sand", "mixed"):
        noise = _fractal_noise(h, w, np_rng)
        if severity == "light":
            thresh = rng.uniform(0.42, 0.56)
            max_alpha = rng.uniform(0.32, 0.50)
        elif severity == "moderate":
            thresh = rng.uniform(0.28, 0.44)
            max_alpha = rng.uniform(0.50, 0.72)
        else:
            thresh = rng.uniform(0.12, 0.28)
            max_alpha = rng.uniform(0.68, 0.90)

        dust_a = np.clip((noise - thresh) / max(0.18, 1.0 - thresh), 0.0, 1.0) * max_alpha

        # Edge accumulation bias (gravity settles dust along bottom rail)
        if rng.random() < 0.65:
            yy = np.linspace(0.25, 1.25, h, dtype=np.float32)[:, None]
            dust_a = np.clip(dust_a * yy, 0.0, max_alpha)

        # Fine grain speckle in dust
        speckle = np_rng.uniform(0.75, 1.25, (h, w)).astype(np.float32)
        dust_a = np.clip(dust_a * speckle, 0.0, 0.94)
        alpha_map = np.maximum(alpha_map, dust_a)

        dust_layer = np.broadcast_to(dust_color, (h, w, 3)).copy()
        dust_layer += np_rng.normal(0, 12.0, (h, w, 3)).astype(np.float32)
        dust_layer = np.clip(dust_layer, 0, 255)
        out = out * (1.0 - dust_a[:, :, None]) + dust_layer * dust_a[:, :, None]

    # 2. Mud / rain-runoff streaks
    if mode in ("mud_streaks", "mixed"):
        n_streaks = rng.randint(6, 18) if severity != "light" else rng.randint(3, 8)
        streak_mask = np.zeros((h, w), dtype=np.float32)
        for _ in range(n_streaks):
            sx = rng.randint(0, w - 1)
            sy = rng.randint(0, h // 2)
            ex = sx + rng.randint(-w // 8, w // 8)
            ey = min(h - 1, sy + rng.randint(h // 4, int(h * 0.85)))
            thickness = rng.randint(max(2, w // 80), max(5, w // 28))
            cv2.line(streak_mask, (sx, sy), (ex, ey), float(rng.uniform(0.45, 0.85)), thickness=thickness)
        # Dried water spots
        for _ in range(rng.randint(8, 25)):
            cx = rng.randint(0, w - 1)
            cy = rng.randint(0, h - 1)
            rad = rng.randint(max(3, w // 60), max(7, w // 24))
            cv2.circle(streak_mask, (cx, cy), rad, float(rng.uniform(0.35, 0.72)), thickness=max(1, rad // 3))
        streak_mask = cv2.GaussianBlur(streak_mask, (7, 7), 1.8)
        streak_mask = np.clip(streak_mask, 0.0, 0.85)
        alpha_map = np.maximum(alpha_map, streak_mask)
        mud_col = dust_color * 0.88
        out = out * (1.0 - streak_mask[:, :, None]) + mud_col * streak_mask[:, :, None]

    # 3. Bird droppings (high-contrast organic splats)
    if mode in ("bird_droppings", "mixed"):
        n_splats = rng.randint(2, 6) if severity != "heavy" else rng.randint(4, 10)
        splat_alpha = np.zeros((h, w), dtype=np.float32)
        splat_color_layer = np.zeros((h, w, 3), dtype=np.float32)
        for _ in range(n_splats):
            cx = rng.randint(int(w * 0.1), int(w * 0.9))
            cy = rng.randint(int(h * 0.1), int(h * 0.9))
            rx = rng.randint(max(6, w // 28), max(14, w // 10))
            ry = rng.randint(max(6, h // 28), max(14, h // 9))
            # Outer chalky white-cream blotch
            cv2.ellipse(splat_alpha, (cx, cy), (rx, ry), rng.uniform(0, 180), 0, 360, 0.92, -1)
            cv2.ellipse(splat_color_layer, (cx, cy), (rx, ry), rng.uniform(0, 180), 0, 360, (238, 234, 222), -1)
            # Satellite droplets
            for _ in range(rng.randint(2, 5)):
                dx = int(rng.gauss(0, rx * 0.8))
                dy = int(rng.gauss(0, ry * 0.8))
                sr = max(2, rng.randint(2, max(4, rx // 3)))
                cv2.circle(splat_alpha, (cx + dx, cy + dy), sr, 0.85, -1)
                cv2.circle(splat_color_layer, (cx + dx, cy + dy), sr, (230, 224, 210), -1)
            # Dark uric center
            cv2.ellipse(splat_color_layer, (cx, cy), (max(2, rx // 3), max(2, ry // 3)), 0, 0, 360, (125, 118, 98), -1)

        splat_alpha = cv2.GaussianBlur(splat_alpha, (5, 5), 1.0)
        splat_alpha = np.clip(splat_alpha, 0.0, 0.96)
        alpha_map = np.maximum(alpha_map, splat_alpha)
        out = out * (1.0 - splat_alpha[:, :, None]) + splat_color_layer * splat_alpha[:, :, None]

    # Compute meaningful optical coverage percentage (pixels with visible alpha >= 0.18)
    visible_soiled = (alpha_map >= 0.18).astype(np.float32)
    # Weight strongly opaque areas more than faint haze
    effective_coverage = float(np.mean(np.clip(alpha_map * 1.35, 0.0, 1.0)) * 100.0)
    binary_coverage = float(np.mean(visible_soiled) * 100.0)
    coverage_pct = round(min(98.0, max(5.0, 0.5 * effective_coverage + 0.5 * binary_coverage)), 2)

    return np.clip(out, 0, 255).astype(np.uint8), coverage_pct


def generate_dataset(
    output_dir: Path,
    num_clean: int = 360,
    num_soiled: int = 360,
    image_size: int = 256,
    seed: int = 42,
) -> Path:
    """Generate labelled clean/ and soiled/ PV images plus manifest.csv."""
    rng = random.Random(seed)
    np_rng = np.random.default_rng(seed)

    clean_dir = output_dir / "clean"
    soiled_dir = output_dir / "soiled"
    clean_dir.mkdir(parents=True, exist_ok=True)
    soiled_dir.mkdir(parents=True, exist_ok=True)

    manifest_path = output_dir / "manifest.csv"
    rows = []

    for idx in range(num_clean):
        panel = _render_base_pv_panel(image_size, rng, np_rng)
        panel, _ = _apply_perspective(panel, None, rng)
        panel = _add_lighting_and_shadows(panel, rng, np_rng)
        fname = f"clean_{idx:04d}.jpg"
        fpath = clean_dir / fname
        cv2.imwrite(str(fpath), cv2.cvtColor(panel, cv2.COLOR_RGB2BGR), [int(cv2.IMWRITE_JPEG_QUALITY), rng.randint(82, 96)])
        rows.append({"filepath": f"clean/{fname}", "label": 0, "class_name": "Clean", "soiling_coverage_pct": 0.0})

    for idx in range(num_soiled):
        panel = _render_base_pv_panel(image_size, rng, np_rng)
        soiled_panel, cov = _apply_soiling(panel, rng, np_rng)
        soiled_panel, _ = _apply_perspective(soiled_panel, None, rng)
        soiled_panel = _add_lighting_and_shadows(soiled_panel, rng, np_rng)
        fname = f"soiled_{idx:04d}.jpg"
        fpath = soiled_dir / fname
        cv2.imwrite(str(fpath), cv2.cvtColor(soiled_panel, cv2.COLOR_RGB2BGR), [int(cv2.IMWRITE_JPEG_QUALITY), rng.randint(82, 96)])
        rows.append({"filepath": f"soiled/{fname}", "label": 1, "class_name": "Soiled", "soiling_coverage_pct": cov})

    with open(manifest_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=["filepath", "label", "class_name", "soiling_coverage_pct"])
        writer.writeheader()
        writer.writerows(rows)

    return manifest_path


def generate_reference_samples(samples_dir: Path, seed: int = 2026) -> list[dict]:
    """Generate crisp, high-resolution sample images for the Upload & Analyze demo UI."""
    rng = random.Random(seed)
    np_rng = np.random.default_rng(seed)
    samples_dir.mkdir(parents=True, exist_ok=True)

    specs = [
        ("sample_clean_mono.jpg", "Clean Monocrystalline Panel (Reference)", False, None),
        ("sample_clean_poly_shadow.jpg", "Clean Polycrystalline with Shadow (Reference)", False, None),
        ("sample_soiled_dust.jpg", "Moderate Dust Accumulation (Reference)", True, "moderate"),
        ("sample_soiled_heavy.jpg", "Heavy Desert Dust & Droppings (Reference)", True, "heavy"),
    ]

    metadata = []
    for filename, title, is_soiled, sev in specs:
        img = _render_base_pv_panel(640, rng, np_rng)
        cov = 0.0
        if is_soiled:
            img, cov = _apply_soiling(img, rng, np_rng, severity=sev)
        img, _ = _apply_perspective(img, None, rng)
        img = _add_lighting_and_shadows(img, rng, np_rng)
        out_path = samples_dir / filename
        cv2.imwrite(str(out_path), cv2.cvtColor(img, cv2.COLOR_RGB2BGR), [int(cv2.IMWRITE_JPEG_QUALITY), 94])
        metadata.append({
            "id": filename.replace(".jpg", ""),
            "filename": filename,
            "title": title,
            "expected_label": "Soiled" if is_soiled else "Clean",
            "reference_coverage_pct": cov,
            "is_synthetic_reference": True,
        })

    return metadata


if __name__ == "__main__":
    base = Path(__file__).resolve().parent.parent
    manifest = generate_dataset(base / "data" / "dataset", num_clean=360, num_soiled=360)
    print(f"Generated dataset manifest at: {manifest}")
    samples = generate_reference_samples(base / "data" / "samples")
    print(f"Generated {len(samples)} reference samples.")
