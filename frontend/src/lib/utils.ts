import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDateTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatConfidence(conf: number): string {
  return `${(conf * 100).toFixed(1)}%`;
}

export function formatSourceLabel(source: string): string {
  switch (source) {
    case "live_camera":
      return "Live Camera";
    case "upload":
      return "Uploaded Image";
    case "sample":
      return "Reference Sample";
    default:
      return source;
  }
}

export function getStatusColor(label: string): {
  badge: string;
  text: string;
  border: string;
  bg: string;
} {
  switch (label) {
    case "Clean":
      return {
        badge: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
        text: "text-emerald-400",
        border: "border-emerald-500/40",
        bg: "bg-emerald-500/10",
      };
    case "Soiled":
      return {
        badge: "bg-amber-500/15 text-amber-400 border-amber-500/30",
        text: "text-amber-400",
        border: "border-amber-500/40",
        bg: "bg-amber-500/10",
      };
    case "Panel Not Detected":
      return {
        badge: "bg-red-500/15 text-red-400 border-red-500/30",
        text: "text-red-400",
        border: "border-red-500/40",
        bg: "bg-red-500/10",
      };
    default:
      return {
        badge: "bg-sky-500/15 text-sky-400 border-sky-500/30",
        text: "text-sky-400",
        border: "border-sky-500/40",
        bg: "bg-sky-500/10",
      };
  }
}
