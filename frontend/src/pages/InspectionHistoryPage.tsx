import React, { useMemo, useState } from "react";
import { Download, Eye, History, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { formatConfidence, formatDateTime, formatSourceLabel, getStatusColor } from "@/lib/utils";
import type { InspectionResult } from "@/types/inspection";

interface InspectionHistoryPageProps {
  inspections: InspectionResult[];
  onSelectInspection: (item: InspectionResult) => void;
  onRefreshData: () => void;
}

export const InspectionHistoryPage: React.FC<InspectionHistoryPageProps> = ({
  inspections,
  onSelectInspection,
  onRefreshData,
}) => {
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [labelFilter, setLabelFilter] = useState("All");
  const [sourceFilter, setSourceFilter] = useState("All");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [clearingAll, setClearingAll] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inspections.filter((item) => {
      if (labelFilter !== "All" && item.prediction_label !== labelFilter) return false;
      if (sourceFilter !== "All" && item.source !== sourceFilter) return false;
      if (q) {
        const hay = `${item.filename} ${item.recommendation.title} ${item.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [inspections, labelFilter, search, sourceFilter]);

  const handleDelete = async (id: number) => {
    setBusyId(id);
    try {
      await api.deleteInspection(id);
      onRefreshData();
      toast({ title: "Record Deleted", description: `Removed inspection #${id}.`, type: "info" });
    } catch (err) {
      toast({
        title: "Delete Failed",
        description: err instanceof Error ? err.message : "Could not delete record",
        type: "error",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleClearAll = async () => {
    if (!window.confirm("Clear all stored inspection history records and uploaded images?")) {
      return;
    }
    setClearingAll(true);
    try {
      await api.clearInspections();
      onRefreshData();
      toast({ title: "History Cleared", description: "All stored inspection records removed.", type: "info" });
    } catch (err) {
      toast({
        title: "Clear Failed",
        description: err instanceof Error ? err.message : "Failed to clear history",
        type: "error",
      });
    } finally {
      setClearingAll(false);
    }
  };

  const handleExportCsv = () => {
    const header = [
      "id",
      "created_at",
      "source",
      "filename",
      "prediction_label",
      "confidence",
      "soiling_coverage_pct",
      "recommendation_priority",
      "recommendation_title",
      "model_version",
      "notes",
    ];
    const lines = [
      header.join(","),
      ...filtered.map((r) =>
        [
          r.id ?? "",
          r.created_at,
          r.source,
          `"${r.filename.replace(/"/g, '""')}"`,
          r.prediction_label,
          r.confidence.toFixed(4),
          r.soiling_coverage_pct ?? "",
          r.recommendation.priority,
          `"${r.recommendation.title.replace(/"/g, '""')}"`,
          r.model_version,
          `"${(r.notes || "").replace(/"/g, '""')}"`,
        ].join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `solarlens_history_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3.5">
          <div className="mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#9F8FEF]/40 bg-[#6741D9]/15 text-[#9F8FEF]">
            <History className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-solar-text">
              Inspection History
            </h1>
            <p className="text-sm text-[#7AA5E8] mt-0.5">
              Persistent SQLite audit trail of all solar panel inspections and maintenance advisories.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={filtered.length === 0}
            onClick={handleExportCsv}
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
          <Button
            variant="danger"
            size="sm"
            disabled={inspections.length === 0 || clearingAll}
            onClick={handleClearAll}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear History
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4 grid gap-3 sm:grid-cols-4">
          <div className="relative sm:col-span-2">
            <Search className="h-4 w-4 text-solar-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search filename, recommendation, or notes..."
              className="w-full h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] pl-9 pr-3 text-xs text-solar-text placeholder:text-solar-muted focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
            />
          </div>

          <select
            value={labelFilter}
            onChange={(e) => setLabelFilter(e.target.value)}
            aria-label="Filter by classification label"
            className="h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 text-xs text-solar-text"
          >
            <option value="All">All Outcomes</option>
            <option value="Clean">Clean</option>
            <option value="Soiled">Soiled</option>
            <option value="Uncertain">Uncertain</option>
            <option value="Panel Not Detected">Panel Not Detected</option>
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            aria-label="Filter by input source"
            className="h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 text-xs text-solar-text"
          >
            <option value="All">All Sources</option>
            <option value="live_camera">Live Camera</option>
            <option value="upload">Uploaded Image</option>
            <option value="sample">Reference Sample</option>
          </select>
        </CardContent>
      </Card>

      {/* Records List */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">
            Showing {filtered.length} of {inspections.length} records
          </CardTitle>
        </CardHeader>
        <CardContent>
          {filtered.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <History className="h-8 w-8 text-solar-muted mx-auto opacity-50" />
              <p className="text-sm font-medium text-solar-text">No matching inspection records</p>
              <p className="text-xs text-solar-muted">
                {inspections.length === 0
                  ? "Run an inspection from Live Detection or Upload & Analyze to create history records."
                  : "Adjust your search or filters to view matching records."}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-solar-muted">
                    <th className="py-2.5 pr-3 font-medium">Preview</th>
                    <th className="py-2.5 px-3 font-medium">File / Timestamp</th>
                    <th className="py-2.5 px-3 font-medium">Source</th>
                    <th className="py-2.5 px-3 font-medium">Outcome</th>
                    <th className="py-2.5 px-3 font-medium">Confidence</th>
                    <th className="py-2.5 px-3 font-medium">Est. Coverage</th>
                    <th className="py-2.5 pl-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {filtered.map((item) => {
                    const colors = getStatusColor(item.prediction_label);
                    return (
                      <tr key={item.id ?? item.created_at} className="hover:bg-slate-500/5">
                        <td className="py-2.5 pr-3">
                          <img
                            src={item.overlay_image_url || item.original_image_url}
                            alt={item.filename}
                            className="h-11 w-14 rounded-lg object-cover bg-slate-900"
                          />
                        </td>
                        <td className="py-2.5 px-3 max-w-[220px]">
                          <p className="font-semibold text-solar-text truncate">{item.filename}</p>
                          <p className="text-[11px] text-solar-muted">
                            {formatDateTime(item.created_at)}
                          </p>
                          {item.notes && (
                            <p className="text-[11px] text-sky-400 truncate mt-0.5">{item.notes}</p>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-solar-muted">
                          {formatSourceLabel(item.source)}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${colors.badge}`}
                          >
                            {item.prediction_label}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-solar-text">
                          {item.is_panel_detected ? formatConfidence(item.confidence) : "—"}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-amber-400">
                          {item.soiling_coverage_pct !== null &&
                          item.soiling_coverage_pct !== undefined
                            ? `${item.soiling_coverage_pct.toFixed(1)}%`
                            : "—"}
                        </td>
                        <td className="py-2.5 pl-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => onSelectInspection(item)}
                            >
                              <Eye className="h-3.5 w-3.5" />
                              View
                            </Button>
                            {item.id && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={busyId === item.id}
                                onClick={() => handleDelete(item.id!)}
                                className="text-red-400 hover:text-red-300"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
