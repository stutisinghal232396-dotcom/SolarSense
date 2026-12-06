"""Stage 1 & 2: Image Input Validation and Safe Decoding."""

from __future__ import annotations

import io
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError

from ..config import ALLOWED_EXTENSIONS, ALLOWED_MIME_TYPES, MAX_UPLOAD_BYTES, MIN_IMAGE_DIM


class ImageValidationError(ValueError):
    """Raised when an uploaded image fails format, size, or integrity checks."""


@dataclass
class ValidatedImage:
    rgb_array: np.ndarray  # H x W x 3 uint8 RGB
    width: int
    height: int
    original_format: str
    size_bytes: int


def validate_and_decode_image(
    raw_bytes: bytes,
    filename: str = "upload.jpg",
    content_type: str | None = None,
) -> ValidatedImage:
    """Validate upload constraints and safely decode image bytes into an RGB numpy array."""
    if not raw_bytes:
        raise ImageValidationError("The uploaded file is empty.")

    size_bytes = len(raw_bytes)
    if size_bytes > MAX_UPLOAD_BYTES:
        mb = size_bytes / (1024 * 1024)
        raise ImageValidationError(
            f"Image size ({mb:.2f} MB) exceeds the maximum allowed limit of 10 MB."
        )

    ext = Path(filename or "").suffix.lower()
    if ext and ext not in ALLOWED_EXTENSIONS:
        raise ImageValidationError(
            f"Unsupported file extension '{ext}'. Supported formats: JPG, JPEG, PNG, WEBP."
        )

    if content_type and content_type.lower() not in ALLOWED_MIME_TYPES and not content_type.startswith("application/octet-stream"):
        raise ImageValidationError(
            f"Unsupported content type '{content_type}'. Supported formats: JPG, JPEG, PNG, WEBP."
        )

    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            img.verify()
        with Image.open(io.BytesIO(raw_bytes)) as img:
            orig_fmt = (img.format or "JPEG").upper()
            if orig_fmt not in {"JPEG", "JPG", "PNG", "WEBP"}:
                raise ImageValidationError(
                    f"Unsupported image encoding '{orig_fmt}'. Please upload JPG, PNG, or WEBP."
                )
            # Respect EXIF rotation without modifying surface features
            img = ImageOps.exif_transpose(img)
            if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
                # Composite over dark neutral slate instead of pure white to preserve dust contrast
                bg = Image.new("RGB", img.size, (18, 28, 46))
                rgba = img.convert("RGBA")
                bg.paste(rgba, mask=rgba.split()[3])
                rgb_img = bg
            else:
                rgb_img = img.convert("RGB")
            rgb_array = np.array(rgb_img, dtype=np.uint8)
    except ImageValidationError:
        raise
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise ImageValidationError(f"Could not decode image file safely: {exc}") from exc

    height, width = rgb_array.shape[:2]
    if width < MIN_IMAGE_DIM or height < MIN_IMAGE_DIM:
        raise ImageValidationError(
            f"Image resolution ({width}x{height}) is too small. Minimum supported size is {MIN_IMAGE_DIM}x{MIN_IMAGE_DIM} px."
        )

    return ValidatedImage(
        rgb_array=rgb_array,
        width=width,
        height=height,
        original_format=orig_fmt,
        size_bytes=size_bytes,
    )
