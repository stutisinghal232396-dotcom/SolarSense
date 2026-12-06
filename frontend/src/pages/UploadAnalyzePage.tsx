import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  FileImage,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { InspectionResultPanel } from "@/components/InspectionResultPanel";
import { RoiSelector } from "@/components/RoiSelector";
import { Badge, Switch } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import type { InspectionResult, RoiBox, SampleImageItem } from "@/types/inspection";

interface UploadAnalyzePageProps {
  onInspectionComplete: (result: InspectionResult) => void;
}

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXTS = [".jpg", ".jpeg", ".png", ".webp"];
const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp"];

const PIPELINE_STEPS_LABELS = [
  "Validating file & decoding RGB",
  "Evaluating blur & illumination",
  "Running solar panel validator",
  "Running MobileNetV3 inference",
  "Estimating soiling overlay",
];

export const UploadAnalyzePage: React.FC<UploadAnalyzePageProps> = ({
  onInspectionComplete,
}) => {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [roi, setRoi] = useState<RoiBox | null>(null);
  const [manualConfirm, setManualConfirm] = useState(false);
  const [notes, setNotes] = useState("");

  const [analyzing, setAnalyzing] = useState(false);
  const [progressStep, setProgressStep] = useState(0);
  const [result, setResult] = useState<InspectionResult | null>(null);
  const [samples, setSamples] = useState<SampleImageItem[]>([]);

  useEffect(() => {
    api.getSamples().then(setSamples).catch(() => setSamples([]));
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const validateAndSetFile = useCallback(
    (file: File) => {
      const lower = file.name.toLowerCase();
      const hasValidExt = ALLOWED_EXTS.some((ext) => lower.endsWith(ext));
      const hasValidMime = !file.type || ALLOWED_MIME.includes(file.type.toLowerCase());

      if (!hasValidExt || !hasValidMime) {
        toast({
          title: "Unsupported File Format",
          description: "Please upload a JPG, JPEG, PNG, or WEBP solar panel image.",
          type: "error",
        });
        return;
      }

      if (file.size > MAX_BYTES) {
        toast({
          title: "File Too Large",
          description: `Selected image is ${(file.size / (1024 * 1024)).toFixed(2)} MB. Maximum upload size is 10 MB.`,
          type: "error",
        });
        return;
      }

      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
      setRoi(null);
      setResult(null);
    },
    [previewUrl, toast]
  );

  const clearFile = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl(null);
    setRoi(null);
    setResult(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const runProgressTicker = () => {
    setProgressStep(0);
    const id = window.setInterval(() => {
      setProgressStep((s) => (s < PIPELINE_STEPS_LABELS.length - 1 ? s + 1 : s));
    }, 260);
    return () => window.clearInterval(id);
  };

  const handleAnalyze = async (forceConfirm?: boolean) => {
    if (!selectedFile) return;
    setAnalyzing(true);
    const stopTicker = runProgressTicker();
    try {
      const res = await api.inspectImage({
        file: selectedFile,
        filename: selectedFile.name,
        source: "upload",
        roi,
        manualPanelConfirmed: forceConfirm ?? manualConfirm,
        notes,
      });
      setResult(res);
      onInspectionComplete(res);
      toast({
        title: `Analysis Complete: ${res.prediction_label}`,
        description: res.is_panel_detected
          ? `Confidence ${(res.confidence * 100).toFixed(1)}% · Saved to Inspection History`
          : "Panel validation needs confirmation or ROI selection.",
        type:
          res.prediction_label === "Clean"
            ? "success"
            : res.prediction_label === "Soiled"
            ? "warning"
            : "info",
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Image analysis failed";
      toast({ title: "Upload Analysis Error", description: msg, type: "error" });
    } finally {
      stopTicker();
      setAnalyzing(false);
    }
  };

  const handleTestSample = async (sample: SampleImageItem) => {
    setAnalyzing(true);
    const stopTicker = runProgressTicker();
    try {
      const res = await api.inspectSample(sample.id, false);
      setResult(res);
      onInspectionComplete(res);
      toast({
        title: `Sample Analyzed: ${res.prediction_label}`,
        description: sample.title,
        type: res.prediction_label === "Clean" ? "success" : "warning",
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Sample inspection failed";
      toast({ title: "Error", description: msg, type: "error" });
    } finally {
      stopTicker();
      setAnalyzing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3.5">
        <div className="mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#9F8FEF]/40 bg-[#6741D9]/15 text-[#9F8FEF]">
          <UploadCloud className="h-5 w-5" />
        </div>
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-solar-text">
            Upload & Analyze
          </h1>
          <p className="text-sm text-[#7AA5E8] mt-0.5">
            Upload a solar panel photograph (JPG, JPEG, PNG, WEBP up to 10 MB) for AI soiling inspection.
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileImage className="h-4 w-4 text-[#9F8FEF]" />
              Image Input & Panel Region
            </CardTitle>
            <CardDescription>
              Original image resolution and dust texture are preserved during preprocessing
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <input
              ref={fileInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) validateAndSetFile(f);
              }}
            />

            {!selectedFile || !previewUrl ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) validateAndSetFile(f);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`cursor-pointer rounded-2xl border-2 border-dashed p-10 text-center transition-all ${
                  dragActive
                    ? "border-[#9F8FEF] bg-[#6741D9]/15"
                    : "border-white/20 hover:border-[#9F8FEF]/60 hover:bg-white/5"
                }`}
              >
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#6741D9]/20 text-[#9F8FEF] border border-[#9F8FEF]/35">
                  <UploadCloud className="h-6 w-6" />
                </div>
                <p className="font-display text-base font-semibold text-solar-text">
                  Drag and drop a solar panel image here
                </p>
                <p className="mt-1 text-xs text-solar-muted">
                  Supports JPG, JPEG, PNG, WEBP · Maximum size 10 MB
                </p>
                <Button type="button" size="sm" className="mt-4">
                  Browse Files
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#171B2D] px-3 py-2 text-xs">
                  <div className="truncate">
                    <span className="font-semibold text-white">{selectedFile.name}</span>
                    <span className="ml-2 text-slate-400">
                      ({(selectedFile.size / (1024 * 1024)).toFixed(2)} MB)
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Replace
                    </Button>
                    <Button type="button" variant="danger" size="sm" onClick={clearFile}>
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </Button>
                  </div>
                </div>

                <RoiSelector imageUrl={previewUrl} roi={roi} onChange={setRoi} />

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#171B2D] px-3 py-2.5">
                    <div className="text-xs">
                      <p className="font-medium text-white flex items-center gap-1.5">
                        <ShieldCheck className="h-3.5 w-3.5 text-[#9F8FEF]" />
                        Confirm Solar Panel
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Bypass validator rejection for unusual angles
                      </p>
                    </div>
                    <Switch checked={manualConfirm} onCheckedChange={setManualConfirm} />
                  </div>

                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional inspection note (e.g. Roof Array B)"
                    className="h-full min-h-[44px] rounded-xl border border-white/10 bg-[#171B2D] px-3 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#6741D9]"
                  />
                </div>

                <Button
                  type="button"
                  size="lg"
                  className="w-full"
                  disabled={analyzing}
                  onClick={() => handleAnalyze()}
                >
                  {analyzing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {PIPELINE_STEPS_LABELS[progressStep]}...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Analyze Solar Panel
                    </>
                  )}
                </Button>
              </div>
            )}

            {analyzing && (
              <div className="rounded-xl border border-[#9F8FEF]/35 bg-[#6741D9]/15 p-3 space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-200 font-medium">
                  <span>Pipeline Processing</span>
                  <span>
                    Step {progressStep + 1} / {PIPELINE_STEPS_LABELS.length}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-[#9F8FEF] transition-all duration-300"
                    style={{
                      width: `${((progressStep + 1) / PIPELINE_STEPS_LABELS.length) * 100}%`,
                    }}
                  />
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Reference Sample Images</CardTitle>
            <CardDescription>
              Clearly labeled synthetic PV reference samples for instant verification
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {samples.length === 0 ? (
              <p className="text-xs text-solar-muted">
                No reference samples available.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                {samples.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#171B2D] p-2.5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={s.image_url}
                        alt={s.title}
                        className="h-14 w-16 rounded-lg object-cover bg-slate-950 shrink-0"
                      />
                      <div className="min-w-0 space-y-1">
                        <p className="text-xs font-semibold text-white truncate">{s.title}</p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone={s.expected_label === "Clean" ? "emerald" : "amber"}>
                            Sample: {s.expected_label}
                          </Badge>
                          <Badge tone="slate">Synthetic Ref</Badge>
                        </div>
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      disabled={analyzing}
                      onClick={() => handleTestSample(s)}
                      className="shrink-0"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Test
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {result && (
        <div className="pt-2">
          <InspectionResultPanel
            result={result}
            confirming={analyzing}
            onConfirmPanel={() => handleAnalyze(true)}
          />
        </div>
      )}
    </div>
  );
};
