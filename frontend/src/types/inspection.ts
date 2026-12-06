export type PageId =
  | "overview"
  | "live"
  | "upload"
  | "results"
  | "analytics"
  | "history"
  | "how-it-works"
  | "about"
  | "settings";

export interface RoiBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface QualityDiagnostics {
  width: number;
  height: number;
  blur_score: number;
  is_blurry: boolean;
  brightness: number;
  lighting_status: "optimal" | "dark" | "overexposed";
  warnings: string[];
}

export interface PanelValidationResult {
  is_panel_detected: boolean;
  panel_confidence: number;
  manual_confirmed: boolean;
  roi_used?: RoiBox | null;
  cues: Record<string, number>;
  message: string;
}

export interface RecommendationOut {
  priority: "Normal" | "Advisory" | "Action Required" | "Urgent" | "Retake" | string;
  title: string;
  detail: string;
  action_window: string;
  steps: string[];
}

export interface PipelineStageStatus {
  stage: string;
  status: "completed" | "warning" | "blocked" | "skipped";
  detail: string;
  duration_ms: number;
}

export interface InspectionResult {
  id: number | null;
  created_at: string;
  source: "upload" | "live_camera" | "sample" | string;
  filename: string;
  original_image_url: string;
  overlay_image_url?: string | null;
  is_panel_detected: boolean;
  panel_validation_score: number;
  manual_panel_confirmed: boolean;
  roi?: RoiBox | null;
  prediction_label: "Clean" | "Soiled" | "Uncertain" | "Panel Not Detected" | string;
  raw_model_label?: string | null;
  confidence: number;
  clean_probability: number;
  soiled_probability: number;
  soiling_coverage_pct?: number | null;
  quality: QualityDiagnostics;
  panel_validation?: PanelValidationResult | null;
  recommendation: RecommendationOut;
  pipeline_stages?: PipelineStageStatus[] | null;
  model_version: string;
  inference_device: string;
  inference_time_ms: number;
  notes: string;
  saved_to_history: boolean;
}

export interface OverviewStats {
  total_inspections: number;
  clean_panels: number;
  soiled_panels: number;
  uncertain_or_rejected: number;
  avg_soiling_coverage: number | null;
  avg_confidence: number | null;
  clean_rate_pct: number | null;
}

export interface TrendPoint {
  date: string;
  inspections: number;
  clean: number;
  soiled: number;
  avg_coverage: number | null;
}

export interface AnalyticsSummary {
  stats: OverviewStats;
  distribution: { name: string; value: number; color: string }[];
  trends: TrendPoint[];
  coverage_buckets: { range: string; count: number }[];
  source_breakdown: { source: string; count: number }[];
}

export interface AppSettings {
  confidence_threshold: number;
  panel_validation_threshold: number;
  auto_detect_interval_sec: number;
  prefer_gpu: boolean;
  save_live_inspections: boolean;
  enable_panel_validation: boolean;
}

export interface ModelMetricsReport {
  model_version: string;
  architecture: string;
  pretrained_backbone: boolean;
  trained_at: string;
  training_duration_sec: number;
  dataset_note: string;
  is_synthetic_benchmark: boolean;
  splits: { train: number; val: number; test: number };
  test_metrics: {
    num_samples: number;
    accuracy: number;
    precision: number;
    recall: number;
    f1_score: number;
    roc_auc: number;
    confusion_matrix: {
      labels: string[];
      matrix: number[][];
    };
  };
}

export interface SystemHealth {
  status: string;
  backend_version: string;
  python_version: string;
  model_loaded: boolean;
  model_version: string;
  model_architecture: string;
  device_in_use: string;
  cuda_available: boolean;
  database_connected: boolean;
  total_records: number;
  model_metrics?: ModelMetricsReport | null;
}

export interface SampleImageItem {
  id: string;
  filename: string;
  title: string;
  expected_label: string;
  reference_coverage_pct: number;
  is_synthetic_reference: boolean;
  image_url: string;
}
