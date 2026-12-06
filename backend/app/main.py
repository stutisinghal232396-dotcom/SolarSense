"""SolarLens AI — FastAPI Application Server."""

from __future__ import annotations

import json
import sys
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional

import torch
from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import desc, func
from sqlalchemy.orm import Session

from .config import (
    DEFAULT_SETTINGS,
    OVERLAY_DIR,
    SAMPLES_DIR,
    UPLOAD_DIR,
    ensure_directories,
)
from .database import Base, engine, get_db
from .models import AppSettings, InspectionRecord
from .pipeline.inference import classifier_service
from .pipeline.orchestrator import run_inspection_pipeline
from .pipeline.recommendations import generate_recommendation
from .pipeline.validation import ImageValidationError
from .schemas import (
    AnalyticsSummary,
    InspectionOut,
    InspectionUpdate,
    OverviewStats,
    QualityDiagnostics,
    RoiBox,
    SettingsOut,
    SettingsUpdate,
    SystemHealthOut,
    TrendPoint,
)


def _ensure_default_settings(db: Session) -> AppSettings:
    settings = db.query(AppSettings).filter(AppSettings.id == 1).first()
    if settings is None:
        settings = AppSettings(id=1, **DEFAULT_SETTINGS)
        db.add(settings)
        db.commit()
        db.refresh(settings)
    return settings


@asynccontextmanager
async def lifespan(app: FastAPI):
    ensure_directories()
    Base.metadata.create_all(bind=engine)
    db = next(get_db())
    try:
        _ensure_default_settings(db)
    finally:
        db.close()
    classifier_service.reload()
    yield


