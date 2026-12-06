import React from "react";
import { Award, BookOpen, Cpu, GraduationCap, Layers, Sun, Target } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";

export const AboutProjectPage: React.FC = () => {
  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3.5">
        <div className="mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#9F8FEF]/40 bg-[#6741D9]/15 text-[#9F8FEF]">
          <GraduationCap className="h-5 w-5" />
        </div>
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-solar-text">
            About Project
          </h1>
          <p className="text-sm text-[#7AA5E8] mt-0.5">
            Academic context, objectives, engineering stack, and practical scope of SolarLens AI.
          </p>
        </div>
      </div>

      {/* Academic Metadata */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <GraduationCap className="h-5 w-5 text-emerald-400" />
                AI-Based Solar Panel Soiling Detection (SolarLens AI)
              </CardTitle>
              <CardDescription>
                Electronics and Communication Engineering Mini Project
              </CardDescription>
            </div>
            <Badge tone="emerald">Academic Year 2026–27</Badge>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-slate-500/5 p-3.5">
            <p className="text-solar-muted">Submitted By</p>
            <p className="mt-1 font-display text-sm font-semibold text-solar-text">
              Stuti Singhal
            </p>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-slate-500/5 p-3.5">
            <p className="text-solar-muted">Branch / Programme</p>
            <p className="mt-1 font-display text-sm font-semibold text-solar-text">
              Electronics & Communication Engineering
            </p>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-slate-500/5 p-3.5">
            <p className="text-solar-muted">Institution</p>
            <p className="mt-1 font-display text-sm font-semibold text-solar-text">
              ABES Engineering College, Ghaziabad
            </p>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-slate-500/5 p-3.5">
            <p className="text-solar-muted">Project Version</p>
            <p className="mt-1 font-display text-sm font-semibold text-solar-text">
              SolarLens AI v1.0 (Local Offline)
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Objectives & Applications */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Target className="h-4 w-4 text-sky-400" />
              Core Objectives
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-xs text-solar-muted leading-relaxed">
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
                Capture photovoltaic panel images via live webcam or file upload.
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
                Validate panel presence and inspect image sharpness/exposure before inference.
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
                Classify modules as Clean or Soiled with MobileNetV3-Small transfer learning.
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
                Estimate visible optical coverage and surface actionable cleaning recommendations.
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
                Persist inspection history and analytics locally in SQLite without cloud dependencies.
              </li>
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sun className="h-4 w-4 text-amber-400" />
              Real-World Applications & Future Scope
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-xs text-solar-muted leading-relaxed">
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-amber-400 shrink-0" />
                Routine inspection of residential and campus rooftop solar installations.
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-amber-400 shrink-0" />
                Maintenance triage for small and medium commercial PV arrays.
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-amber-400 shrink-0" />
                Future integration with pixel-level segmentation models and inverter power/irradiance telemetry.
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-amber-400 shrink-0" />
                Edge deployment on Jetson/Raspberry Pi camera nodes for automated field monitoring.
              </li>
            </ul>
          </CardContent>
        </Card>
      </div>

      {/* Technology Stack */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-emerald-400" />
            Open-Source Technology Stack
          </CardTitle>
          <CardDescription>
            100% local execution with zero paid APIs or external cloud requirements
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3 text-xs">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-slate-500/5 p-4 space-y-2">
            <p className="font-semibold text-solar-text flex items-center gap-1.5">
              <Award className="h-3.5 w-3.5 text-sky-400" />
              Frontend Interface
            </p>
            <p className="text-solar-muted leading-relaxed">
              React 18, TypeScript, Vite, Tailwind CSS, Lucide Icons, Framer Motion, and Recharts.
            </p>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-slate-500/5 p-4 space-y-2">
            <p className="font-semibold text-solar-text flex items-center gap-1.5">
              <Cpu className="h-3.5 w-3.5 text-emerald-400" />
              AI & Vision Backend
            </p>
            <p className="text-solar-muted leading-relaxed">
              Python 3.13, FastAPI, Uvicorn, OpenCV, NumPy, Pillow, PyTorch, Torchvision (MobileNetV3-Small), and Scikit-learn.
            </p>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-slate-500/5 p-4 space-y-2">
            <p className="font-semibold text-solar-text flex items-center gap-1.5">
              <BookOpen className="h-3.5 w-3.5 text-amber-400" />
              Local Storage & References
            </p>
            <p className="text-solar-muted leading-relaxed">
              SQLite + SQLAlchemy ORM for persistent inspection logs, informed by IEA & NREL PV operation literature.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
