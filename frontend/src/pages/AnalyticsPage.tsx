import React from "react";
import { BarChart3, Cpu, PieChart as PieIcon, TrendingUp } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/Badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import type { AnalyticsSummary, SystemHealth } from "@/types/inspection";

interface AnalyticsPageProps {
  analytics: AnalyticsSummary | null;
  health: SystemHealth | null;
}

export const AnalyticsPage: React.FC<AnalyticsPageProps> = ({ analytics, health }) => {
  const hasData = (analytics?.stats.total_inspections ?? 0) > 0;
  const metrics = health?.model_metrics;

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3.5">
        <div className="mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#9F8FEF]/40 bg-[#6741D9]/15 text-[#9F8FEF]">
          <BarChart3 className="h-5 w-5" />
        </div>
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-solar-text">
            Analytics & Model Metrics
          </h1>
          <p className="text-sm text-[#7AA5E8] mt-0.5">
            Inspection trends computed from SQLite records alongside MobileNetV3 hold-out evaluation metrics.
          </p>
        </div>
      </div>

      {!hasData ? (
        <Card>
          <CardContent className="p-10 text-center space-y-2">
            <BarChart3 className="h-9 w-9 text-solar-muted mx-auto opacity-50" />
            <h3 className="font-display text-base font-semibold text-solar-text">
              No Inspection Analytics Yet
            </h3>
            <p className="text-xs text-solar-muted max-w-md mx-auto">
              All analytics charts reflect genuine stored inspections. Analyze a panel via Live Detection or Upload & Analyze to populate these charts.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Daily Clean vs Soiled */}
          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-emerald-400" />
                Daily Inspections (Clean vs Soiled)
              </CardTitle>
              <CardDescription>Inspection outcome volume grouped by date</CardDescription>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics?.trends ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis dataKey="date" stroke="#94A3B8" fontSize={11} />
                  <YAxis stroke="#94A3B8" fontSize={11} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0F172A",
                      border: "1px solid rgba(148,163,184,0.2)",
                      borderRadius: "12px",
                      color: "#F8FAFC",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Bar dataKey="clean" name="Clean" fill="#10B981" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="soiled" name="Soiled" fill="#F59E0B" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Soiling Coverage Histogram */}
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-amber-400" />
                Soiling Coverage Distribution
              </CardTitle>
              <CardDescription>Optical coverage percentage buckets</CardDescription>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics?.coverage_buckets ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis dataKey="range" stroke="#94A3B8" fontSize={11} />
                  <YAxis stroke="#94A3B8" fontSize={11} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0F172A",
                      border: "1px solid rgba(148,163,184,0.2)",
                      borderRadius: "12px",
                      color: "#F8FAFC",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="count" name="Panels" fill="#38BDF8" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Outcome Share */}
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <PieIcon className="h-4 w-4 text-sky-400" />
                Classification Share
              </CardTitle>
            </CardHeader>
            <CardContent className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={(analytics?.distribution ?? []).filter((d) => d.value > 0)}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={48}
                    outerRadius={80}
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
                      backgroundColor: "#0F172A",
                      border: "1px solid rgba(148,163,184,0.2)",
                      borderRadius: "12px",
                      color: "#F8FAFC",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                </PieChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Capture Source Breakdown */}
          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle>Inspection Input Channels</CardTitle>
              <CardDescription>Breakdown across upload, live webcam, and reference tests</CardDescription>
            </CardHeader>
            <CardContent className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart layout="vertical" data={analytics?.source_breakdown ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis type="number" stroke="#94A3B8" fontSize={11} allowDecimals={false} />
                  <YAxis type="category" dataKey="source" stroke="#94A3B8" fontSize={11} width={120} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0F172A",
                      border: "1px solid rgba(148,163,184,0.2)",
                      borderRadius: "12px",
                      color: "#F8FAFC",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="count" name="Inspections" fill="#10B981" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Model Benchmark Evaluation Section */}
      {metrics && (
        <Card>
          <CardHeader className="flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Cpu className="h-4 w-4 text-emerald-400" />
                Trained Model Evaluation ({metrics.architecture})
              </CardTitle>
              <CardDescription>{metrics.dataset_note}</CardDescription>
            </div>
            <Badge tone={metrics.is_synthetic_benchmark ? "sky" : "emerald"}>
              {metrics.model_version}
            </Badge>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-12">
            <div className="md:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-3">
              {[
                ["Test Accuracy", `${(metrics.test_metrics.accuracy * 100).toFixed(2)}%`],
                ["Precision", `${(metrics.test_metrics.precision * 100).toFixed(2)}%`],
                ["Recall", `${(metrics.test_metrics.recall * 100).toFixed(2)}%`],
                ["F1 Score", `${(metrics.test_metrics.f1_score * 100).toFixed(2)}%`],
                ["ROC-AUC", metrics.test_metrics.roc_auc.toFixed(4)],
                ["Test Split Size", `${metrics.test_metrics.num_samples} images`],
              ].map(([label, val]) => (
                <div
                  key={label}
                  className="rounded-xl border border-[var(--border-subtle)] bg-slate-500/5 p-3"
                >
                  <p className="text-[11px] text-solar-muted">{label}</p>
                  <p className="mt-1 font-display text-lg font-bold text-solar-text">{val}</p>
                </div>
              ))}
            </div>

            <div className="md:col-span-5 rounded-xl border border-[var(--border-subtle)] bg-slate-500/5 p-4 space-y-2">
              <p className="text-xs font-semibold text-solar-text">Hold-out Test Confusion Matrix</p>
              <div className="grid grid-cols-3 gap-1.5 text-center text-xs">
                <div />
                <div className="text-solar-muted font-medium">Pred Clean</div>
                <div className="text-solar-muted font-medium">Pred Soiled</div>
                <div className="text-solar-muted font-medium text-right pr-2 self-center">
                  True Clean
                </div>
                <div className="rounded-lg bg-emerald-500/15 border border-emerald-500/30 py-2 font-mono font-bold text-emerald-400">
                  {metrics.test_metrics.confusion_matrix.matrix[0][0]}
                </div>
                <div className="rounded-lg bg-red-500/10 border border-red-500/20 py-2 font-mono text-red-300">
                  {metrics.test_metrics.confusion_matrix.matrix[0][1]}
                </div>
                <div className="text-solar-muted font-medium text-right pr-2 self-center">
                  True Soiled
                </div>
                <div className="rounded-lg bg-red-500/10 border border-red-500/20 py-2 font-mono text-red-300">
                  {metrics.test_metrics.confusion_matrix.matrix[1][0]}
                </div>
                <div className="rounded-lg bg-amber-500/15 border border-amber-500/30 py-2 font-mono font-bold text-amber-400">
                  {metrics.test_metrics.confusion_matrix.matrix[1][1]}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};
