import * as ort from "onnxruntime-web/wasm";
import type {
  AnalyticsSummary,
  AppSettings,
  InspectionResult,
  ModelMetricsReport,
  PipelineStageStatus,
  QualityDiagnostics,
  RecommendationOut,
  RoiBox,
  SampleImageItem,
  SystemHealth,
} from "@/types/inspection";

const STORAGE_RECORDS_KEY = "solarlens_browser_inspections_v1";
const STORAGE_SETTINGS_KEY = "solarlens_browser_settings_v1";
const MODEL_VERSION = "mobilenetv3-small-pv-v1.0.0 (ONNX Web)";

const DEFAULT_SETTINGS: AppSettings = {
  confidence_threshold: 0.7,
  panel_validation_threshold: 0.42,
  auto_detect_interval_sec: 3.0,
  prefer_gpu: false,
  save_live_inspections: true,
  enable_panel_validation: true,
};

let sessionPromise: Promise<ort.InferenceSession> | null = null;
let cachedMetrics: ModelMetricsReport | null | undefined = undefined;

function baseUrl(relPath: string): string {
  const base = import.meta.env.BASE_URL || "/";
  const cleanBase = base.endsWith("/") ? base : `${base}/`;
  const cleanRel = relPath.replace(/^\/+/, "");
  return `${cleanBase}${cleanRel}`;
}

async function getOnnxSession(): Promise<ort.InferenceSession> {
  if (!sessionPromise) {
    ort.env.wasm.wasmPaths = baseUrl("ort/");
    ort.env.wasm.numThreads = 1;
    sessionPromise = ort.InferenceSession.create(
      baseUrl("models/solarlens_mobilenetv3_v1.onnx"),
      { executionProviders: ["wasm"] }
    ).catch((err) => {
      sessionPromise = null;
      throw err;
    });
  }
  return sessionPromise;
}

async function fetchMetrics(): Promise<ModelMetricsReport | null> {
  if (cachedMetrics !== undefined) return cachedMetrics;
  try {
    const res = await fetch(baseUrl("models/model_metrics.json"));
    if (!res.ok) {
      cachedMetrics = null;
      return null;
    }
    cachedMetrics = (await res.json()) as ModelMetricsReport;
    return cachedMetrics;
  } catch {
    cachedMetrics = null;
    return null;
  }
}

function readStoredRecords(): InspectionResult[] {
  try {
    const raw = localStorage.getItem(STORAGE_RECORDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as InspectionResult[]) : [];
  } catch {
    return [];
  }
}

function writeStoredRecords(records: InspectionResult[]): void {
  try {
    // Cap at 40 entries with embedded thumbnails so localStorage stays well within quota
    localStorage.setItem(STORAGE_RECORDS_KEY, JSON.stringify(records.slice(0, 40)));
  } catch {
    // If quota is tight, keep newest 12
    try {
      localStorage.setItem(STORAGE_RECORDS_KEY, JSON.stringify(records.slice(0, 12)));
    } catch {
      // Ignore storage quota failure
    }
  }
}

export function getBrowserSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function updateBrowserSettings(payload: Partial<AppSettings>): AppSettings {
  const merged = { ...getBrowserSettings(), ...payload };
  try {
    localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(merged));
  } catch {
    // ignore
  }
  return merged;
}

export async function getBrowserHealth(): Promise<SystemHealth> {
  let modelReady = false;
  try {
    await getOnnxSession();
    modelReady = true;
  } catch {
    modelReady = false;
  }
  const metrics = await fetchMetrics();
  const records = readStoredRecords();
  return {
    status: "ok",
    backend_version: "1.0.0-wasm",
    python_version: "Browser WASM",
    model_loaded: modelReady,
    model_version: MODEL_VERSION,
    model_architecture: "MobileNetV3-Small (ONNX WebAssembly)",
    device_in_use: "wasm",
    cuda_available: false,
    database_connected: true,
    total_records: records.length,
    model_metrics: metrics,
  };
}

export async function getBrowserSamples(): Promise<SampleImageItem[]> {
  const res = await fetch(baseUrl("samples/samples.json"));
  if (!res.ok) return [];
  const items = (await res.json()) as SampleImageItem[];
  return items.map((item) => ({
    ...item,
    image_url: baseUrl(`samples/${item.filename}`),
  }));
}

