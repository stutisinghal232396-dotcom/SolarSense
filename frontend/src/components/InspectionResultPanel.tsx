import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Cpu,
  Layers,
  Lightbulb,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { cn, formatDateTime, formatSourceLabel } from "@/lib/utils";
import type { InspectionResult } from "@/types/inspection";

interface InspectionResultPanelProps {
  result: InspectionResult;
  onConfirmPanel?: () => void;
  confirming?: boolean;
  compact?: boolean;
}

export const InspectionResultPanel: React.FC<InspectionResultPanelProps> = ({
  result,
  onConfirmPanel,
  confirming = false,
  compact = false,
}) => {
  const [viewMode, setViewMode] = useState<"original" | "overlay">(
    result.overlay_image_url ? "overlay" : "original"
  );
  const [showDetails, setShowDetails] = useState(false);

  const isSoiled = result.prediction_label === "Soiled";
  const isClean = result.prediction_label === "Clean";
  const isBlocked = result.prediction_label === "Panel Not Detected";

  const activeImageUrl =
    viewMode === "overlay" && result.overlay_image_url
      ? result.overlay_image_url
      : result.original_image_url;

  const confPct = Math.round(result.confidence * 100);

  return (
    <div className="space-y-5">
      {/* Main Detection Result Layout (Strictly matching Screenshot 1) */}
      <div className={cn("grid gap-6 items-start", compact ? "grid-cols-1" : "grid-cols-1 lg:grid-cols-12")}>
        {/* Left: Framed Captured / Uploaded Panel Image */}
        <div className={cn("space-y-3", compact ? "" : "lg:col-span-7")}>
          <div className="relative overflow-hidden rounded-2xl border-2 border-white/80 bg-[#0F1322] shadow-panel">
            <img
              src={activeImageUrl}
              alt={result.filename}
              className="w-full max-h-[430px] object-cover mx-auto block"
            />

            {/* View mode toggle pill floating cleanly on top-right */}
            {result.overlay_image_url && (
              <div className="absolute top-3 right-3 inline-flex rounded-xl border border-white/20 bg-[#141724]/85 p-1 backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => setViewMode("original")}
                  className={cn(
                    "rounded-lg px-2.5 py-1 text-xs font-medium transition-colors",
                    viewMode === "original"
                      ? "bg-[#6741D9] text-white"
                      : "text-slate-300 hover:text-white"
                  )}
                >
                  Original
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("overlay")}
                  className={cn(
                    "rounded-lg px-2.5 py-1 text-xs font-medium transition-colors",
                    viewMode === "overlay"
                      ? "bg-[#6741D9] text-white"
                      : "text-slate-300 hover:text-white"
                  )}
                >
                  AI Soiling Map
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#7AA5E8]">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" />
              {formatSourceLabel(result.source)} · {formatDateTime(result.created_at)}
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-300">
              <Cpu className="h-3.5 w-3.5 text-[#9F8FEF]" />
              {result.model_version} · {result.inference_time_ms.toFixed(1)} ms
            </span>
          </div>
        </div>

        {/* Right: Crisp White Result Card (Strictly matching Screenshot 1) */}
        <div
          className={cn(
            "rounded-2xl bg-white p-5 sm:p-6 text-slate-900 shadow-2xl border border-slate-200 space-y-5",
            compact ? "" : "lg:col-span-5"
          )}
        >
          {/* Status Banner Pill */}
          <div
            className={cn(
              "flex items-center justify-center gap-2.5 rounded-xl px-4 py-3 text-base font-bold",
              isSoiled && "bg-[#FDECEC] text-[#B91C1C]",
              isClean && "bg-[#E7F9F0] text-[#0F8B54]",
              isBlocked && "bg-[#FEF3C7] text-[#B45309]",
              !isSoiled && !isClean && !isBlocked && "bg-[#EEF2FF] text-[#4338CA]"
            )}
          >
            {isClean ? (
              <CheckCircle2 className="h-5 w-5 shrink-0" />
            ) : isBlocked ? (
              <ShieldAlert className="h-5 w-5 shrink-0" />
            ) : (
              <AlertTriangle className="h-5 w-5 shrink-0" />
            )}
            <span>
              {isSoiled
                ? "Soiling Detected"
                : isClean
                ? "Clean Solar Panel"
                : isBlocked
                ? "Panel Not Confirmed"
                : "Uncertain Prediction"}
            </span>
          </div>

          {/* Primary Metrics Rows */}
          {result.is_panel_detected ? (
            <div className="space-y-3 text-[15px]">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-700">Soiling Level:</span>
                <span
                  className={cn(
                    "font-display text-lg font-bold",
                    isSoiled ? "text-[#B91C1C]" : "text-[#0F8B54]"
                  )}
                >
                  {result.soiling_coverage_pct !== null && result.soiling_coverage_pct !== undefined
                    ? `${result.soiling_coverage_pct.toFixed(1)}%`
                    : "—"}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-700">Status:</span>
                <span
                  className={cn(
                    "font-bold",
                    isSoiled
                      ? "text-[#B91C1C]"
                      : isClean
                      ? "text-[#0F8B54]"
                      : "text-[#4338CA]"
                  )}
                >
                  {isSoiled ? "Dirty / Soiled" : result.prediction_label}
                </span>
              </div>

              <div className="space-y-2 pt-0.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700">Confidence:</span>
                  <span className="font-display text-base font-bold text-[#149B6B]">
                    {result.confidence.toFixed(2)} ({confPct}%)
                  </span>
                </div>
                <div className="h-3 w-full rounded-full bg-[#D6EFE4] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#24BF7E] transition-all duration-500"
                    style={{ width: `${confPct}%` }}
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-slate-700 space-y-2.5">
              <p className="font-semibold text-amber-900">
                Panel validation score: {(result.panel_validation_score * 100).toFixed(0)}%
              </p>
              <p className="leading-relaxed">
                SolarLens AI did not detect clear PV module grid lines in this frame, so it will not guess Clean or Soiled.
              </p>
              {onConfirmPanel && (
                <Button
                  type="button"
                  size="sm"
                  disabled={confirming}
                  onClick={onConfirmPanel}
                  className="w-full"
                >
                  <ShieldCheck className="h-4 w-4" />
                  {confirming ? "Re-analyzing..." : "Confirm Solar Panel & Analyze"}
                </Button>
              )}
            </div>
          )}

          {/* Recommendation Lavender Sub-Card */}
          <div className="rounded-xl bg-[#F2F0FD] border border-[#E4DFF9] p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-sm font-bold text-[#1D223A]">
              <Lightbulb className="h-4 w-4 text-[#6741D9] shrink-0" />
              <span>Recommendation</span>
            </div>
            <p className="text-xs font-medium text-slate-700 leading-relaxed">
              {result.recommendation.detail}
            </p>
            <p className="text-[11px] font-semibold text-[#6741D9] pt-0.5">
              Action Window: {result.recommendation.action_window}
            </p>
          </div>
        </div>
      </div>

      {/* Expandable Technical Diagnostics & Pipeline Telemetry */}
      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0 py-3">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Layers className="h-4 w-4 text-[#9F8FEF]" />
            Detailed Diagnostics, Image Quality & Pipeline Telemetry
          </CardTitle>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setShowDetails((s) => !s)}
          >
            {showDetails ? (
              <>
                Hide Details <ChevronUp className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                Show Details <ChevronDown className="h-3.5 w-3.5" />
              </>
            )}
          </Button>
        </CardHeader>

        {showDetails && (
          <CardContent className="space-y-4 pt-1">
            <div className="grid gap-4 md:grid-cols-2">
              {/* Probabilities & Image Quality */}
              <div className="rounded-xl border border-white/10 bg-[#171B2D] p-4 space-y-3 text-xs">
                <p className="font-semibold text-white">Model Class Probabilities & Quality</p>
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-emerald-400">Clean (Class 0)</span>
                    <span className="font-mono text-white">
                      {(result.clean_probability * 100).toFixed(1)}%
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-amber-400">Soiled (Class 1)</span>
                    <span className="font-mono text-white">
                      {(result.soiled_probability * 100).toFixed(1)}%
                    </span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-white/10 text-slate-300">
                    <span>Resolution: {result.quality.width}×{result.quality.height}</span>
                    <span>Sharpness: {result.quality.blur_score.toFixed(0)}</span>
                    <span className="capitalize">Light: {result.quality.lighting_status}</span>
                  </div>
                </div>
                {result.quality.warnings.length > 0 && (
                  <div className="rounded-lg bg-amber-500/10 border border-amber-500/25 p-2 text-amber-300">
                    {result.quality.warnings.map((w, idx) => (
                      <p key={idx}>• {w}</p>
                    ))}
                  </div>
                )}
              </div>

              {/* Action Checklist */}
              <div className="rounded-xl border border-white/10 bg-[#171B2D] p-4 space-y-2 text-xs">
                <p className="font-semibold text-white">Recommended Maintenance Steps</p>
                <ul className="space-y-1.5 text-slate-300">
                  {result.recommendation.steps.map((step, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#9F8FEF] shrink-0" />
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>
                <p className="text-[11px] text-slate-400 pt-1">
                  Note: Visible soiling coverage is an optical estimate and does not directly measure electrical power loss.
                </p>
              </div>
            </div>

            {result.pipeline_stages && result.pipeline_stages.length > 0 && (
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {result.pipeline_stages.map((st) => (
                  <div
                    key={st.stage}
                    className="rounded-xl border border-white/10 bg-[#171B2D] p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">{st.stage}</span>
                      <Badge
                        tone={
                          st.status === "completed"
                            ? "emerald"
                            : st.status === "warning"
                            ? "amber"
                            : st.status === "blocked"
                            ? "red"
                            : "slate"
                        }
                      >
                        {st.status} · {st.duration_ms.toFixed(1)} ms
                      </Badge>
                    </div>
                    <p className="text-slate-400">{st.detail}</p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        )}
      </Card>
    </div>
  );
};
