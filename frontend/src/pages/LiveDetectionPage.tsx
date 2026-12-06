import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  CameraOff,
  Loader2,
  Maximize2,
  Minimize2,
  Play,
  RefreshCw,
  ScanLine,
} from "lucide-react";
import { InspectionResultPanel } from "@/components/InspectionResultPanel";
import { Switch } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import type { AppSettings, InspectionResult } from "@/types/inspection";

interface LiveDetectionPageProps {
  settings: AppSettings | null;
  onInspectionComplete: (result: InspectionResult) => void;
}

export const LiveDetectionPage: React.FC<LiveDetectionPageProps> = ({
  settings,
  onInspectionComplete,
}) => {
  const { toast } = useToast();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const previewWrapRef = useRef<HTMLDivElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const autoBusyRef = useRef(false);

  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStatus, setCameraStatus] = useState<
    "idle" | "requesting" | "live" | "captured" | "error"
  >("idle");
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [continuousMode, setContinuousMode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [latestResult, setLatestResult] = useState<InspectionResult | null>(null);

  const stopTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setContinuousMode(false);
  }, []);

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const cams = list.filter((d) => d.kind === "videoinput");
      setDevices(cams);
      if (cams.length > 0 && !selectedDeviceId) {
        setSelectedDeviceId(cams[0].deviceId);
      }
    } catch {
      // Ignore pre-permission enumeration errors
    }
  }, [selectedDeviceId]);

  const startCamera = useCallback(
    async (deviceIdOverride?: string) => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraStatus("error");
        setCameraError(
          "Camera API (navigator.mediaDevices.getUserMedia) is unavailable in this browser context. Use localhost or HTTPS."
        );
        return;
      }

      stopTracks();
      setCameraError(null);
      setCameraStatus("requesting");
      if (capturedUrl) {
        URL.revokeObjectURL(capturedUrl);
        setCapturedUrl(null);
        setCapturedBlob(null);
      }

      const targetId = deviceIdOverride ?? selectedDeviceId;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: targetId
            ? { deviceId: { exact: targetId }, width: { ideal: 1280 }, height: { ideal: 720 } }
            : { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setCameraActive(true);
        setCameraStatus("live");
        await refreshDevices();
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to access camera";
        let friendly = msg;
        if (msg.toLowerCase().includes("denied") || msg.toLowerCase().includes("permission")) {
          friendly =
            "Camera permission was denied. Allow webcam access in your browser address bar and retry.";
        } else if (msg.toLowerCase().includes("notfound") || msg.toLowerCase().includes("device")) {
          friendly = "No webcam detected. Connect a camera or use Upload & Analyze.";
        }
        setCameraStatus("error");
        setCameraError(friendly);
        toast({ title: "Camera Unavailable", description: friendly, type: "error" });
      }
    },
    [capturedUrl, refreshDevices, selectedDeviceId, stopTracks, toast]
  );

  useEffect(() => {
    refreshDevices();
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      stopTracks();
    };
  }, [refreshDevices, stopTracks]);

  const grabVideoBlob = async (): Promise<Blob | null> => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return null;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/jpeg", 0.92));
  };

  const handleCaptureFrame = async () => {
    const blob = await grabVideoBlob();
    if (!blob) {
      toast({ title: "Capture Failed", description: "Video frame is not ready yet.", type: "warning" });
      return;
    }
    if (capturedUrl) URL.revokeObjectURL(capturedUrl);
    setCapturedBlob(blob);
    setCapturedUrl(URL.createObjectURL(blob));
    setCameraStatus("captured");
    setContinuousMode(false);
  };

  const handleRetake = async () => {
    if (capturedUrl) URL.revokeObjectURL(capturedUrl);
    setCapturedUrl(null);
    setCapturedBlob(null);
    if (cameraActive) {
      setCameraStatus("live");
    } else {
      await startCamera();
    }
  };

  const runAnalysis = useCallback(
    async (blob: Blob, manualConfirmed = false, silent = false) => {
      setAnalyzing(true);
      try {
        const res = await api.inspectImage({
          file: blob,
          filename: `webcam_${Date.now()}.jpg`,
          source: "live_camera",
          manualPanelConfirmed: manualConfirmed,
        });
        setLatestResult(res);
        onInspectionComplete(res);
        if (!silent) {
          toast({
            title: `Inspection: ${res.prediction_label}`,
            description: res.is_panel_detected
              ? `Confidence ${(res.confidence * 100).toFixed(1)}%`
              : "Panel validation requires manual confirmation or clearer framing.",
            type:
              res.prediction_label === "Clean"
                ? "success"
                : res.prediction_label === "Soiled"
                ? "warning"
                : "info",
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Backend analysis failed";
        if (!silent) {
          toast({ title: "Analysis Error", description: msg, type: "error" });
        }
      } finally {
        setAnalyzing(false);
      }
    },
    [onInspectionComplete, toast]
  );

  useEffect(() => {
    if (!continuousMode || !cameraActive || cameraStatus !== "live") return;
    const intervalMs = Math.max(1500, (settings?.auto_detect_interval_sec ?? 3.0) * 1000);
    const timer = window.setInterval(async () => {
      if (autoBusyRef.current) return;
      autoBusyRef.current = true;
      try {
        const blob = await grabVideoBlob();
        if (blob) {
          await runAnalysis(blob, false, true);
        }
      } finally {
        autoBusyRef.current = false;
      }
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [cameraActive, cameraStatus, continuousMode, runAnalysis, settings?.auto_detect_interval_sec]);

  const toggleFullscreen = async () => {
    const el = previewWrapRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      await el.requestFullscreen?.();
    } else {
      await document.exitFullscreen?.();
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header strictly matching Screenshot 2 */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#9F8FEF]/40 bg-[#6741D9]/15 text-[#9F8FEF]">
            <Camera className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-solar-text">
              Live Detection - Camera
            </h1>
            <p className="text-sm text-[#7AA5E8] mt-0.5">
              Capture a solar panel image in real-time and detect soiling.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#222840] px-3 py-2">
            <Switch
              id="continuous-mode"
              checked={continuousMode}
              disabled={!cameraActive || cameraStatus !== "live"}
              onCheckedChange={setContinuousMode}
            />
            <label htmlFor="continuous-mode" className="text-xs font-medium text-slate-200 cursor-pointer">
              Auto-Scan ({settings?.auto_detect_interval_sec ?? 3}s)
            </label>
          </div>

          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={toggleFullscreen}
            title="Toggle fullscreen preview"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>

      {/* Main Layout: Camera Viewport + Optional Side Result */}
      <div className={latestResult ? "grid gap-6 xl:grid-cols-12 items-start" : "max-w-4xl space-y-4"}>
        <div className={latestResult ? "xl:col-span-7 space-y-4" : "space-y-4"}>
          {/* Camera Frame matching Screenshot 2 */}
          <div
            ref={previewWrapRef}
            className="relative aspect-video w-full overflow-hidden rounded-2xl border border-white/15 bg-[#101423] shadow-panel"
          >
            <video
              ref={videoRef}
              playsInline
              muted
              className={`h-full w-full object-cover ${
                cameraActive && cameraStatus !== "captured" ? "block" : "hidden"
              }`}
            />

            {cameraStatus === "captured" && capturedUrl && (
              <img
                src={capturedUrl}
                alt="Captured solar panel frame"
                className="h-full w-full object-contain bg-[#0E1220]"
              />
            )}

            {!cameraActive && cameraStatus !== "captured" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center space-y-3">
                {cameraStatus === "error" ? (
                  <>
                    <AlertCircle className="h-10 w-10 text-red-400" />
                    <p className="text-sm font-medium text-red-300 max-w-md">{cameraError}</p>
                  </>
                ) : (
                  <>
                    <div className="rounded-2xl bg-[#6741D9]/15 p-4 border border-[#9F8FEF]/30">
                      <Camera className="h-8 w-8 text-[#9F8FEF]" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-white">Camera Standby</p>
                      <p className="text-xs text-slate-400 max-w-sm">
                        Click Start Camera below to preview your live feed with real-time framing guides.
                      </p>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* White L-Shaped Corner Brackets + Top-Right LIVE Badge (matching Screenshot 2) */}
            {cameraActive && cameraStatus === "live" && (
              <div className="pointer-events-none absolute inset-0">
                <div className="absolute top-3.5 right-3.5 inline-flex items-center gap-2 rounded-lg bg-slate-800/75 backdrop-blur-md px-3 py-1 text-xs font-bold tracking-wide text-white border border-white/15">
                  <span className="h-2.5 w-2.5 rounded-full bg-red-500 animate-pulse" />
                  LIVE
                </div>

                {/* Crisp White Corner Reticles */}
                <span className="absolute top-4 left-4 h-7 w-7 border-t-[3px] border-l-[3px] border-white/90" />
                <span className="absolute top-4 right-4 h-7 w-7 border-t-[3px] border-r-[3px] border-white/90" />
                <span className="absolute bottom-4 left-4 h-7 w-7 border-b-[3px] border-l-[3px] border-white/90" />
                <span className="absolute bottom-4 right-4 h-7 w-7 border-b-[3px] border-r-[3px] border-white/90" />

                <div className="absolute inset-x-8 h-0.5 bg-gradient-to-r from-transparent via-[#9F8FEF]/75 to-transparent animate-scanline" />
              </div>
            )}

            {analyzing && (
              <div className="absolute inset-0 bg-[#141724]/65 backdrop-blur-[2px] flex items-center justify-center">
                <div className="flex items-center gap-2.5 rounded-xl border border-[#9F8FEF]/45 bg-[#1B2036]/95 px-4 py-2.5 text-xs font-semibold text-white shadow-lg">
                  <Loader2 className="h-4 w-4 animate-spin text-[#9F8FEF]" />
                  Analyzing Solar Panel...
                </div>
              </div>
            )}
          </div>

          {/* Control Bar strictly matching Screenshot 2 */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Left: Camera Selector Pill */}
            <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#222840] px-3.5 py-2 text-xs text-slate-200">
              <Camera className="h-4 w-4 text-slate-300 shrink-0" />
              <span className="text-slate-400 font-medium">Camera:</span>
              <select
                value={selectedDeviceId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedDeviceId(id);
                  if (cameraActive) startCamera(id);
                }}
                aria-label="Select camera device"
                className="bg-transparent text-xs font-medium text-white focus:outline-none max-w-[230px]"
              >
                {devices.length === 0 ? (
                  <option value="" className="bg-[#181D31]">
                    Default Webcam
                  </option>
                ) : (
                  devices.map((d, idx) => (
                    <option key={d.deviceId || idx} value={d.deviceId} className="bg-[#181D31]">
                      {d.label || `Camera ${idx + 1}`}
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* Right: Primary Purple Action Buttons */}
            <div className="flex flex-wrap items-center gap-2.5">
              {!cameraActive ? (
                <Button type="button" size="lg" onClick={() => startCamera()}>
                  <Play className="h-4 w-4" />
                  Start Camera
                </Button>
              ) : (
                <>
                  {cameraStatus === "live" && (
                    <Button type="button" size="lg" onClick={handleCaptureFrame}>
                      <Camera className="h-4 w-4" />
                      Capture Frame
                    </Button>
                  )}

                  {cameraStatus === "captured" && capturedBlob && (
                    <>
                      <Button
                        type="button"
                        size="lg"
                        disabled={analyzing}
                        onClick={() => runAnalysis(capturedBlob, false)}
                      >
                        {analyzing ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <ScanLine className="h-4 w-4" />
                        )}
                        Analyze for Soiling
                      </Button>
                      <Button type="button" size="lg" variant="outline" onClick={handleRetake}>
                        <RefreshCw className="h-4 w-4" />
                        Retake
                      </Button>
                    </>
                  )}

                  <Button
                    type="button"
                    size="lg"
                    variant="danger"
                    onClick={() => {
                      stopTracks();
                      setCameraStatus("idle");
                    }}
                  >
                    <CameraOff className="h-4 w-4" />
                    Stop
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Side Result Card when inspected */}
        {latestResult && (
          <div className="xl:col-span-5">
            <InspectionResultPanel
              result={latestResult}
              compact
              confirming={analyzing}
              onConfirmPanel={() => {
                if (capturedBlob) {
                  runAnalysis(capturedBlob, true);
                } else {
                  grabVideoBlob().then((b) => b && runAnalysis(b, true));
                }
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
};
