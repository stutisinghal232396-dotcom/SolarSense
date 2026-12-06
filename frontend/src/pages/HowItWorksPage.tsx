import React from "react";
import {
  AlertTriangle,
  ArrowRight,
  BrainCircuit,
  Camera,
  CheckCircle2,
  Droplets,
  Filter,
  ShieldCheck,
  Sliders,
  Wrench,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";

const PIPELINE_STAGES = [
  {
    step: "01",
    title: "Image Input",
    icon: Camera,
    tone: "sky" as const,
    summary:
      "Captures frames via browser MediaDevices WebRTC webcam stream or accepts JPG, JPEG, PNG, and WEBP uploads up to 10 MB.",
  },
  {
    step: "02",
    title: "Image Validation",
    icon: ShieldCheck,
    tone: "emerald" as const,
    summary:
      "Verifies file extension, MIME type, byte size, minimum dimensions (>=64px), EXIF orientation, and safe RGBA-to-RGB decoding.",
  },
  {
    step: "03",
    title: "Preprocessing & Quality",
    icon: Sliders,
    tone: "sky" as const,
    summary:
      "Preserves the original image for display while measuring Laplacian blur variance and luminance exposure without distorting dust textures.",
  },
  {
    step: "04",
    title: "Panel Validation",
    icon: Filter,
    tone: "amber" as const,
    summary:
      "Evaluates orthogonal Hough grid lines, cell periodicity autocorrelation, and PV silicon/dust chromatic profiles so unrelated objects are not misclassified.",
  },
  {
    step: "05",
    title: "AI Model Inference",
    icon: BrainCircuit,
    tone: "emerald" as const,
    summary:
      "Runs fine-tuned MobileNetV3-Small (224×224 input) binary classification (Class 0: Clean, Class 1: Soiled) with configurable uncertainty thresholding.",
  },
  {
    step: "06",
    title: "Soiling Analysis",
    icon: Droplets,
    tone: "amber" as const,
    summary:
      "Fuses CNN spatial feature activation with Lab/HSV particulate contrast cues to estimate visible coverage (%) and render a contamination heatmap.",
  },
  {
    step: "07",
    title: "Recommendation",
    icon: Wrench,
    tone: "sky" as const,
    summary:
      "Translates classification, confidence, estimated coverage, and image quality warnings into prioritized maintenance actions.",
  },
  {
    step: "08",
    title: "Result & Persistence",
    icon: CheckCircle2,
    tone: "emerald" as const,
    summary:
      "Stores original image, overlay map, telemetry, and model version in SQLite via SQLAlchemy for trend analytics and audit history.",
  },
];

export const HowItWorksPage: React.FC = () => {
  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3.5">
        <div className="mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#9F8FEF]/40 bg-[#6741D9]/15 text-[#9F8FEF]">
          <BrainCircuit className="h-5 w-5" />
        </div>
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-solar-text">
            How It Works
          </h1>
          <p className="text-sm text-[#7AA5E8] mt-0.5">
            End-to-end 8-stage computer vision and deep learning inspection architecture.
          </p>
        </div>
      </div>

      {/* Pipeline Flow Ribbon */}
      <Card>
        <CardHeader>
          <CardTitle>Pipeline Architecture</CardTitle>
          <CardDescription>
            Image Input → Image Validation → Preprocessing → Panel Validation → AI Model Inference → Soiling Analysis → Recommendation → Result Display
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {PIPELINE_STAGES.map((st, idx) => {
              const Icon = st.icon;
              return (
                <div
                  key={st.step}
                  className="relative rounded-2xl border border-[var(--border-subtle)] bg-slate-500/5 p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-solar-muted">
                        {st.step}
                      </span>
                      <Badge tone={st.tone}>
                        <Icon className="h-3 w-3" />
                        {st.title}
                      </Badge>
                    </div>
                    {idx < PIPELINE_STAGES.length - 1 && (
                      <ArrowRight className="hidden xl:block h-3.5 w-3.5 text-solar-muted opacity-50" />
                    )}
                  </div>
                  <p className="text-xs text-solar-muted leading-relaxed">{st.summary}</p>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Safeguards & Engineering Principles */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              Non-Panel Rejection & ROI Control
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-solar-muted space-y-2 leading-relaxed">
            <p>
              Standard image classifiers force every input into either &ldquo;Clean&rdquo; or &ldquo;Soiled&rdquo;, even if the webcam points at a desk or ceiling. SolarLens AI mitigates this with a multi-cue PV validator before classification.
            </p>
            <p>
              If automatic validation cannot confirm a solar panel, inference is paused and the operator can either drag an interactive ROI crop around the panel or explicitly confirm panel presence.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-400" />
              Operational Assumptions & Limitations
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-solar-muted space-y-2 leading-relaxed">
            <p>
              Visual inspection depends on camera focus, distance, tilt angle, and ambient lighting. Strong specular glare, hard shadows, water streaks, or glass ageing can visually resemble surface dust.
            </p>
            <p>
              Estimated soiling coverage is an optical surface indicator to assist maintenance scheduling and should not be treated as a direct measurement of electrical power output loss.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
