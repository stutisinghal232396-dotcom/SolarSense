import React, { useEffect, useState } from "react";
import { BarChart2, Download, FileCheck2, Save, UploadCloud } from "lucide-react";
import { InspectionResultPanel } from "@/components/InspectionResultPanel";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import type { InspectionResult, PageId } from "@/types/inspection";

interface InspectionResultsPageProps {
  selectedInspection: InspectionResult | null;
  recentInspections: InspectionResult[];
  onSelectInspection: (item: InspectionResult) => void;
  onNavigate: (page: PageId) => void;
  onRefreshData: () => void;
}

export const InspectionResultsPage: React.FC<InspectionResultsPageProps> = ({
  selectedInspection,
  recentInspections,
  onSelectInspection,
  onNavigate,
  onRefreshData,
}) => {
  const { toast } = useToast();
  const active = selectedInspection ?? recentInspections[0] ?? null;
  const [notes, setNotes] = useState(active?.notes ?? "");
  const [savingNotes, setSavingNotes] = useState(false);

  useEffect(() => {
    setNotes(active?.notes ?? "");
  }, [active?.id, active?.notes]);

  const handleSaveNotes = async () => {
    if (!active?.id) return;
    setSavingNotes(true);
    try {
      const updated = await api.updateInspectionNotes(active.id, notes);
      onSelectInspection(updated);
      onRefreshData();
      toast({ title: "Notes Saved", description: `Updated record #${active.id}.`, type: "success" });
    } catch (err) {
      toast({
        title: "Failed to Save Notes",
        description: err instanceof Error ? err.message : "Unknown error",
        type: "error",
      });
    } finally {
      setSavingNotes(false);
    }
  };

  const handleExportJson = () => {
    if (!active) return;
    const blob = new Blob([JSON.stringify(active, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `solarlens_inspection_${active.id ?? "latest"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Page Header strictly matching Screenshot 1 */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#9F8FEF]/40 bg-[#6741D9]/15 text-[#9F8FEF]">
            <BarChart2 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-solar-text">
              Detection Result
            </h1>
            <p className="text-sm text-[#7AA5E8] mt-0.5">
              AI analysis of the captured solar panel.
            </p>
          </div>
        </div>

        {active && (
          <div className="flex flex-wrap items-center gap-2">
            {recentInspections.length > 1 && (
              <select
                value={active.id ?? ""}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  const found = recentInspections.find((r) => r.id === id);
                  if (found) onSelectInspection(found);
                }}
                aria-label="Select inspection record"
                className="h-9 rounded-xl border border-white/15 bg-[#222840] px-3 text-xs text-white"
              >
                {recentInspections.map((item) => (
                  <option key={item.id ?? item.created_at} value={item.id ?? ""}>
                    #{item.id} · {item.filename} ({item.prediction_label})
                  </option>
                ))}
              </select>
            )}
            <Button variant="outline" size="sm" onClick={handleExportJson}>
              <Download className="h-3.5 w-3.5" />
              Export JSON
            </Button>
          </div>
        )}
      </div>

      {!active ? (
        <Card>
          <CardContent className="p-12 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#6741D9]/20 text-[#9F8FEF] border border-[#9F8FEF]/35">
              <FileCheck2 className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-lg font-semibold text-solar-text">
                No Inspection Selected Yet
              </h3>
              <p className="text-xs text-solar-muted max-w-md mx-auto">
                Capture a live camera frame or upload a solar panel image to view classification results, soiling coverage, and cleaning recommendations.
              </p>
            </div>
            <div className="flex justify-center gap-3">
              <Button onClick={() => onNavigate("upload")}>
                <UploadCloud className="h-4 w-4" />
                Upload an Image
              </Button>
              <Button variant="secondary" onClick={() => onNavigate("live")}>
                Start Live Detection
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          <InspectionResultPanel result={active} />

          {active.id && (
            <Card>
              <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Add operator maintenance notes (e.g., Inverter String 2, scheduled rinse)..."
                  className="flex-1 h-10 rounded-xl border border-white/10 bg-[#171B2D] px-3 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#6741D9]"
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={savingNotes}
                  onClick={handleSaveNotes}
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingNotes ? "Saving..." : "Save Note"}
                </Button>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
};
