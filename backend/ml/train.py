"""
SolarLens AI — MobileNetV3-Small Transfer Learning Training Script.

Fine-tunes a Torchvision MobileNetV3-Small backbone for binary solar panel
soiling classification:
  Class 0: Clean
  Class 1: Soiled

Supports:
- Training on a user-supplied labelled directory (--data-dir with clean/ and soiled/)
- Automatic fallback/generation of a diverse PV dataset if --data-dir is empty/omitted
- Train / Validation / Hold-out Test stratified split
- Data augmentation (flips, color jitter, rotation, sharpness) without destroying dust cues
- CPU & optional CUDA GPU training
- Exporting model checkpoint (.pt) with embedded model version, class mapping, and
  evaluation metrics (accuracy, precision, recall, F1, ROC-AUC, confusion matrix)
"""

from __future__ import annotations

import argparse
import json
import random
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Tuple

import numpy as np
import torch
import torch.nn as nn
from PIL import Image
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split
from torch.utils.data import DataLoader, Dataset
from torchvision import models, transforms

from dataset_generator import generate_dataset, generate_reference_samples


CLASS_NAMES = ["Clean", "Soiled"]
MODEL_VERSION = "mobilenetv3-small-pv-v1.0.0"


class SolarPanelDataset(Dataset):
    """PyTorch Dataset for labelled Clean (0) and Soiled (1) solar panel images."""

    def __init__(self, samples: List[Tuple[Path, int]], transform=None):
        self.samples = samples
        self.transform = transform

    def __len__(self) -> int:
        return len(self.samples)

    def __getitem__(self, idx: int):
        path, label = self.samples[idx]
        with Image.open(path) as img:
            rgb = img.convert("RGB")
        if self.transform is not None:
            tensor = self.transform(rgb)
        else:
            tensor = transforms.ToTensor()(rgb)
        return tensor, torch.tensor(label, dtype=torch.long)


def build_mobilenetv3_classifier(num_classes: int = 2, pretrained: bool = True) -> nn.Module:
    """Create MobileNetV3-Small with custom binary classification head."""
    weights = models.MobileNet_V3_Small_Weights.DEFAULT if pretrained else None
    model = models.mobilenet_v3_small(weights=weights)
    in_features = model.classifier[3].in_features
    model.classifier[3] = nn.Linear(in_features, num_classes)
    return model


def collect_samples(data_dir: Path) -> List[Tuple[Path, int]]:
    """Collect image paths from clean/ and soiled/ subdirectories."""
    valid_exts = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}
    samples: List[Tuple[Path, int]] = []

    for label, sub in [(0, "clean"), (1, "soiled")]:
        folder = data_dir / sub
        if not folder.exists():
            continue
        for p in sorted(folder.iterdir()):
            if p.is_file() and p.suffix.lower() in valid_exts:
                samples.append((p, label))
    return samples


def set_seed(seed: int = 42) -> None:
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(seed)


def evaluate_model(model: nn.Module, loader: DataLoader, device: torch.device) -> dict:
    """Run inference on a DataLoader and compute classification metrics."""
    model.eval()
    all_labels: list[int] = []
    all_preds: list[int] = []
    all_probs: list[float] = []

    with torch.no_grad():
        for inputs, labels in loader:
            inputs = inputs.to(device)
            logits = model(inputs)
            probs = torch.softmax(logits, dim=1)
            preds = torch.argmax(probs, dim=1)

            all_labels.extend(labels.cpu().tolist())
            all_preds.extend(preds.cpu().tolist())
            all_probs.extend(probs[:, 1].cpu().tolist())

    cm = confusion_matrix(all_labels, all_preds, labels=[0, 1]).tolist()
    try:
        auc = float(roc_auc_score(all_labels, all_probs))
    except ValueError:
        auc = 0.0

    return {
        "num_samples": len(all_labels),
        "accuracy": round(float(accuracy_score(all_labels, all_preds)), 4),
        "precision": round(float(precision_score(all_labels, all_preds, zero_division=0)), 4),
        "recall": round(float(recall_score(all_labels, all_preds, zero_division=0)), 4),
        "f1_score": round(float(f1_score(all_labels, all_preds, zero_division=0)), 4),
        "roc_auc": round(auc, 4),
        "confusion_matrix": {
            "labels": CLASS_NAMES,
            "matrix": cm,
        },
    }