export function listBrowserInspections(params?: {
  label?: string;
  source?: string;
  search?: string;
  limit?: number;
  offset?: number;
}): InspectionResult[] {
  let rows = readStoredRecords();
  if (params?.label && params.label !== "All") {
    rows = rows.filter((r) => r.prediction_label === params.label);
  }
  if (params?.source && params.source !== "All") {
    rows = rows.filter((r) => r.source === params.source);
  }
  if (params?.search?.trim()) {
    const q = params.search.trim().toLowerCase();
    rows = rows.filter((r) =>
      `${r.filename} ${r.recommendation.title} ${r.notes}`.toLowerCase().includes(q)
    );
  }
  const off = params?.offset ?? 0;
  const lim = params?.limit ?? 100;
  return rows.slice(off, off + lim);
}

export function getBrowserInspection(id: number): InspectionResult {
  const match = readStoredRecords().find((r) => r.id === id);
  if (!match) throw new Error("Inspection record not found.");
  return match;
}

export function updateBrowserInspectionNotes(id: number, notes: string): InspectionResult {
  const rows = readStoredRecords();
  const idx = rows.findIndex((r) => r.id === id);
  if (idx === -1) throw new Error("Inspection record not found.");
  rows[idx] = { ...rows[idx], notes };
  writeStoredRecords(rows);
  return rows[idx];
}

export function deleteBrowserInspection(id: number): { deleted: boolean; id: number } {
  const rows = readStoredRecords().filter((r) => r.id !== id);
  writeStoredRecords(rows);
  return { deleted: true, id };
}

export function clearBrowserInspections(): { cleared: boolean; count: number } {
  const rows = readStoredRecords();
  writeStoredRecords([]);
  return { cleared: true, count: rows.length };
}

export function getBrowserAnalytics(): AnalyticsSummary {
  const rows = readStoredRecords();
  const total = rows.length;
  const clean = rows.filter((r) => r.prediction_label === "Clean").length;
  const soiled = rows.filter((r) => r.prediction_label === "Soiled").length;
  const other = total - clean - soiled;

  const covs = rows
    .filter((r) => r.soiling_coverage_pct !== null && r.soiling_coverage_pct !== undefined && r.is_panel_detected)
    .map((r) => r.soiling_coverage_pct as number);
  const confs = rows
    .filter((r) => r.is_panel_detected && r.confidence > 0)
    .map((r) => r.confidence);

  const avgCov = covs.length ? Number((covs.reduce((a, b) => a + b, 0) / covs.length).toFixed(1)) : null;
  const avgConf = confs.length
    ? Number(((confs.reduce((a, b) => a + b, 0) / confs.length) * 100).toFixed(1))
    : null;
  const classified = clean + soiled;
  const cleanRate = classified > 0 ? Number(((clean / classified) * 100).toFixed(1)) : null;

  const byDay = new Map<string, InspectionResult[]>();
  for (const r of rows) {
    const day = r.created_at.slice(0, 10);
    const list = byDay.get(day) ?? [];
    list.push(r);
    byDay.set(day, list);
  }
  const trends = Array.from(byDay.keys())
    .sort()
    .map((date) => {
      const dayRows = byDay.get(date)!;
      const dayCovs = dayRows
        .filter((r) => r.soiling_coverage_pct !== null && r.soiling_coverage_pct !== undefined && r.is_panel_detected)
        .map((r) => r.soiling_coverage_pct as number);
      return {
        date,
        inspections: dayRows.length,
        clean: dayRows.filter((r) => r.prediction_label === "Clean").length,
        soiled: dayRows.filter((r) => r.prediction_label === "Soiled").length,
        avg_coverage: dayCovs.length
          ? Number((dayCovs.reduce((a, b) => a + b, 0) / dayCovs.length).toFixed(1))
          : null,
      };
    });

  const buckets = [
    { range: "0-10%", count: 0 },
    { range: "10-25%", count: 0 },
    { range: "25-50%", count: 0 },
    { range: "50-75%", count: 0 },
    { range: "75-100%", count: 0 },
  ];
  for (const c of covs) {
    if (c < 10) buckets[0].count++;
    else if (c < 25) buckets[1].count++;
    else if (c < 50) buckets[2].count++;
    else if (c < 75) buckets[3].count++;
    else buckets[4].count++;
  }

  return {
    stats: {
      total_inspections: total,
      clean_panels: clean,
      soiled_panels: soiled,
      uncertain_or_rejected: other,
      avg_soiling_coverage: avgCov,
      avg_confidence: avgConf,
      clean_rate_pct: cleanRate,
    },
    distribution: [
      { name: "Clean", value: clean, color: "#10B981" },
      { name: "Soiled", value: soiled, color: "#F59E0B" },
      { name: "Uncertain / Rejected", value: other, color: "#64748B" },
    ],
    trends,
    coverage_buckets: buckets,
    source_breakdown: [
      { source: "Image Upload", count: rows.filter((r) => r.source === "upload").length },
      { source: "Live Camera", count: rows.filter((r) => r.source === "live_camera").length },
      { source: "Reference Sample", count: rows.filter((r) => r.source === "sample").length },
    ],
  };
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : (d / max) * 255;
  const v = max * 255;
  return [h / 2, s, v]; // OpenCV-like H in [0,180]
}

