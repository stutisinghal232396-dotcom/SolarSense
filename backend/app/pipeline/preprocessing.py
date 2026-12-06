"""Stage 3: Image Preprocessing, ROI Cropping, and Non-Destructive Quality Diagnostics."""

from __future__ import annotations

from dataclasses import dataclass
from typing import List, Optional

import cv2
import numpy as np
import torch
from torchvision import transforms

from ..schemas import QualityDiagnostics, RoiBox


IMAGENET_MEAN = [0.485, 0.456, 0.406]
IMAGENET_STD = [0.229, 0.224, 0.225]

MODEL_TRANSFORM = transforms.Compose([
    transforms.ToPILImage(),
    transforms.Resize((224, 224), interpolation=transforms.InterpolationMode.BILINEAR),
    transforms.ToTensor(),
    transforms.Normalize(mean=IMAGENET_MEAN, std=IMAGENET_STD),
])


@dataclass
class PreprocessedInput:
    original_rgb: np.ndarray  # Full preserved original RGB image
    analysis_rgb: np.ndarray  # Cropped ROI (or full original if no ROI)
    model_tensor: torch.Tensor  # 1 x 3 x 224 x 224 normalized tensor
    quality: QualityDiagnostics
    roi_pixels: tuple[int, int, int, int]  # x1, y1, x2, y2 in original image


def assess_image_quality(rgb: np.ndarray) -> QualityDiagnostics:
    """
    Evaluate image sharpness and illumination on the preserved image without
    altering dust/contamination patterns.
    """
    h, w = rgb.shape[:2]
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)

    # Resize longest side to 512 for scale-consistent Laplacian variance
    scale = 512.0 / max(h, w)
    if scale < 1.0 or max(h, w) < 256:
        norm_gray = cv2.resize(gray, (max(32, int(w * scale)), max(32, int(h * scale))), interpolation=cv2.INTER_AREA)
    else:
        norm_gray = gray

    blur_score = float(cv2.Laplacian(norm_gray, cv2.CV_64F).var())
    brightness = float(np.mean(gray))
    dark_ratio = float(np.mean(gray < 28))
    bright_ratio = float(np.mean(gray > 242))

    warnings: List[str] = []
    is_blurry = blur_score < 42.0
    if is_blurry:
        warnings.append(
            f"Low sharpness detected (Laplacian variance {blur_score:.1f}). Hold camera steady or refocus for clearer inspection."
        )

    if brightness < 48.0 or dark_ratio > 0.55:
        lighting_status = "dark"
        warnings.append(
            "Underexposed or low-light image detected. Poor lighting can hide surface dust or inflate uncertainty."
        )
    elif brightness > 218.0 or bright_ratio > 0.42:
        lighting_status = "overexposed"
        warnings.append(
            "Strong glare or overexposure detected. Specular reflections may obscure cell surfaces."
        )
    else:
        lighting_status = "optimal"

    return QualityDiagnostics(
        width=w,
        height=h,
        blur_score=round(blur_score, 2),
        is_blurry=is_blurry,
        brightness=round(brightness, 2),
        lighting_status=lighting_status,
        warnings=warnings,
    )


def crop_roi(rgb: np.ndarray, roi: Optional[RoiBox]) -> tuple[np.ndarray, tuple[int, int, int, int]]:
    """Extract normalized ROI safely, falling back to full frame."""
    h, w = rgb.shape[:2]
    if roi is None:
        return rgb, (0, 0, w, h)

    x1 = max(0, min(w - 16, int(round(roi.x * w))))
    y1 = max(0, min(h - 16, int(round(roi.y * h))))
    x2 = max(x1 + 16, min(w, int(round((roi.x + roi.w) * w))))
    y2 = max(y1 + 16, min(h, int(round((roi.y + roi.h) * h))))
    return rgb[y1:y2, x1:x2], (x1, y1, x2, y2)


def preprocess_for_inference(rgb: np.ndarray, roi: Optional[RoiBox] = None) -> PreprocessedInput:
    """Crop optional ROI, run quality diagnostics, and build MobileNetV3 tensor."""
    analysis_rgb, roi_pixels = crop_roi(rgb, roi)
    quality = assess_image_quality(analysis_rgb)
    tensor = MODEL_TRANSFORM(analysis_rgb).unsqueeze(0)
    return PreprocessedInput(
        original_rgb=rgb,
        analysis_rgb=analysis_rgb,
        model_tensor=tensor,
        quality=quality,
        roi_pixels=roi_pixels,
    )