app = FastAPI(
    title="SolarLens AI API",
    description="Intelligent Solar Panel Soiling Detection & Maintenance Inspection API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

ensure_directories()
app.mount("/media/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")
app.mount("/media/overlays", StaticFiles(directory=str(OVERLAY_DIR)), name="overlays")
app.mount("/media/samples", StaticFiles(directory=str(SAMPLES_DIR)), name="samples")


def _record_to_out(rec: InspectionRecord) -> InspectionOut:
    warnings = []
    try:
        warnings = json.loads(rec.quality_warnings_json or "[]")
    except Exception:
        warnings = []

    roi = None
    if rec.roi_json:
        try:
            roi = RoiBox.model_validate_json(rec.roi_json)
        except Exception:
            roi = None

    brightness = rec.quality_brightness
    lighting = "dark" if brightness < 48.0 else ("overexposed" if brightness > 218.0 else "optimal")
    quality = QualityDiagnostics(
        width=rec.image_width,
        height=rec.image_height,
        blur_score=rec.quality_blur_score,
        is_blurry=rec.quality_blur_score < 42.0,
        brightness=brightness,
        lighting_status=lighting,
        warnings=warnings,
    )

    recommendation = generate_recommendation(
        prediction_label=rec.prediction_label,
        confidence=rec.confidence,
        soiling_coverage_pct=rec.soiling_coverage_pct,
        quality=quality,
        is_panel_detected=rec.is_panel_detected,
    )
    # Preserve stored summary text if present
    if rec.recommendation_title:
        recommendation.title = rec.recommendation_title
    if rec.recommendation_detail:
        recommendation.detail = rec.recommendation_detail

    orig_name = Path(rec.original_image_path).name
    overlay_url = f"/media/overlays/{Path(rec.overlay_image_path).name}" if rec.overlay_image_path else None

    return InspectionOut(
        id=rec.id,
        created_at=rec.created_at,
        source=rec.source,
        filename=rec.filename,
        original_image_url=f"/media/uploads/{orig_name}",
        overlay_image_url=overlay_url,
        is_panel_detected=rec.is_panel_detected,
        panel_validation_score=rec.panel_validation_score,
        manual_panel_confirmed=rec.manual_panel_confirmed,
        roi=roi,
        prediction_label=rec.prediction_label,
        raw_model_label=rec.raw_model_label,
        confidence=rec.confidence,
        clean_probability=rec.clean_probability,
        soiled_probability=rec.soiled_probability,
        soiling_coverage_pct=rec.soiling_coverage_pct,
        quality=quality,
        panel_validation=None,
        recommendation=recommendation,
        pipeline_stages=None,
        model_version=rec.model_version,
        inference_device=rec.inference_device,
        inference_time_ms=rec.inference_time_ms,
        notes=rec.notes or "",
        saved_to_history=True,
    )


@app.get("/api/health", response_model=SystemHealthOut)
def get_health(db: Session = Depends(get_db)):
    settings = _ensure_default_settings(db)
    total = db.query(func.count(InspectionRecord.id)).scalar() or 0
    device_in_use = "cuda" if (settings.prefer_gpu and torch.cuda.is_available()) else "cpu"
    return SystemHealthOut(
        status="ok",
        backend_version="1.0.0",
        python_version=f"{sys.version_info.major}.{sys.version_info.minor}.{sys.version_info.micro}",
        model_loaded=classifier_service.loaded,
        model_version=classifier_service.model_version,
        model_architecture=classifier_service.architecture,
        device_in_use=device_in_use,
        cuda_available=torch.cuda.is_available(),
        database_connected=True,
        total_records=int(total),
        model_metrics=classifier_service.get_metrics(),
    )


@app.get("/api/settings", response_model=SettingsOut)
def read_settings(db: Session = Depends(get_db)):
    s = _ensure_default_settings(db)
    return SettingsOut(
        confidence_threshold=s.confidence_threshold,
        panel_validation_threshold=s.panel_validation_threshold,
        auto_detect_interval_sec=s.auto_detect_interval_sec,
        prefer_gpu=s.prefer_gpu,
        save_live_inspections=s.save_live_inspections,
        enable_panel_validation=s.enable_panel_validation,
    )


@app.put("/api/settings", response_model=SettingsOut)
def update_settings(payload: SettingsUpdate, db: Session = Depends(get_db)):
    s = _ensure_default_settings(db)
    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(s, field, val)
    s.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(s)
    return SettingsOut(
        confidence_threshold=s.confidence_threshold,
        panel_validation_threshold=s.panel_validation_threshold,
        auto_detect_interval_sec=s.auto_detect_interval_sec,
        prefer_gpu=s.prefer_gpu,
        save_live_inspections=s.save_live_inspections,
        enable_panel_validation=s.enable_panel_validation,
    )


@app.get("/api/samples")
def list_samples():
    meta_path = SAMPLES_DIR / "samples.json"
    if not meta_path.exists():
        return []
    try:
        items = json.loads(meta_path.read_text(encoding="utf-8"))
        for item in items:
            item["image_url"] = f"/media/samples/{item['filename']}"
        return items
    except Exception:
        return []


@app.post("/api/inspect", response_model=InspectionOut)
async def inspect_image(
    file: UploadFile = File(...),
    source: str = Form("upload"),
    manual_panel_confirmed: bool = Form(False),
    save_record: Optional[bool] = Form(None),
    roi_x: Optional[float] = Form(None),
    roi_y: Optional[float] = Form(None),
    roi_w: Optional[float] = Form(None),
    roi_h: Optional[float] = Form(None),
    notes: str = Form(""),
    db: Session = Depends(get_db),
):
    settings = _ensure_default_settings(db)
    raw_bytes = await file.read()

    roi: Optional[RoiBox] = None
    if None not in (roi_x, roi_y, roi_w, roi_h):
        try:
            roi = RoiBox(x=float(roi_x), y=float(roi_y), w=float(roi_w), h=float(roi_h))
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Invalid ROI coordinates: {exc}")

    should_save = save_record if save_record is not None else (
        settings.save_live_inspections if source == "live_camera" else True
    )

    try:
        return run_inspection_pipeline(
            raw_bytes=raw_bytes,
            filename=file.filename or "capture.jpg",
            content_type=file.content_type,
            source=source,
            db=db,
            settings=settings,
            roi=roi,
            manual_panel_confirmed=manual_panel_confirmed,
            save_record=should_save,
            notes=notes,
        )
    except ImageValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc))


