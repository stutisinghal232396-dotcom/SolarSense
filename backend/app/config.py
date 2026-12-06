"""Central configuration and path constants for SolarLens AI backend."""

from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
UPLOAD_DIR = BASE_DIR / "uploads"
OVERLAY_DIR = BASE_DIR / "overlays"
MODELS_DIR = BASE_DIR / "models"
SAMPLES_DIR = DATA_DIR / "samples"

DB_PATH = DATA_DIR / "solarlens.db"
MODEL_PATH = MODELS_DIR / "solarlens_mobilenetv3_v1.pt"
METRICS_PATH = MODELS_DIR / "model_metrics.json"

MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
ALLOWED_MIME_TYPES = {"image/jpeg", "image/png", "image/webp"}
MIN_IMAGE_DIM = 64

DEFAULT_SETTINGS = {
    "confidence_threshold": 0.70,
    "panel_validation_threshold": 0.42,
    "auto_detect_interval_sec": 3.0,
    "prefer_gpu": False,
    "save_live_inspections": True,
    "enable_panel_validation": True,
}


def ensure_directories() -> None:
    for d in (DATA_DIR, UPLOAD_DIR, OVERLAY_DIR, MODELS_DIR, SAMPLES_DIR):
        d.mkdir(parents=True, exist_ok=True)
