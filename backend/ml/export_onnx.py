"""Export the trained MobileNetV3-Small PyTorch checkpoint to a single-file ONNX model for browser inference."""

from __future__ import annotations

import shutil
from pathlib import Path

import onnx
import torch

from train import build_mobilenetv3_classifier


def main() -> None:
    root = Path(__file__).resolve().parent.parent.parent
    ckpt_path = root / "backend" / "models" / "solarlens_mobilenetv3_v1.pt"
    metrics_path = root / "backend" / "models" / "model_metrics.json"
    samples_src = root / "backend" / "data" / "samples"

    public_models = root / "frontend" / "public" / "models"
    public_samples = root / "frontend" / "public" / "samples"
    public_models.mkdir(parents=True, exist_ok=True)
    public_samples.mkdir(parents=True, exist_ok=True)

    ckpt = torch.load(ckpt_path, map_location="cpu", weights_only=False)
    model = build_mobilenetv3_classifier(num_classes=2, pretrained=False)
    model.load_state_dict(ckpt["state_dict"])
    model.eval()

    dummy = torch.randn(1, 3, 224, 224)
    raw_onnx = public_models / "solarlens_mobilenetv3_v1_raw.onnx"
    final_onnx = public_models / "solarlens_mobilenetv3_v1.onnx"

    torch.onnx.export(
        model,
        dummy,
        str(raw_onnx),
        input_names=["input"],
        output_names=["logits"],
        opset_version=17,
        do_constant_folding=True,
    )

    # Ensure all weights are embedded inside the single .onnx file (no external .data sidecar)
    loaded = onnx.load(str(raw_onnx), load_external_data=True)
    onnx.save_model(loaded, str(final_onnx), save_as_external_data=False)
    raw_onnx.unlink(missing_ok=True)
    data_sidecar = raw_onnx.with_suffix(".onnx.data")
    data_sidecar.unlink(missing_ok=True)

    if metrics_path.exists():
        shutil.copy2(metrics_path, public_models / "model_metrics.json")

    if samples_src.exists():
        for item in samples_src.iterdir():
            if item.is_file():
                shutil.copy2(item, public_samples / item.name)

    print(f"Exported single-file ONNX model ({final_onnx.stat().st_size / (1024*1024):.2f} MB) -> {final_onnx}")


if __name__ == "__main__":
    main()
