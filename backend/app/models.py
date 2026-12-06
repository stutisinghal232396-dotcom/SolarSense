"""SQLAlchemy ORM models for SolarLens AI."""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import Boolean, Column, DateTime, Float, Integer, String, Text

from .database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class InspectionRecord(Base):
    __tablename__ = "inspections"

    id = Column(Integer, primary_key=True, index=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, index=True, nullable=False)
    source = Column(String(32), default="upload", nullable=False)  # upload | live_camera | sample
    filename = Column(String(255), nullable=False)
    original_image_path = Column(String(512), nullable=False)
    overlay_image_path = Column(String(512), nullable=True)

    # Panel validation stage
    is_panel_detected = Column(Boolean, default=True, nullable=False)
    panel_validation_score = Column(Float, default=0.0, nullable=False)
    manual_panel_confirmed = Column(Boolean, default=False, nullable=False)
    roi_json = Column(Text, nullable=True)

    # Classification & soiling results
    prediction_label = Column(String(32), nullable=False, index=True)  # Clean | Soiled | Uncertain | Panel Not Detected
    raw_model_label = Column(String(32), nullable=True)
    confidence = Column(Float, default=0.0, nullable=False)
    clean_probability = Column(Float, default=0.0, nullable=False)
    soiled_probability = Column(Float, default=0.0, nullable=False)
    soiling_coverage_pct = Column(Float, nullable=True)

    # Image quality diagnostics
    image_width = Column(Integer, default=0, nullable=False)
    image_height = Column(Integer, default=0, nullable=False)
    quality_blur_score = Column(Float, default=0.0, nullable=False)
    quality_brightness = Column(Float, default=0.0, nullable=False)
    quality_warnings_json = Column(Text, default="[]", nullable=False)

    # Maintenance recommendation
    recommendation_priority = Column(String(32), default="Normal", nullable=False)
    recommendation_title = Column(String(255), default="", nullable=False)
    recommendation_detail = Column(Text, default="", nullable=False)
    action_window = Column(String(128), default="", nullable=False)

    # Model & telemetry
    model_version = Column(String(64), default="unknown", nullable=False)
    inference_device = Column(String(32), default="cpu", nullable=False)
    inference_time_ms = Column(Float, default=0.0, nullable=False)
    notes = Column(Text, default="", nullable=False)


class AppSettings(Base):
    __tablename__ = "app_settings"

    id = Column(Integer, primary_key=True, default=1)
    confidence_threshold = Column(Float, default=0.70, nullable=False)
    panel_validation_threshold = Column(Float, default=0.42, nullable=False)
    auto_detect_interval_sec = Column(Float, default=3.0, nullable=False)
    prefer_gpu = Column(Boolean, default=False, nullable=False)
    save_live_inspections = Column(Boolean, default=True, nullable=False)
    enable_panel_validation = Column(Boolean, default=True, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)
