import React from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Cpu,
  Database,
  Droplets,
  Eye,
  ShieldCheck,
  Sun,
  UploadCloud,
  Wrench,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge, Skeleton } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { formatConfidence, formatDateTime, formatSourceLabel, getStatusColor } from "@/lib/utils";
import type { AnalyticsSummary, InspectionResult, PageId, SystemHealth } from "@/types/inspection";

interface OverviewPageProps {
  analytics: AnalyticsSummary | null;
  recentInspections: InspectionResult[];
  health: SystemHealth | null;
  loading: boolean;
  onNavigate: (page: PageId) => void;
  onSelectInspection: (item: InspectionResult) => void;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  analytics,
  recentInspections,
  health,
  loading,
  onNavigate,
  onSelectInspection,
}) => {
  const stats = analytics?.stats;
  const hasData = (stats?.total_inspections ?? 0) > 0;
  const soiledRecs = recentInspections.filter(
    (r) => r.prediction_label === "Soiled" || r.prediction_label === "Uncertain"
  );

  return (
    <div className="space-y-6">
      {/* Hero Banner strictly matching Screenshot 3 twilight solar aesthetic */}
      <section className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#1B2036] shadow-panel min-h-[340px] flex items-center">
        <img
          src={`${import.meta.env.BASE_URL}hero-solar.svg`}
          alt="Photovoltaic solar array at sunset"
          className="absolute inset-0 h-full w-full object-cover pointer-events-none select-none"
        />

        <div className="relative z-10 p-7 sm:p-10 lg:p-12 max-w-2xl space-y-5">
          <div className="space-y-3">
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-white leading-[1.12]">
              Intelligent Solar Panel Inspection
            </h1>
            <p className="text-sm sm:text-base text-slate-200/95 leading-relaxed max-w-xl">
              Detect visible soiling, monitor panel cleanliness and make smarter maintenance decisions with AI-powered computer vision.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3.5 pt-1">
            <Button size="lg" onClick={() => onNavigate("live")}>
              <Camera className="h-4 w-4" />
              Start Live Detection
            </Button>
            <Button size="lg" variant="secondary" onClick={() => onNavigate("upload")}>
              <UploadCloud className="h-4 w-4" />
              Upload an Image
            </Button>
          </div>
        </div>
      </section>

      {/* Four Real Metric Cards */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <Card key={i}>
              <CardContent className="p-5 space-y-3">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-8 w-20" />
                <Skeleton className="h-3 w-36" />
              </CardContent>
            </Card>
          ))
        ) : (
          <>
            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-solar-muted">Total Inspections</span>
                  <div className="rounded-lg bg-[#6741D9]/20 p-2 text-[#9F8FEF]">
                    <Eye className="h-4 w-4" />
                  </div>
                </div>
                <p className="mt-3 font-display text-3xl font-bold text-solar-text">
                  {stats?.total_inspections ?? 0}
                </p>
                <p className="mt-1 text-xs text-solar-muted">
                  Stored in local SQLite inspection log
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-solar-muted">Clean Panels</span>
                  <div className="rounded-lg bg-emerald-500/15 p-2 text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" />
                  </div>
                </div>
                <p className="mt-3 font-display text-3xl font-bold text-emerald-400">
                  {stats?.clean_panels ?? 0}
                </p>
                <p className="mt-1 text-xs text-solar-muted">
                  {stats?.clean_rate_pct !== null && stats?.clean_rate_pct !== undefined
                    ? `${stats.clean_rate_pct}% clean classification rate`
                    : "No classified panels yet"}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-solar-muted">Soiled Panels</span>
                  <div className="rounded-lg bg-red-500/15 p-2 text-red-400">
                    <AlertTriangle className="h-4 w-4" />
                  </div>
                </div>
                <p className="mt-3 font-display text-3xl font-bold text-red-400">
                  {stats?.soiled_panels ?? 0}
                </p>
                <p className="mt-1 text-xs text-solar-muted">
                  {stats?.uncertain_or_rejected
                    ? `${stats.uncertain_or_rejected} uncertain or unverified`
                    : "Flagged for cleaning review"}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-solar-muted">
                    Average Soiling Coverage
                  </span>
                  <div className="rounded-lg bg-[#7AA5E8]/15 p-2 text-[#7AA5E8]">
                    <Droplets className="h-4 w-4" />
                  </div>
                </div>
                <p className="mt-3 font-display text-3xl font-bold text-solar-text">
                  {stats?.avg_soiling_coverage !== null &&
                  stats?.avg_soiling_coverage !== undefined
                    ? `${stats.avg_soiling_coverage}%`
                    : "—"}
                </p>
                <p className="mt-1 text-xs text-solar-muted">
                  {stats?.avg_confidence !== null && stats?.avg_confidence !== undefined
                    ? `Mean model confidence: ${stats.avg_confidence}%`
                    : "Optical coverage across verified panels"}
                </p>
              </CardContent>
            </Card>
          </>
        )}
      </section>

      {/* Charts Row */}
      <section className="grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Clean vs Soiled Distribution</CardTitle>
            <CardDescription>Computed directly from stored inspection records</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {!hasData ? (
              <div className="flex h-full flex-col items-center justify-center text-center px-4 space-y-2">
                <Sun className="h-8 w-8 text-[#9F8FEF] opacity-60" />
                <p className="text-sm font-medium text-solar-text">No inspection data yet</p>
                <p className="text-xs text-solar-muted">
                  Run a live camera capture or upload a solar panel image to populate distribution metrics.
                </p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={analytics?.distribution.filter((d) => d.value > 0) ?? []}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={56}
                    outerRadius={84}
                    paddingAngle={4}
                  >
                    {(analytics?.distribution ?? [])
                      .filter((d) => d.value > 0)
                      .map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} stroke="none" />
                      ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#141724",
                      border: "1px solid rgba(159,143,239,0.25)",
                      borderRadius: "12px",
                      color: "#F8FAFC",
                      fontSize: "12px",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Soiling Coverage Trend</CardTitle>
            <CardDescription>Daily average optical contamination across inspected modules</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {!analytics || analytics.trends.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center px-4 space-y-2">
                <Activity className="h-8 w-8 text-[#7AA5E8] opacity-60" />
                <p className="text-sm font-medium text-solar-text">Awaiting historical trend points</p>
                <p className="text-xs text-solar-muted">
                  Each saved inspection adds a timestamped data point for daily coverage tracking.
                </p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={analytics.trends}>
                  <defs>
                    <linearGradient id="covFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#9F8FEF" stopOpacity={0.42} />
                      <stop offset="95%" stopColor="#6741D9" stopOpacity={0.04} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                  <XAxis dataKey="date" stroke="#94A3B8" fontSize={11} />
                  <YAxis stroke="#94A3B8" fontSize={11} unit="%" domain={[0, 100]} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#141724",
                      border: "1px solid rgba(159,143,239,0.25)",
                      borderRadius: "12px",
                      color: "#F8FAFC",
                      fontSize: "12px",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="avg_coverage"
                    name="Avg Coverage %"
                    stroke="#9F8FEF"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#covFill)"
                    connectNulls
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </section>

      {/* Bottom Operational Grid */}
      <section className="grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Recent Inspections</CardTitle>
              <CardDescription>Latest verified panel checks</CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={() => onNavigate("history")}>
              View All
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </CardHeader>
          <CardContent>
            {recentInspections.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/15 p-6 text-center space-y-2">
                <p className="text-sm font-medium text-solar-text">No inspections recorded</p>
                <p className="text-xs text-solar-muted">
                  Use Live Detection or Upload & Analyze to inspect your first photovoltaic module.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {recentInspections.slice(0, 5).map((item) => {
                  const colors = getStatusColor(item.prediction_label);
                  return (
                    <button
                      key={item.id ?? item.created_at}
                      type="button"
                      onClick={() => onSelectInspection(item)}
                      className="w-full flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#171B2D] p-2.5 text-left hover:bg-[#232944] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={item.overlay_image_url || item.original_image_url}
                          alt={item.filename}
                          className="h-11 w-14 rounded-lg object-cover bg-slate-950 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white truncate">
                            {item.filename}
                          </p>
                          <p className="text-[11px] text-[#7AA5E8] truncate">
                            {formatSourceLabel(item.source)} · {formatDateTime(item.created_at)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {item.soiling_coverage_pct !== null &&
                          item.soiling_coverage_pct !== undefined && (
                            <span className="text-xs font-mono text-slate-300 hidden sm:inline">
                              {item.soiling_coverage_pct.toFixed(1)}%
                            </span>
                          )}
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${colors.badge}`}
                        >
                          {item.prediction_label}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="lg:col-span-6 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Wrench className="h-4 w-4 text-[#9F8FEF]" />
                Maintenance Recommendations
              </CardTitle>
              <CardDescription>Action items surfaced from recent inspections</CardDescription>
            </CardHeader>
            <CardContent>
              {soiledRecs.length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-[#171B2D] p-4 text-xs text-solar-muted flex items-start gap-2.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    {hasData
                      ? "All recently inspected panels are clean. Continue routine scheduled inspections."
                      : "Maintenance recommendations will appear automatically as panels are inspected."}
                  </span>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {soiledRecs.slice(0, 3).map((rec) => (
                    <button
                      key={rec.id ?? rec.created_at}
                      type="button"
                      onClick={() => onSelectInspection(rec)}
                      className="w-full rounded-xl border border-[#6741D9]/35 bg-[#6741D9]/10 p-3 text-left hover:bg-[#6741D9]/20 transition-colors space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white truncate">
                          {rec.recommendation.title}
                        </span>
                        <Badge tone={rec.recommendation.priority === "Urgent" ? "red" : "amber"}>
                          {rec.recommendation.priority}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-[#B4BDD6] line-clamp-2">
                        {rec.filename} — {rec.recommendation.action_window}
                        {rec.is_panel_detected && ` (Confidence ${formatConfidence(rec.confidence)})`}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Cpu className="h-4 w-4 text-[#7AA5E8]" />
                AI Model & System Health
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-white/10 bg-[#171B2D] p-3 space-y-1.5">
                <p className="text-solar-muted">Model Architecture</p>
                <p className="font-semibold text-white">
                  {health?.model_architecture ?? "MobileNetV3-Small"}
                </p>
                <Badge tone={health?.model_loaded ? "emerald" : "red"}>
                  {health?.model_loaded ? "Weights Loaded" : "Unavailable"}
                </Badge>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#171B2D] p-3 space-y-1.5">
                <p className="text-solar-muted">Inference & Storage</p>
                <p className="font-semibold text-white">
                  {(health?.device_in_use ?? "cpu").toUpperCase()} · {health?.python_version ?? "3.13"}
                </p>
                <Badge tone={health?.database_connected ? "sky" : "red"}>
                  <Database className="h-3 w-3" />
                  {health?.database_connected
                    ? health?.device_in_use === "wasm"
                      ? "Browser Storage Active"
                      : "SQLite Active"
                    : "DB Disconnected"}
                </Badge>
              </div>
              <div className="col-span-2 flex flex-wrap gap-2 pt-1">
                <Button size="sm" variant="outline" onClick={() => onNavigate("analytics")}>
                  View Analytics
                </Button>
                <Button size="sm" variant="outline" onClick={() => onNavigate("how-it-works")}>
                  Inspect Pipeline Architecture
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>
    </div>
  );
};