async function blobToImage(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = "async";
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Could not decode image file safely."));
      img.src = url;
    });
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function makeRecommendation(
  label: string,
  confidence: number,
  coverage: number | null,
  quality: QualityDiagnostics,
  isPanelDetected: boolean
): RecommendationOut {
  if (!isPanelDetected) {
    return {
      priority: "Retake",
      title: "Solar Panel Region Required",
      detail:
        "The computer-vision validator could not reliably confirm a photovoltaic module in this frame. Select the panel region manually or confirm panel presence.",
      action_window: "Immediate re-frame",
      steps: [
        "Aim the camera directly at the solar panel surface filling 60-90% of the frame.",
        "If a panel is clearly visible, click Confirm Solar Panel & Analyze.",
      ],
    };
  }
  if (label === "Uncertain") {
    return {
      priority: "Advisory",
      title: "Uncertain Prediction — Manual Verification Recommended",
      detail: `Model confidence (${(confidence * 100).toFixed(1)}%) is below the configured threshold.`,
      action_window: "Verify on next check",
      steps: [
        "Capture another frame with even daylight illumination and steady focus.",
        ...quality.warnings.slice(0, 2),
      ],
    };
  }
  if (label === "Clean") {
    return {
      priority: "Normal",
      title: "Panel Surface Clean — Maintain Routine Schedule",
      detail: `No significant dust or particulate contamination detected (confidence ${(confidence * 100).toFixed(1)}%).`,
      action_window: "Next routine check in 2-4 weeks",
      steps: [
        "No cleaning intervention required at this time.",
        "Continue routine visual monitoring every 14-30 days or after dust storms.",
      ],
    };
  }
  const cov = coverage ?? 0;
  if (cov >= 45) {
    return {
      priority: "Urgent",
      title: "Heavy Soiling Detected — Immediate Cleaning Recommended",
      detail: `Substantial surface contamination detected (~${cov.toFixed(1)}% estimated optical coverage, confidence ${(confidence * 100).toFixed(1)}%).`,
      action_window: "Within 24-48 hours",
      steps: [
        "Schedule soft-water rinse and non-abrasive microfiber or soft-bristle PV brush cleaning.",
        "Clean during early morning or evening when panel glass is cool.",
      ],
    };
  }
  if (cov >= 20) {
    return {
      priority: "Action Required",
      title: "Moderate Soiling Detected — Plan Panel Cleaning",
      detail: `Visible dust accumulation detected across ~${cov.toFixed(1)}% of the inspected region (confidence ${(confidence * 100).toFixed(1)}%).`,
      action_window: "Within 3-7 days",
      steps: [
        "Use low-TDS water with a soft squeegee or microfiber mop.",
        "Avoid harsh detergents or abrasive pads.",
      ],
    };
  }
  return {
    priority: "Advisory",
    title: "Light Surface Soiling — Monitor or Spot Clean",
    detail: `Light dust or early contamination detected (~${cov.toFixed(1)}% estimated coverage, confidence ${(confidence * 100).toFixed(1)}%).`,
    action_window: "Within 1-2 weeks",
    steps: [
      "Perform a gentle dry microfiber wipe or light deionized water rinse.",
      "Track soiling progression across subsequent inspections.",
    ],
  };
}

