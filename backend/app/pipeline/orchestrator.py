"""
Stage 8: End-to-End Pipeline Orchestrator.

Executes all 8 stages in sequence:
  1. Image Input
  2. Image Validation
  3. Preprocessing & Quality Checks
  4. Panel Validation
  5. AI Model Inference (MobileNetV3-Small)
  6. Soiling Coverage & Overlay Generation
  7. Maintenance Recommendation
  8. Persistence & Result Packaging
"""

from __future__ import annotations

import json
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional

import cv2
from sqlalchemy.orm import Session

from ..config import OVERLAY_DIR, UPLOAD_DIR, ensure_directories
from ..models import AppSettings, InspectionRecord
from ..schemas import (
    InspectionOut,
    PipelineStageStatus,
    QualityDiagnostics,
    RoiBox,
)
from .inference import classifier_service
from .panel_validator import validate_solar_panel
from .preprocessing import preprocess_for_inference
from .recommendations import generate_recommendation
from .soiling_analysis import estimate_soiling_and_render_overlay
from .validation import validate_and_decode_image


def _save_rgb_image(rgb, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
    cv2.imwrite(str(path), bgr, [int(cv2.IMWRITE_JPEG_QUALITY), 92])


def run_inspection_pipeline(
    raw_bytes: bytes,
    filename: str,
    content_type: Optional[str],
    source: str,
    db: Session,
    settings: AppSettings,
    roi: Optional[RoiBox] = None,
    manual_panel_confirmed: bool = False,
    save_record: bool = True,
    notes: str = "",
) -> InspectionOut:
    """Execute the full SolarLens AI pipeline and optionally persist to SQLite."""
    ensure_directories()
    stages: List[PipelineStageStatus] = []

    # Stage 1 & 2: Input + Validation
    t0 = time.perf_counter()
    validated = validate_and_decode_image(raw_bytes, filename=filename, content_type=content_type)
    stages.append(
        PipelineStageStatus(
            stage="Image Validation",
            status="completed",
            detail=f"Decoded {validated.original_format} ({validated.width}x{validated.height}px, {validated.size_bytes / 1024:.1f} KB)",
            duration_ms=round((time.perf_counter() - t0) * 1000.0, 2),
        )
    )

    # Stage 3: Preprocessing & Quality Diagnostics
    t1 = time.perf_counter()
    prep = preprocess_for_inference(validated.rgb_array, roi=roi)
    q_status = "warning" if prep.quality.warnings else "completed"
    q_detail = (
        "; ".join(prep.quality.warnings)
        if prep.quality.warnings
        else f"Sharpness {prep.quality.blur_score:.1f}, brightness {prep.quality.brightness:.1f} (optimal)"
    )
    stages.append(
        PipelineStageStatus(
            stage="Preprocessing & Quality",
            status=q_status,
            detail=q_detail,
            duration_ms=round((time.perf_counter() - t1) * 1000.0, 2),
        )
    )

    # Stage 4: Panel Validation
    t2 = time.perf_counter()
    panel_val = validate_solar_panel(
        prep.analysis_rgb,
        threshold=settings.panel_validation_threshold,
        manual_confirmed=manual_panel_confirmed,
        roi=roi,
        enabled=settings.enable_panel_validation,
    )
    stages.append(
        PipelineStageStatus(
            stage="Panel Validation",
            status="completed" if panel_val.is_panel_detected else "blocked",
            detail=panel_val.message,
            duration_ms=round((time.perf_counter() - t2) * 1000.0, 2),
        )
    )

    # Save preserved original image
    uid = uuid.uuid4().hex[:12]
    safe_orig_name = f"{uid}_orig.jpg"
    orig_path = UPLOAD_DIR / safe_orig_name
    _save_rgb_image(prep.original_rgb, orig_path)

    overlay_rel_url: Optional[str] = None
    overlay_path_str: Optional[str] = None

    if not panel_val.is_panel_detected:
        # Stop before classification — never confidently classify non-panels
        prediction_label = "Panel Not Detected"
        raw_model_label = None
        confidence = 0.0
        clean_prob = 0.0
        soiled_prob = 0.0
        coverage_pct = None
        model_version = classifier_service.model_version
        device_used = "cpu"
        inference_ms = 0.0

        stages.append(
            PipelineStageStatus(
                stage="AI Model Inference",
                status="skipped",
                detail="Skipped because no recognizable solar panel was confirmed.",
                duration_ms=0.0,
            )
        )
        stages.append(
            PipelineStageStatus(
                stage="Soiling Analysis",
                status="skipped",
                detail="Skipped until panel region is confirmed.",
                duration_ms=0.0,
            )
        )
    else:
        # Stage 5: MobileNetV3 Inference
        t3 = time.perf_counter()
        inf = classifier_service.predict(
            prep.model_tensor,
            confidence_threshold=settings.confidence_threshold,
            prefer_gpu=settings.prefer_gpu,
        )
        prediction_label = inf.prediction_label
        raw_model_label = inf.raw_model_label
        confidence = inf.confidence
        clean_prob = inf.clean_probability
        soiled_prob = inf.soiled_probability
        model_version = inf.model_version
        device_used = inf.device_used
        inference_ms = inf.inference_time_ms

        stages.append(
            PipelineStageStatus(
                stage="AI Model Inference",
                status="warning" if prediction_label == "Uncertain" else "completed",
                detail=(
                    f"{prediction_label} (raw={raw_model_label}, conf={confidence * 100:.1f}%, "
                    f"device={device_used})"
                ),
                duration_ms=round((time.perf_counter() - t3) * 1000.0, 2),
            )
        )

        # Stage 6: Soiling Coverage Estimation & Visual Overlay
        t4 = time.perf_counter()
        coverage_pct, overlay_rgb = estimate_soiling_and_render_overlay(
            original_rgb=prep.original_rgb,
            analysis_rgb=prep.analysis_rgb,
            roi_pixels=prep.roi_pixels,
            cam_heatmap=inf.cam_heatmap,
            prediction_label=prediction_label,
            soiled_probability=soiled_prob,
        )
        safe_overlay_name = f"{uid}_overlay.jpg"
        overlay_path = OVERLAY_DIR / safe_overlay_name
        _save_rgb_image(overlay_rgb, overlay_path)
        overlay_path_str = f"overlays/{safe_overlay_name}"
        overlay_rel_url = f"/media/overlays/{safe_overlay_name}"

        stages.append(
            PipelineStageStatus(
                stage="Soiling Analysis",
                status="completed",
                detail=f"Estimated optical surface coverage: {coverage_pct:.1f}%",
                duration_ms=round((time.perf_counter() - t4) * 1000.0, 2),
            )
        )

    # Stage 7: Recommendation
    t5 = time.perf_counter()
    rec = generate_recommendation(
        prediction_label=prediction_label,
        confidence=confidence,
        soiling_coverage_pct=coverage_pct,
        quality=prep.quality,
        is_panel_detected=panel_val.is_panel_detected,
    )
    stages.append(
        PipelineStageStatus(
            stage="Recommendation",
            status="completed",
            detail=f"[{rec.priority}] {rec.title}",
            duration_ms=round((time.perf_counter() - t5) * 1000.0, 2),
        )
    )

    now = datetime.now(timezone.utc)
    record_id: Optional[int] = None

    if save_record:
        rec_row = InspectionRecord(
            created_at=now,
            source=source,
            filename=filename,
            original_image_path=f"uploads/{safe_orig_name}",
            overlay_image_path=overlay_path_str,
            is_panel_detected=panel_val.is_panel_detected,
            panel_validation_score=panel_val.panel_confidence,
            manual_panel_confirmed=manual_panel_confirmed,
            roi_json=roi.model_dump_json() if roi else None,
            prediction_label=prediction_label,
            raw_model_label=raw_model_label,
            confidence=confidence,
            clean_probability=clean_prob,
            soiled_probability=soiled_prob,
            soiling_coverage_pct=coverage_pct,
            image_width=prep.quality.width,
            image_height=prep.quality.height,
            quality_blur_score=prep.quality.blur_score,
            quality_brightness=prep.quality.brightness,
            quality_warnings_json=json.dumps(prep.quality.warnings),
            recommendation_priority=rec.priority,
            recommendation_title=rec.title,
            recommendation_detail=rec.detail,
            action_window=rec.action_window,
            model_version=model_version,
            inference_device=device_used,
            inference_time_ms=inference_ms,
            notes=notes,
        )
        db.add(rec_row)
        db.commit()
        db.refresh(rec_row)
        record_id = rec_row.id

    return InspectionOut(
        id=record_id,
        created_at=now,
        source=source,
        filename=filename,
        original_image_url=f"/media/uploads/{safe_orig_name}",
        overlay_image_url=overlay_rel_url,
        is_panel_detected=panel_val.is_panel_detected,
        panel_validation_score=panel_val.panel_confidence,
        manual_panel_confirmed=manual_panel_confirmed,
        roi=roi,
        prediction_label=prediction_label,
        raw_model_label=raw_model_label,
        confidence=confidence,
        clean_probability=clean_prob,
        soiled_probability=soiled_prob,
        soiling_coverage_pct=coverage_pct,
        quality=prep.quality,
        panel_validation=panel_val,
        recommendation=rec,
        pipeline_stages=stages,
        model_version=model_version,
        inference_device=device_used,
        inference_time_ms=inference_ms,
        notes=notes,
        saved_to_history=save_record,
    )