@app.post("/api/inspect-sample/{sample_id}", response_model=InspectionOut)
def inspect_sample(
    sample_id: str,
    manual_panel_confirmed: bool = Form(False),
    db: Session = Depends(get_db),
):
    samples = list_samples()
    match = next((s for s in samples if s["id"] == sample_id), None)
    if match is None:
        raise HTTPException(status_code=404, detail="Sample image not found.")
    sample_path = SAMPLES_DIR / match["filename"]
    if not sample_path.exists():
        raise HTTPException(status_code=404, detail="Sample file missing on disk.")

    settings = _ensure_default_settings(db)
    return run_inspection_pipeline(
        raw_bytes=sample_path.read_bytes(),
        filename=match["filename"],
        content_type="image/jpeg",
        source="sample",
        db=db,
        settings=settings,
        manual_panel_confirmed=manual_panel_confirmed,
        save_record=True,
        notes=match["title"],
    )


@app.get("/api/inspections", response_model=List[InspectionOut])
def list_inspections(
    label: Optional[str] = Query(None),
    source: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    q = db.query(InspectionRecord)
    if label and label != "All":
        q = q.filter(InspectionRecord.prediction_label == label)
    if source and source != "All":
        q = q.filter(InspectionRecord.source == source)
    if search:
        like = f"%{search.strip()}%"
        q = q.filter(
            (InspectionRecord.filename.ilike(like))
            | (InspectionRecord.recommendation_title.ilike(like))
            | (InspectionRecord.notes.ilike(like))
        )
    rows = q.order_by(desc(InspectionRecord.created_at), desc(InspectionRecord.id)).offset(offset).limit(limit).all()
    return [_record_to_out(r) for r in rows]


@app.get("/api/inspections/{inspection_id}", response_model=InspectionOut)
def get_inspection(inspection_id: int, db: Session = Depends(get_db)):
    rec = db.query(InspectionRecord).filter(InspectionRecord.id == inspection_id).first()
    if rec is None:
        raise HTTPException(status_code=404, detail="Inspection record not found.")
    return _record_to_out(rec)


@app.patch("/api/inspections/{inspection_id}", response_model=InspectionOut)
def update_inspection(inspection_id: int, payload: InspectionUpdate, db: Session = Depends(get_db)):
    rec = db.query(InspectionRecord).filter(InspectionRecord.id == inspection_id).first()
    if rec is None:
        raise HTTPException(status_code=404, detail="Inspection record not found.")
    if payload.notes is not None:
        rec.notes = payload.notes
    db.commit()
    db.refresh(rec)
    return _record_to_out(rec)


@app.delete("/api/inspections/{inspection_id}")
def delete_inspection(inspection_id: int, db: Session = Depends(get_db)):
    rec = db.query(InspectionRecord).filter(InspectionRecord.id == inspection_id).first()
    if rec is None:
        raise HTTPException(status_code=404, detail="Inspection record not found.")

    for rel in (rec.original_image_path, rec.overlay_image_path):
        if rel:
            p = UPLOAD_DIR.parent / rel
            if p.exists() and p.is_file():
                p.unlink(missing_ok=True)

    db.delete(rec)
    db.commit()
    return {"deleted": True, "id": inspection_id}


@app.delete("/api/inspections")
def clear_inspections(db: Session = Depends(get_db)):
    rows = db.query(InspectionRecord).all()
    for rec in rows:
        for rel in (rec.original_image_path, rec.overlay_image_path):
            if rel:
                p = UPLOAD_DIR.parent / rel
                if p.exists() and p.is_file():
                    p.unlink(missing_ok=True)
    db.query(InspectionRecord).delete()
    db.commit()
    return {"cleared": True, "count": len(rows)}


@app.get("/api/analytics", response_model=AnalyticsSummary)
def get_analytics(db: Session = Depends(get_db)):
    rows = db.query(InspectionRecord).order_by(InspectionRecord.created_at.asc()).all()
    total = len(rows)
    clean_count = sum(1 for r in rows if r.prediction_label == "Clean")
    soiled_count = sum(1 for r in rows if r.prediction_label == "Soiled")
    other_count = total - clean_count - soiled_count

    cov_values = [r.soiling_coverage_pct for r in rows if r.soiling_coverage_pct is not None and r.is_panel_detected]
    conf_values = [r.confidence for r in rows if r.is_panel_detected and r.confidence > 0]

    avg_cov = round(sum(cov_values) / len(cov_values), 1) if cov_values else None
    avg_conf = round((sum(conf_values) / len(conf_values)) * 100.0, 1) if conf_values else None
    classified = clean_count + soiled_count
    clean_rate = round((clean_count / classified) * 100.0, 1) if classified > 0 else None

    stats = OverviewStats(
        total_inspections=total,
        clean_panels=clean_count,
        soiled_panels=soiled_count,
        uncertain_or_rejected=other_count,
        avg_soiling_coverage=avg_cov,
        avg_confidence=avg_conf,
        clean_rate_pct=clean_rate,
    )

    distribution = [
        {"name": "Clean", "value": clean_count, "color": "#10B981"},
        {"name": "Soiled", "value": soiled_count, "color": "#F59E0B"},
        {"name": "Uncertain / Rejected", "value": other_count, "color": "#64748B"},
    ]

    # Group by date (YYYY-MM-DD) for trend chart
    by_day: dict[str, list[InspectionRecord]] = {}
    for r in rows:
        day_str = r.created_at.strftime("%Y-%m-%d")
        by_day.setdefault(day_str, []).append(r)

    trends: List[TrendPoint] = []
    for day_str in sorted(by_day.keys()):
        day_rows = by_day[day_str]
        day_covs = [r.soiling_coverage_pct for r in day_rows if r.soiling_coverage_pct is not None and r.is_panel_detected]
        trends.append(
            TrendPoint(
                date=day_str,
                inspections=len(day_rows),
                clean=sum(1 for r in day_rows if r.prediction_label == "Clean"),
                soiled=sum(1 for r in day_rows if r.prediction_label == "Soiled"),
                avg_coverage=round(sum(day_covs) / len(day_covs), 1) if day_covs else None,
            )
        )

    # Soiling coverage histogram buckets
    buckets = [
        {"range": "0-10%", "count": 0},
        {"range": "10-25%", "count": 0},
        {"range": "25-50%", "count": 0},
        {"range": "50-75%", "count": 0},
        {"range": "75-100%", "count": 0},
    ]
    for cov in cov_values:
        if cov < 10:
            buckets[0]["count"] += 1
        elif cov < 25:
            buckets[1]["count"] += 1
        elif cov < 50:
            buckets[2]["count"] += 1
        elif cov < 75:
            buckets[3]["count"] += 1
        else:
            buckets[4]["count"] += 1

    # Source breakdown
    source_counts = {"upload": 0, "live_camera": 0, "sample": 0}
    for r in rows:
        source_counts[r.source] = source_counts.get(r.source, 0) + 1
    source_breakdown = [
        {"source": "Image Upload", "count": source_counts["upload"]},
        {"source": "Live Camera", "count": source_counts["live_camera"]},
        {"source": "Reference Sample", "count": source_counts["sample"]},
    ]

    return AnalyticsSummary(
        stats=stats,
        distribution=distribution,
        trends=trends,
        coverage_buckets=buckets,
        source_breakdown=source_breakdown,
    )
