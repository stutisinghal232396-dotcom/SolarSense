"""
Stage 5: AI Model Inference (MobileNetV3-Small Transfer Learning Classifier).

Loads the fine-tuned PyTorch MobileNetV3-Small binary classifier:
  Class 0: Clean
  Class 1: Soiled

Supports CPU and optional CUDA GPU acceleration, configurable confidence
thresholding (flagging Uncertain predictions), model version tracking, and
spatial CAM activation extraction from the final convolutional feature block.
"""

from __future__ import annotations

import json
import threading
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, Optional

import cv2
import numpy as np
import torch
import torch.nn as nn
from torchvision import models

from ..config import METRICS_PATH, MODEL_PATH


@dataclass
class InferenceResult:
    prediction_label: str  # Clean | Soiled | Uncertain
    raw_model_label: str  # Clean | Soiled
    confidence: float
    clean_probability: float
    soiled_probability: float
    cam_heatmap: np.ndarray  # H_cam x W_cam float32 in [0, 1]
    model_version: str
    device_used: str
    inference_time_ms: float


def _build_mobilenetv3_small(num_classes: int = 2) -> nn.Module:
    model = models.mobilenet_v3_small(weights=None)
    in_features = model.classifier[3].in_features
    model.classifier[3] = nn.Linear(in_features, num_classes)
    return model


class SolarSoilingClassifier:
    """Thread-safe wrapper around the fine-tuned MobileNetV3-Small model."""

    def __init__(self, model_path: Path = MODEL_PATH, metrics_path: Path = METRICS_PATH):
        self.model_path = model_path
        self.metrics_path = metrics_path
        self._lock = threading.Lock()
        self._model: Optional[nn.Module] = None
        self._device = torch.device("cpu")
        self.model_version = "unloaded"
        self.architecture = "MobileNetV3-Small"
        self.class_names = ["Clean", "Soiled"]
        self.loaded = False
        self._last_feature_maps: Optional[torch.Tensor] = None
        self._load_model()

    def _load_model(self) -> None:
        if not self.model_path.exists():
            self.loaded = False
            self.model_version = "missing-checkpoint"
            return

        ckpt = torch.load(self.model_path, map_location="cpu", weights_only=False)
        self.class_names = ckpt.get("class_names", ["Clean", "Soiled"])
        self.model_version = ckpt.get("model_version", "mobilenetv3-small-pv-v1.0.0")
        model = _build_mobilenetv3_small(num_classes=len(self.class_names))
        model.load_state_dict(ckpt["state_dict"])
        model.eval()
        self._model = model
        self._device = torch.device("cpu")
        self.loaded = True

    def reload(self) -> bool:
        with self._lock:
            self._load_model()
            return self.loaded

    def _ensure_device(self, prefer_gpu: bool) -> torch.device:
        target = torch.device("cuda") if (prefer_gpu and torch.cuda.is_available()) else torch.device("cpu")
        if self._model is not None and self._device != target:
            self._model = self._model.to(target)
            self._device = target
        return self._device

    def get_metrics(self) -> Optional[Dict[str, Any]]:
        if self.metrics_path.exists():
            try:
                return json.loads(self.metrics_path.read_text(encoding="utf-8"))
            except Exception:
                return None
        return None

    def predict(
        self,
        model_tensor: torch.Tensor,
        confidence_threshold: float = 0.70,
        prefer_gpu: bool = False,
    ) -> InferenceResult:
        with self._lock:
            if not self.loaded or self._model is None:
                self._load_model()
                if not self.loaded or self._model is None:
                    raise RuntimeError(
                        f"Trained model checkpoint not found at {self.model_path}. Run backend/ml/train.py first."
                    )

            device = self._ensure_device(prefer_gpu)
            t0 = time.perf_counter()

            x = model_tensor.to(device)
            # Extract spatial feature map from MobileNetV3 backbone (`features`)
            with torch.no_grad():
                feat_map = self._model.features(x)  # 1 x 576 x 7 x 7
                pooled = self._model.avgpool(feat_map)  # 1 x 576 x 1 x 1
                flat = torch.flatten(pooled, 1)
                logits = self._model.classifier(flat)
                probs = torch.softmax(logits, dim=1)[0]

            elapsed_ms = (time.perf_counter() - t0) * 1000.0
            clean_prob = float(probs[0].item())
            soiled_prob = float(probs[1].item())
            raw_idx = 1 if soiled_prob >= clean_prob else 0
            raw_label = self.class_names[raw_idx]
            confidence = max(clean_prob, soiled_prob)

            if confidence < confidence_threshold:
                final_label = "Uncertain"
            else:
                final_label = raw_label

            # Spatial activation heatmap from backbone feature map energy & gradient proxy
            # Compute spatial L2 activation across channels, weighted cleanly
            fmap_np = feat_map[0].detach().cpu().numpy()  # C x H x W
            cam = np.mean(np.maximum(fmap_np, 0.0), axis=0)
            if cam.max() > cam.min():
                cam = (cam - cam.min()) / (cam.max() - cam.min())
            else:
                cam = np.zeros_like(cam, dtype=np.float32)
            cam = cv2.resize(cam.astype(np.float32), (224, 224), interpolation=cv2.INTER_CUBIC)

            return InferenceResult(
                prediction_label=final_label,
                raw_model_label=raw_label,
                confidence=round(confidence, 4),
                clean_probability=round(clean_prob, 4),
                soiled_probability=round(soiled_prob, 4),
                cam_heatmap=cam,
                model_version=self.model_version,
                device_used=str(device),
                inference_time_ms=round(elapsed_ms, 2),
            )


classifier_service = SolarSoilingClassifier()