def train(
    data_dir: Path,
    output_model_path: Path,
    metrics_path: Path,
    epochs: int = 12,
    batch_size: int = 32,
    lr: float = 3e-4,
    seed: int = 42,
    generate_if_missing: bool = True,
) -> dict:
    set_seed(seed)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"[SolarLens Train] Using device: {device}")

    samples = collect_samples(data_dir)
    is_synthetic = False
    if len(samples) < 40 and generate_if_missing:
        print(f"[SolarLens Train] No sufficient dataset in {data_dir}. Generating labelled PV dataset...")
        generate_dataset(data_dir, num_clean=360, num_soiled=360, image_size=256, seed=seed)
        samples = collect_samples(data_dir)
        is_synthetic = True

    if len(samples) < 20:
        raise RuntimeError(f"Insufficient training samples found in {data_dir} ({len(samples)} images).")

    # Also ensure reference samples exist for the UI
    samples_dir = output_model_path.resolve().parent.parent / "data" / "samples"
    sample_meta = generate_reference_samples(samples_dir, seed=2026)
    with open(samples_dir / "samples.json", "w", encoding="utf-8") as f:
        json.dump(sample_meta, f, indent=2)

    labels = [lbl for _, lbl in samples]
    train_val, test_samples = train_test_split(samples, test_size=0.15, stratify=labels, random_state=seed)
    train_val_labels = [lbl for _, lbl in train_val]
    train_samples, val_samples = train_test_split(
        train_val, test_size=0.18, stratify=train_val_labels, random_state=seed
    )

    print(
        f"[SolarLens Train] Dataset splits -> Train: {len(train_samples)}, "
        f"Val: {len(val_samples)}, Test: {len(test_samples)}"
    )

    train_tf = transforms.Compose([
        transforms.Resize((224, 224)),
        transforms.RandomHorizontalFlip(p=0.5),
        transforms.RandomVerticalFlip(p=0.3),
        transforms.RandomRotation(degrees=12),
        transforms.ColorJitter(brightness=0.15, contrast=0.15, saturation=0.10, hue=0.02),
        transforms.ToTensor(),
        transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
    ])
    eval_tf = transforms.Compose([
        transforms.Resize((224, 224)),
        transforms.ToTensor(),
        transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
    ])

    train_loader = DataLoader(SolarPanelDataset(train_samples, train_tf), batch_size=batch_size, shuffle=True, num_workers=0)
    val_loader = DataLoader(SolarPanelDataset(val_samples, eval_tf), batch_size=batch_size, shuffle=False, num_workers=0)
    test_loader = DataLoader(SolarPanelDataset(test_samples, eval_tf), batch_size=batch_size, shuffle=False, num_workers=0)

    try:
        model = build_mobilenetv3_classifier(num_classes=2, pretrained=True).to(device)
        pretrained_backbone = True
    except Exception as exc:
        print(f"[SolarLens Train] Warning: Could not download ImageNet weights ({exc}); initializing from scratch.")
        model = build_mobilenetv3_classifier(num_classes=2, pretrained=False).to(device)
        pretrained_backbone = False

    criterion = nn.CrossEntropyLoss()
    optimizer = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=1e-4)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=epochs)

    best_val_f1 = -1.0
    best_state = None
    history = []
    start_time = time.perf_counter()

    for epoch in range(1, epochs + 1):
        model.train()
        running_loss = 0.0
        for inputs, targets in train_loader:
            inputs, targets = inputs.to(device), targets.to(device)
            optimizer.zero_grad()
            logits = model(inputs)
            loss = criterion(logits, targets)
            loss.backward()
            optimizer.step()
            running_loss += float(loss.item()) * inputs.size(0)

        scheduler.step()
        epoch_loss = running_loss / len(train_samples)
        val_metrics = evaluate_model(model, val_loader, device)
        history.append({
            "epoch": epoch,
            "train_loss": round(epoch_loss, 4),
            "val_accuracy": val_metrics["accuracy"],
            "val_f1": val_metrics["f1_score"],
        })
        print(
            f"Epoch {epoch:02d}/{epochs} | loss={epoch_loss:.4f} | "
            f"val_acc={val_metrics['accuracy']:.4f} | val_f1={val_metrics['f1_score']:.4f}"
        )

        if val_metrics["f1_score"] >= best_val_f1:
            best_val_f1 = val_metrics["f1_score"]
            best_state = {k: v.cpu() for k, v in model.state_dict().items()}

    elapsed_sec = round(time.perf_counter() - start_time, 2)
    assert best_state is not None
    model.load_state_dict(best_state)
    test_metrics = evaluate_model(model, test_loader, device)

    output_model_path.parent.mkdir(parents=True, exist_ok=True)
    checkpoint = {
        "model_version": MODEL_VERSION,
        "architecture": "mobilenet_v3_small",
        "pretrained_backbone": pretrained_backbone,
        "class_names": CLASS_NAMES,
        "input_size": 224,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "dataset_source": "synthetic_pv_benchmark" if is_synthetic else str(data_dir),
        "test_metrics": test_metrics,
        "state_dict": best_state,
    }
    torch.save(checkpoint, output_model_path)

    report = {
        "model_version": MODEL_VERSION,
        "architecture": "MobileNetV3-Small (Transfer Learning)",
        "pretrained_backbone": pretrained_backbone,
        "class_names": CLASS_NAMES,
        "input_size": [224, 224],
        "trained_at": checkpoint["trained_at"],
        "training_duration_sec": elapsed_sec,
        "dataset_note": (
            "Evaluated on generated synthetic PV benchmark split; re-train with --data-dir pointing "
            "to field-collected clean/ and soiled/ folders for site-specific calibration."
            if is_synthetic
            else f"Trained and evaluated on dataset at {data_dir}."
        ),
        "is_synthetic_benchmark": is_synthetic,
        "splits": {
            "train": len(train_samples),
            "val": len(val_samples),
            "test": len(test_samples),
        },
        "test_metrics": test_metrics,
        "history": history,
    }
    with open(metrics_path, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)

    print(f"[SolarLens Train] Saved checkpoint -> {output_model_path}")
    print(f"[SolarLens Train] Test Accuracy={test_metrics['accuracy']:.4f}, F1={test_metrics['f1_score']:.4f}")
    return report


def main() -> None:
    base = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(description="Train SolarLens AI MobileNetV3-Small soiling detector.")
    parser.add_argument("--data-dir", type=Path, default=base / "data" / "dataset", help="Dataset root containing clean/ and soiled/ folders.")
    parser.add_argument("--output", type=Path, default=base / "models" / "solarlens_mobilenetv3_v1.pt", help="Output .pt checkpoint path.")
    parser.add_argument("--metrics", type=Path, default=base / "models" / "model_metrics.json", help="Output metrics JSON path.")
    parser.add_argument("--epochs", type=int, default=10)
    parser.add_argument("--batch-size", type=int, default=32)
    parser.add_argument("--lr", type=float, default=3e-4)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    train(
        data_dir=args.data_dir,
        output_model_path=args.output,
        metrics_path=args.metrics,
        epochs=args.epochs,
        batch_size=args.batch_size,
        lr=args.lr,
        seed=args.seed,
    )


if __name__ == "__main__":
    main()
