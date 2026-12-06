import React, { useEffect, useState } from "react";
import { Cpu, RotateCcw, Save, Sliders } from "lucide-react";
import { Badge, Switch } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import type { AppSettings, SystemHealth } from "@/types/inspection";

interface SettingsPageProps {
  settings: AppSettings | null;
  health: SystemHealth | null;
  darkMode: boolean;
  onToggleTheme: () => void;
  onSettingsUpdated: (updated: AppSettings) => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  health,
  darkMode,
  onToggleTheme,
  onSettingsUpdated,
}) => {
  const { toast } = useToast();
  const [form, setForm] = useState<AppSettings>({
    confidence_threshold: 0.7,
    panel_validation_threshold: 0.42,
    auto_detect_interval_sec: 3.0,
    prefer_gpu: false,
    save_live_inspections: true,
    enable_panel_validation: true,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (settings) setForm(settings);
  }, [settings]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await api.updateSettings(form);
      onSettingsUpdated(updated);
      toast({
        title: "Settings Saved",
        description: "Inference and validation thresholds updated in SQLite.",
        type: "success",
      });
    } catch (err) {
      toast({
        title: "Save Failed",
        description: err instanceof Error ? err.message : "Could not update settings",
        type: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setForm({
      confidence_threshold: 0.7,
      panel_validation_threshold: 0.42,
      auto_detect_interval_sec: 3.0,
      prefer_gpu: false,
      save_live_inspections: true,
      enable_panel_validation: true,
    });
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-start gap-3.5">
        <div className="mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#9F8FEF]/40 bg-[#6741D9]/15 text-[#9F8FEF]">
          <Sliders className="h-5 w-5" />
        </div>
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-solar-text">
            Settings
          </h1>
          <p className="text-sm text-[#7AA5E8] mt-0.5">
            Configure AI confidence thresholds, panel validation guardrails, hardware acceleration, and theme.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-emerald-400" />
            AI & Computer Vision Thresholds
          </CardTitle>
          <CardDescription>
            Settings persist across restarts in the local SQLite database
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Confidence threshold */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="conf-thresh" className="font-medium text-solar-text">
                Classification Confidence Threshold
              </label>
              <span className="font-mono font-semibold text-emerald-400">
                {(form.confidence_threshold * 100).toFixed(0)}%
              </span>
            </div>
            <input
              id="conf-thresh"
              type="range"
              min={0.5}
              max={0.95}
              step={0.05}
              value={form.confidence_threshold}
              onChange={(e) =>
                setForm((p) => ({ ...p, confidence_threshold: Number(e.target.value) }))
              }
              className="w-full accent-emerald-500"
            />
            <p className="text-[11px] text-solar-muted">
              Predictions below this probability are labeled &ldquo;Uncertain&rdquo; instead of Clean or Soiled.
            </p>
          </div>

          {/* Panel validation threshold */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="panel-thresh" className="font-medium text-solar-text">
                Solar Panel Validation Strictness
              </label>
              <span className="font-mono font-semibold text-sky-400">
                {(form.panel_validation_threshold * 100).toFixed(0)}%
              </span>
            </div>
            <input
              id="panel-thresh"
              type="range"
              min={0.2}
              max={0.75}
              step={0.02}
              value={form.panel_validation_threshold}
              onChange={(e) =>
                setForm((p) => ({ ...p, panel_validation_threshold: Number(e.target.value) }))
              }
              className="w-full accent-sky-500"
            />
            <p className="text-[11px] text-solar-muted">
              Controls how strongly CV grid/surface cues must match a photovoltaic module before auto-proceeding.
            </p>
          </div>

          {/* Auto-scan interval */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="auto-interval" className="font-medium text-solar-text">
                Live Continuous Scan Interval
              </label>
              <span className="font-mono font-semibold text-amber-400">
                {form.auto_detect_interval_sec.toFixed(1)}s
              </span>
            </div>
            <input
              id="auto-interval"
              type="range"
              min={1.5}
              max={15}
              step={0.5}
              value={form.auto_detect_interval_sec}
              onChange={(e) =>
                setForm((p) => ({ ...p, auto_detect_interval_sec: Number(e.target.value) }))
              }
              className="w-full accent-amber-500"
            />
          </div>

          {/* Switches */}
          <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-slate-500/5">
            <div className="flex items-center justify-between gap-4 p-3.5">
              <div>
                <p className="text-xs font-medium text-solar-text">Enable Panel Validation Guardrail</p>
                <p className="text-[11px] text-solar-muted">
                  Require recognizable PV cues or manual confirmation before classification
                </p>
              </div>
              <Switch
                checked={form.enable_panel_validation}
                onCheckedChange={(v) => setForm((p) => ({ ...p, enable_panel_validation: v }))}
              />
            </div>

            <div className="flex items-center justify-between gap-4 p-3.5">
              <div>
                <p className="text-xs font-medium text-solar-text">Save Live Camera Inspections</p>
                <p className="text-[11px] text-solar-muted">
                  Automatically store live webcam analyses in SQLite Inspection History
                </p>
              </div>
              <Switch
                checked={form.save_live_inspections}
                onCheckedChange={(v) => setForm((p) => ({ ...p, save_live_inspections: v }))}
              />
            </div>

            <div className="flex items-center justify-between gap-4 p-3.5">
              <div>
                <p className="text-xs font-medium text-solar-text flex items-center gap-2">
                  Prefer GPU Acceleration (CUDA)
                  <Badge tone={health?.cuda_available ? "emerald" : "slate"}>
                    {health?.cuda_available ? "CUDA Available" : "CPU Only"}
                  </Badge>
                </p>
                <p className="text-[11px] text-solar-muted">
                  Uses PyTorch CUDA if available; automatically falls back to CPU otherwise
                </p>
              </div>
              <Switch
                checked={form.prefer_gpu}
                disabled={!health?.cuda_available}
                onCheckedChange={(v) => setForm((p) => ({ ...p, prefer_gpu: v }))}
              />
            </div>

            <div className="flex items-center justify-between gap-4 p-3.5">
              <div>
                <p className="text-xs font-medium text-solar-text">Dark Mode Interface</p>
                <p className="text-[11px] text-solar-muted">
                  Toggle between SolarLens Dark Mission Control and Light Theme
                </p>
              </div>
              <Switch checked={darkMode} onCheckedChange={onToggleTheme} />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button type="button" disabled={saving} onClick={handleSave}>
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Save Settings"}
            </Button>
            <Button type="button" variant="outline" onClick={handleReset}>
              <RotateCcw className="h-4 w-4" />
              Reset Defaults
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Runtime Info */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Cpu className="h-4 w-4 text-sky-400" />
            Runtime Environment Diagnostics
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3 text-xs">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-slate-500/5 p-3">
            <p className="text-solar-muted">Model Version</p>
            <p className="mt-1 font-mono font-semibold text-solar-text">
              {health?.model_version ?? "Unknown"}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-slate-500/5 p-3">
            <p className="text-solar-muted">Python Runtime</p>
            <p className="mt-1 font-mono font-semibold text-solar-text">
              {health?.python_version ?? "Unknown"}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-slate-500/5 p-3">
            <p className="text-solar-muted">Stored Records</p>
            <p className="mt-1 font-mono font-semibold text-solar-text">
              {health?.total_records ?? 0} rows
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