export async function inspectInBrowser(opts: {
  file: File | Blob;
  filename?: string;
  source?: "upload" | "live_camera" | "sample";
  manualPanelConfirmed?: boolean;
  saveRecord?: boolean;
  roi?: RoiBox | null;
  notes?: string;
}): Promise<InspectionResult> {
  const tStart = performance.now();
  const settings = getBrowserSettings();
  const stages: PipelineStageStatus[] = [];

  if (opts.file.size > 10 * 1024 * 1024) {
    throw new Error("Image size exceeds the maximum allowed limit of 10 MB.");
  }

  const tVal = performance.now();
  const img = await blobToImage(opts.file);
  if (img.naturalWidth < 64 || img.naturalHeight < 64) {
    throw new Error(
      `Image resolution (${img.naturalWidth}x${img.naturalHeight}) is too small. Minimum supported size is 64x64 px.`
    );
  }
  stages.push({
    stage: "Image Validation",
    status: "completed",
    detail: `Decoded ${img.naturalWidth}x${img.naturalHeight}px (${(opts.file.size / 1024).toFixed(1)} KB)`,
    duration_ms: Number((performance.now() - tVal).toFixed(2)),
  });

  // Draw display-sized original canvas (max 900px) so localStorage persistence is crisp and lightweight
  const scaleOrig = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight));
  const dispW = Math.max(64, Math.round(img.naturalWidth * scaleOrig));
  const dispH = Math.max(64, Math.round(img.naturalHeight * scaleOrig));

  const origCanvas = document.createElement("canvas");
  origCanvas.width = dispW;
  origCanvas.height = dispH;
  const origCtx = origCanvas.getContext("2d")!;
  origCtx.drawImage(img, 0, 0, dispW, dispH);
  const originalDataUrl = origCanvas.toDataURL("image/jpeg", 0.88);

  // ROI bounds in display pixels
  const roi = opts.roi ?? null;
  const rx = roi ? Math.max(0, Math.round(roi.x * dispW)) : 0;
  const ry = roi ? Math.max(0, Math.round(roi.y * dispH)) : 0;
  const rw = roi ? Math.max(24, Math.min(dispW - rx, Math.round(roi.w * dispW))) : dispW;
  const rh = roi ? Math.max(24, Math.min(dispH - ry, Math.round(roi.h * dispH))) : dispH;

  // Stage 3: Preprocessing & Quality Diagnostics on 224x224 ROI
  const tPrep = performance.now();
  const prepCanvas = document.createElement("canvas");
  prepCanvas.width = 224;
  prepCanvas.height = 224;
  const prepCtx = prepCanvas.getContext("2d")!;
  prepCtx.drawImage(origCanvas, rx, ry, rw, rh, 0, 0, 224, 224);
  const imgData = prepCtx.getImageData(0, 0, 224, 224).data;

  const gray = new Float32Array(224 * 224);
  let sumLum = 0;
  let darkCount = 0;
  let brightCount = 0;
  for (let i = 0; i < 224 * 224; i++) {
    const r = imgData[i * 4];
    const g = imgData[i * 4 + 1];
    const b = imgData[i * 4 + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    gray[i] = lum;
    sumLum += lum;
    if (lum < 28) darkCount++;
    if (lum > 242) brightCount++;
  }
  const brightness = sumLum / (224 * 224);

  // Laplacian variance for sharpness
  let lapSum = 0;
  let lapSqSum = 0;
  let lapCount = 0;
  for (let y = 1; y < 223; y++) {
    for (let x = 1; x < 223; x++) {
      const idx = y * 224 + x;
      const lap =
        gray[idx - 224] + gray[idx + 224] + gray[idx - 1] + gray[idx + 1] - 4 * gray[idx];
      lapSum += lap;
      lapSqSum += lap * lap;
      lapCount++;
    }
  }
  const lapMean = lapSum / lapCount;
  const blurScore = Math.max(0, lapSqSum / lapCount - lapMean * lapMean);
  const isBlurry = blurScore < 35;
  const warnings: string[] = [];
  if (isBlurry) {
    warnings.push(
      `Low sharpness detected (variance ${blurScore.toFixed(1)}). Hold camera steady for clearer inspection.`
    );
  }
  let lightingStatus: "optimal" | "dark" | "overexposed" = "optimal";
  if (brightness < 48 || darkCount / (224 * 224) > 0.55) {
    lightingStatus = "dark";
    warnings.push("Low-light image detected. Poor illumination can hide dust cues.");
  } else if (brightness > 218 || brightCount / (224 * 224) > 0.42) {
    lightingStatus = "overexposed";
    warnings.push("Strong glare or overexposure detected.");
  }
  const quality: QualityDiagnostics = {
    width: img.naturalWidth,
    height: img.naturalHeight,
    blur_score: Number(blurScore.toFixed(2)),
    is_blurry: isBlurry,
    brightness: Number(brightness.toFixed(2)),
    lighting_status: lightingStatus,
    warnings,
  };
  stages.push({
    stage: "Preprocessing & Quality",
    status: warnings.length ? "warning" : "completed",
    detail: warnings.length
      ? warnings.join("; ")
      : `Sharpness ${quality.blur_score.toFixed(1)}, brightness ${quality.brightness.toFixed(1)} (optimal)`,
    duration_ms: Number((performance.now() - tPrep).toFixed(2)),
  });

  // Stage 4: Panel Validation (orthogonal grid gradients + PV chromatic profile)
  const tPv = performance.now();
  let strongOrtho = 0;
  let totalGrad = 0;
  let pvMatch = 0;
  let nonPvVivid = 0;
  const nPix = 224 * 224;

  for (let y = 1; y < 223; y++) {
    for (let x = 1; x < 223; x++) {
      const idx = y * 224 + x;
      const gx = Math.abs(gray[idx + 1] - gray[idx - 1]);
      const gy = Math.abs(gray[idx + 224] - gray[idx - 224]);
      const mag = gx + gy;
      if (mag > 32) {
        totalGrad++;
        if ((gx > gy * 2.1) || (gy > gx * 2.1)) {
          strongOrtho++;
        }
      }
      const p = idx * 4;
      const [h, s, v] = rgbToHsv(imgData[p], imgData[p + 1], imgData[p + 2]);
      const isBluePv = h >= 90 && h <= 135 && s >= 28 && v >= 18 && v <= 235;
      const isDarkMono = v <= 85 && s <= 95;
      const isDustOrFrame = (h >= 8 && h <= 32 && s <= 135 && v >= 60) || s <= 45;
      const isVividOther =
        (h >= 38 && h <= 86 && s >= 75) || (h <= 6 && s >= 130) || (h >= 145 && s >= 95);
      if (isBluePv || isDarkMono || isDustOrFrame) pvMatch++;
      if (isVividOther) nonPvVivid++;
    }
  }

  const edgeRatio = totalGrad / nPix;
  const structurePresence = edgeRatio < 0.006 ? (edgeRatio / 0.006) * 0.25 : 1.0;
  const orthoRatio = totalGrad > 0 ? strongOrtho / totalGrad : 0;
  const surfaceScore = Math.max(
    0,
    Math.min(1, (pvMatch / nPix - 0.25) / 0.6 - (nonPvVivid / nPix) * 1.4)
  );
  const panelScore = Number(
    Math.max(0, Math.min(1, structurePresence * (0.48 * Math.min(1, orthoRatio * 1.25) + 0.52 * surfaceScore))).toFixed(3)
  );

  const manualConfirmed = Boolean(opts.manualPanelConfirmed);
  const isPanelDetected =
    !settings.enable_panel_validation ||
    manualConfirmed ||
    panelScore >= settings.panel_validation_threshold;

  stages.push({
    stage: "Panel Validation",
    status: isPanelDetected ? "completed" : "blocked",
    detail: isPanelDetected
      ? manualConfirmed
        ? "Solar panel region manually confirmed by operator."
        : `Photovoltaic module cues verified (score ${panelScore.toFixed(2)}).`
      : `Could not confirm a solar panel (score ${panelScore.toFixed(2)} < ${settings.panel_validation_threshold.toFixed(2)}).`,
    duration_ms: Number((performance.now() - tPv).toFixed(2)),
  });

  let predictionLabel = "Panel Not Detected";
  let rawLabel: string | null = null;
  let confidence = 0;
  let cleanProb = 0;
  let soiledProb = 0;
  let coveragePct: number | null = null;
  let overlayDataUrl: string | null = null;
  let infMs = 0;

  if (isPanelDetected) {
    // Stage 5: ONNX MobileNetV3-Small Inference
    const tInf = performance.now();
    const floatInput = new Float32Array(3 * 224 * 224);
    const mean = [0.485, 0.456, 0.406];
    const std = [0.229, 0.224, 0.225];
    const hw = 224 * 224;
    for (let i = 0; i < hw; i++) {
      floatInput[i] = (imgData[i * 4] / 255 - mean[0]) / std[0];
      floatInput[hw + i] = (imgData[i * 4 + 1] / 255 - mean[1]) / std[1];
      floatInput[2 * hw + i] = (imgData[i * 4 + 2] / 255 - mean[2]) / std[2];
    }

    const session = await getOnnxSession();
    const tensor = new ort.Tensor("float32", floatInput, [1, 3, 224, 224]);
    const outputMap = await session.run({ input: tensor });
    const logits = outputMap.logits.data as Float32Array;
    const maxLogit = Math.max(logits[0], logits[1]);
    const exp0 = Math.exp(logits[0] - maxLogit);
    const exp1 = Math.exp(logits[1] - maxLogit);
    const denom = exp0 + exp1;
    cleanProb = Number((exp0 / denom).toFixed(4));
    soiledProb = Number((exp1 / denom).toFixed(4));
    rawLabel = soiledProb >= cleanProb ? "Soiled" : "Clean";
    confidence = Number(Math.max(cleanProb, soiledProb).toFixed(4));
    predictionLabel = confidence < settings.confidence_threshold ? "Uncertain" : rawLabel;
    infMs = Number((performance.now() - tInf).toFixed(2));

    stages.push({
      stage: "AI Model Inference",
      status: predictionLabel === "Uncertain" ? "warning" : "completed",
      detail: `${predictionLabel} (raw=${rawLabel}, conf=${(confidence * 100).toFixed(1)}%, WebAssembly ONNX)`,
      duration_ms: infMs,
    });

    // Stage 6: Optical Soiling Coverage & Heatmap Overlay
    const tCov = performance.now();
    const heatCanvas = document.createElement("canvas");
    heatCanvas.width = 224;
    heatCanvas.height = 224;
    const heatCtx = heatCanvas.getContext("2d")!;
    const heatImg = heatCtx.createImageData(224, 224);

    let strongPix = 0;
    let lightPix = 0;
    for (let i = 0; i < hw; i++) {
      const r = imgData[i * 4];
      const g = imgData[i * 4 + 1];
      const b = imgData[i * 4 + 2];
      // Warm dusty / earthy / bird-dropping chromatic deviation vs blue/dark PV silicon
      const warmth = Math.max(0, (r * 0.55 + g * 0.45 - b * 0.92) / 90);
      const chalk = Math.max(0, (Math.min(r, g, b) - 140) / 85);
      const score = Math.min(1, Math.max(warmth, chalk * 0.85));
      if (score > 0.28) strongPix++;
      if (score > 0.16) lightPix++;

      const alpha = predictionLabel === "Clean" ? 0 : Math.max(0, Math.min(185, Math.round((score - 0.14) * 260)));
      heatImg.data[i * 4] = 245;
      heatImg.data[i * 4 + 1] = Math.max(45, Math.round(165 - score * 115));
      heatImg.data[i * 4 + 2] = 18;
      heatImg.data[i * 4 + 3] = predictionLabel === "Uncertain" ? Math.round(alpha * 0.6) : alpha;
    }
    heatCtx.putImageData(heatImg, 0, 0);

    if (predictionLabel === "Clean") {
      coveragePct = Number(Math.min(4.5, (strongPix / hw) * 35).toFixed(1));
    } else if (predictionLabel === "Uncertain") {
      coveragePct = Number(Math.max(2, Math.min(65, (lightPix / hw) * 100 * soiledProb)).toFixed(1));
    } else {
      const rawCov = 0.65 * ((strongPix / hw) * 100) + 0.35 * ((lightPix / hw) * 100);
      coveragePct = Number(Math.max(6, Math.min(96.5, rawCov * (0.85 + 0.35 * soiledProb))).toFixed(1));
    }

    const overlayCanvas = document.createElement("canvas");
    overlayCanvas.width = dispW;
    overlayCanvas.height = dispH;
    const oCtx = overlayCanvas.getContext("2d")!;
    oCtx.drawImage(origCanvas, 0, 0);
    if (predictionLabel !== "Clean") {
      oCtx.drawImage(heatCanvas, rx, ry, rw, rh);
    }
    if (roi) {
      oCtx.strokeStyle = predictionLabel === "Clean" ? "#10B981" : "#F59E0B";
      oCtx.lineWidth = 3;
      oCtx.strokeRect(rx, ry, rw, rh);
    }
    overlayDataUrl = overlayCanvas.toDataURL("image/jpeg", 0.88);

    stages.push({
      stage: "Soiling Analysis",
      status: "completed",
      detail: `Estimated optical surface coverage: ${coveragePct.toFixed(1)}%`,
      duration_ms: Number((performance.now() - tCov).toFixed(2)),
    });
  } else {
    stages.push({
      stage: "AI Model Inference",
      status: "skipped",
      detail: "Skipped because no recognizable solar panel was confirmed.",
      duration_ms: 0,
    });
    stages.push({
      stage: "Soiling Analysis",
      status: "skipped",
      detail: "Skipped until panel region is confirmed.",
      duration_ms: 0,
    });
  }

  const recommendation = makeRecommendation(
    predictionLabel,
    confidence,
    coveragePct,
    quality,
    isPanelDetected
  );
  stages.push({
    stage: "Recommendation",
    status: "completed",
    detail: `[${recommendation.priority}] ${recommendation.title}`,
    duration_ms: Number((performance.now() - tStart).toFixed(2)),
  });

  const shouldSave =
    opts.saveRecord !== undefined
      ? opts.saveRecord
      : opts.source === "live_camera"
      ? settings.save_live_inspections
      : true;

  const existing = readStoredRecords();
  const nextId = existing.length > 0 ? Math.max(...existing.map((r) => r.id ?? 0)) + 1 : 1;

  const result: InspectionResult = {
    id: shouldSave ? nextId : null,
    created_at: new Date().toISOString(),
    source: opts.source ?? "upload",
    filename: opts.filename ?? "panel.jpg",
    original_image_url: originalDataUrl,
    overlay_image_url: overlayDataUrl,
    is_panel_detected: isPanelDetected,
    panel_validation_score: panelScore,
    manual_panel_confirmed: manualConfirmed,
    roi,
    prediction_label: predictionLabel,
    raw_model_label: rawLabel,
    confidence,
    clean_probability: cleanProb,
    soiled_probability: soiledProb,
    soiling_coverage_pct: coveragePct,
    quality,
    panel_validation: {
      is_panel_detected: isPanelDetected,
      panel_confidence: panelScore,
      manual_confirmed: manualConfirmed,
      roi_used: roi,
      cues: {
        orthogonal_ratio: Number(orthoRatio.toFixed(3)),
        surface_profile_score: Number(surfaceScore.toFixed(3)),
      },
      message: isPanelDetected
        ? "Solar panel verified in browser."
        : "Solar panel not detected; confirm manually or draw ROI.",
    },
    recommendation,
    pipeline_stages: stages,
    model_version: MODEL_VERSION,
    inference_device: "wasm",
    inference_time_ms: infMs,
    notes: opts.notes ?? "",
    saved_to_history: shouldSave,
  };

  if (shouldSave) {
    writeStoredRecords([result, ...existing]);
  }

  return result;
}
