"""Pydantic schemas for SolarLens AI REST API."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field


class RoiBox(BaseModel):
    x: float = Field(..., ge=0.0, le=1.0, description="Normalized left coordinate [0,1]")
    y: float = Field(..., ge=0.0, le=1.0, description="Normalized top coordinate [0,1]")
    w: float = Field(..., gt=0.0, le=1.0, description="Normalized width (0,1]")
    h: float = Field(..., gt=0.0, le=1.0, description="Normalized height (0,1]")


class QualityDiagnostics(BaseModel):
    width: int
    height: int
    blur_score: float
    is_blurry: bool
    brightness: float
    lighting_status: str  # optimal | dark | overexposed
    warnings: List[str]


class PanelValidationResult(BaseModel):
    is_panel_detected: bool
    panel_confidence: float
    manual_confirmed: bool
    roi_used: Optional[RoiBox] = None
    cues: Dict[str, float]
    message: str


class RecommendationOut(BaseModel):
    priority: str  # Normal | Advisory | Action Required | Urgent | Retake
    title: str
    detail: str
    action_window: str
    steps: List[str]


class PipelineStageStatus(BaseModel):
    stage: str
    status: str  # completed | warning | blocked | skipped
    detail: str
    duration_ms: float


class InspectionOut(BaseModel):
    id: Optional[int] = None
    created_at: datetime
    source: str
    filename: str
    original_image_url: str
    overlay_image_url: Optional[str] = None

    is_panel_detected: bool
    panel_validation_score: float
    manual_panel_confirmed: bool
    roi: Optional[RoiBox] = None

    prediction_label: str  # Clean | Soiled | Uncertain | Panel Not Detected
    raw_model_label: Optional[str] = None
    confidence: float
    clean_probability: float
    soiled_probability: float
    soiling_coverage_pct: Optional[float] = None

    quality: QualityDiagnostics
    panel_validation: Optional[PanelValidationResult] = None
    recommendation: RecommendationOut
    pipeline_stages: Optional[List[PipelineStageStatus]] = None

    model_version: str
    inference_device: str
    inference_time_ms: float
    notes: str = ""
    saved_to_history: bool = True


class InspectionUpdate(BaseModel):
    notes: Optional[str] = None


class OverviewStats(BaseModel):
    total_inspections: int
    clean_panels: int
    soiled_panels: int
    uncertain_or_rejected: int
    avg_soiling_coverage: Optional[float]
    avg_confidence: Optional[float]
    clean_rate_pct: Optional[float]


class TrendPoint(BaseModel):
    date: str
    inspections: int
    clean: int
    soiled: int
    avg_coverage: Optional[float]


class AnalyticsSummary(BaseModel):
    stats: OverviewStats
    distribution: List[Dict[str, Any]]
    trends: List[TrendPoint]
    coverage_buckets: List[Dict[str, Any]]
    source_breakdown: List[Dict[str, Any]]


class SettingsOut(BaseModel):
    confidence_threshold: float
    panel_validation_threshold: float
    auto_detect_interval_sec: float
    prefer_gpu: bool
    save_live_inspections: bool
    enable_panel_validation: bool


class SettingsUpdate(BaseModel):
    confidence_threshold: Optional[float] = Field(None, ge=0.50, le=0.98)
    panel_validation_threshold: Optional[float] = Field(None, ge=0.15, le=0.85)
    auto_detect_interval_sec: Optional[float] = Field(None, ge=1.0, le=30.0)
    prefer_gpu: Optional[bool] = None
    save_live_inspections: Optional[bool] = None
    enable_panel_validation: Optional[bool] = None


class SystemHealthOut(BaseModel):
    status: str
    backend_version: str
    python_version: str
    model_loaded: bool
    model_version: str
    model_architecture: str
    device_in_use: str
    cuda_available: bool
    database_connected: bool
    total_records: int
    model_metrics: Optional[Dict[str, Any]] = None
