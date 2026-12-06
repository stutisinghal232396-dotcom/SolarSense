"""
SolarLens AI — Standalone Model Evaluation Script.

Evaluates a trained SolarLens MobileNetV3-Small checkpoint on a labelled
directory containing `clean/` and `soiled/` subfolders, printing accuracy,
precision, recall, F1-score, ROC-AUC, and confusion matrix.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import torch
from torch.utils.data import DataLoader
from torchvision import transforms

from train import SolarPanelDataset, build_mobilenetv3_classifier, collect_samples, evaluate_model


def main() -> None:
    base = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(description="Evaluate SolarLens AI checkpoint on a labelled dataset.")
    parser.add_argument("--checkpoint", type=Path, default=base / "models" / "solarlens_mobilenetv3_v1.pt")
    parser.add_argument("--data-dir", type=Path, default=base / "data" / "dataset")
    args = parser.parse_args()

    if not args.checkpoint.exists():
        raise FileNotFoundError(f"Checkpoint not found: {args.checkpoint}")

    samples = collect_samples(args.data_dir)
    if not samples:
        raise RuntimeError(f"No labelled images found in {args.data_dir} (expected clean/ and soiled/ folders).")

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    ckpt = torch.load(args.checkpoint, map_location=device, weights_only=False)
    model = build_mobilenetv3_classifier(num_classes=len(ckpt.get("class_names", ["Clean", "Soiled"])), pretrained=False)
    model.load_state_dict(ckpt["state_dict"])
    model.to(device)

    tf = transforms.Compose([
        transforms.Resize((224, 224)),
        transforms.ToTensor(),
        transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
    ])
    loader = DataLoader(SolarPanelDataset(samples, tf), batch_size=32, shuffle=False, num_workers=0)
    metrics = evaluate_model(model, loader, device)
    print(json.dumps({"model_version": ckpt.get("model_version"), "evaluation": metrics}, indent=2))


if __name__ == "__main__":
    main()
