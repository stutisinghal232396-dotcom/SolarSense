import {
  clearBrowserInspections,
  deleteBrowserInspection,
  getBrowserAnalytics,
  getBrowserHealth,
  getBrowserInspection,
  getBrowserSamples,
  getBrowserSettings,
  inspectInBrowser,
  listBrowserInspections,
  updateBrowserInspectionNotes,
  updateBrowserSettings,
} from "@/lib/browserEngine";
import type {
  AnalyticsSummary,
  AppSettings,
  InspectionResult,
  RoiBox,
  SampleImageItem,
  SystemHealth,
} from "@/types/inspection";

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "");

let detectedMode: "fastapi" | "browser" | null = null;

export function resolveApiUrl(path: string): string {
  if (!path) return path;
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE}${path}`;
}

function withResolvedMedia(item: InspectionResult): InspectionResult {
  if (!API_BASE) return item;
  return {
    ...item,
    original_image_url: resolveApiUrl(item.original_image_url),
    overlay_image_url: item.overlay_image_url ? resolveApiUrl(item.overlay_image_url) : null,
  };
}

async function probeFastApi(): Promise<SystemHealth | null> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 1800);
  try {
    const res = await fetch(resolveApiUrl("/api/health"), { signal: controller.signal });
    const ct = res.headers.get("content-type") ?? "";
    if (!res.ok || !ct.includes("application/json")) return null;
    const data = (await res.json()) as SystemHealth;
    if (data && data.status === "ok") {
      detectedMode = "fastapi";
      return data;
    }
    return null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

async function ensureMode(): Promise<"fastapi" | "browser"> {
  if (detectedMode) return detectedMode;
  const remote = await probeFastApi();
  if (remote) return "fastapi";
  detectedMode = "browser";
  return "browser";
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(resolveApiUrl(url), init);
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) {
        message = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
      }
    } catch {
      message = res.statusText || message;
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getHealth: async (): Promise<SystemHealth> => {
    const remote = await probeFastApi();
    if (remote) return remote;
    detectedMode = "browser";
    return getBrowserHealth();
  },

  getSettings: async (): Promise<AppSettings> => {
    if ((await ensureMode()) === "fastapi") {
      return requestJson<AppSettings>("/api/settings");
    }
    return getBrowserSettings();
  },

  updateSettings: async (payload: Partial<AppSettings>): Promise<AppSettings> => {
    if ((await ensureMode()) === "fastapi") {
      return requestJson<AppSettings>("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    }
    return updateBrowserSettings(payload);
  },

  getSamples: async (): Promise<SampleImageItem[]> => {
    if ((await ensureMode()) === "fastapi") {
      const items = await requestJson<SampleImageItem[]>("/api/samples");
      return API_BASE ? items.map((s) => ({ ...s, image_url: resolveApiUrl(s.image_url) })) : items;
    }
    return getBrowserSamples();
  },

  getAnalytics: async (): Promise<AnalyticsSummary> => {
    if ((await ensureMode()) === "fastapi") {
      return requestJson<AnalyticsSummary>("/api/analytics");
    }
    return getBrowserAnalytics();
  },

  listInspections: async (params?: {
    label?: string;
    source?: string;
    search?: string;
    limit?: number;
    offset?: number;
  }): Promise<InspectionResult[]> => {
    if ((await ensureMode()) === "fastapi") {
      const qs = new URLSearchParams();
      if (params?.label && params.label !== "All") qs.set("label", params.label);
      if (params?.source && params.source !== "All") qs.set("source", params.source);
      if (params?.search) qs.set("search", params.search);
      if (params?.limit) qs.set("limit", String(params.limit));
      if (params?.offset) qs.set("offset", String(params.offset));
      const suffix = qs.toString() ? `?${qs.toString()}` : "";
      const rows = await requestJson<InspectionResult[]>(`/api/inspections${suffix}`);
      return rows.map(withResolvedMedia);
    }
    return listBrowserInspections(params);
  },

  getInspection: async (id: number): Promise<InspectionResult> => {
    if ((await ensureMode()) === "fastapi") {
      return withResolvedMedia(await requestJson<InspectionResult>(`/api/inspections/${id}`));
    }
    return getBrowserInspection(id);
  },

  updateInspectionNotes: async (id: number, notes: string): Promise<InspectionResult> => {
    if ((await ensureMode()) === "fastapi") {
      return withResolvedMedia(
        await requestJson<InspectionResult>(`/api/inspections/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ notes }),
        })
      );
    }
    return updateBrowserInspectionNotes(id, notes);
  },

  deleteInspection: async (id: number): Promise<{ deleted: boolean; id: number }> => {
    if ((await ensureMode()) === "fastapi") {
      return requestJson<{ deleted: boolean; id: number }>(`/api/inspections/${id}`, {
        method: "DELETE",
      });
    }
    return deleteBrowserInspection(id);
  },

  clearInspections: async (): Promise<{ cleared: boolean; count: number }> => {
    if ((await ensureMode()) === "fastapi") {
      return requestJson<{ cleared: boolean; count: number }>("/api/inspections", {
        method: "DELETE",
      });
    }
    return clearBrowserInspections();
  },

  inspectImage: async (opts: {
    file: File | Blob;
    filename?: string;
    source?: "upload" | "live_camera";
    manualPanelConfirmed?: boolean;
    saveRecord?: boolean;
    roi?: RoiBox | null;
    notes?: string;
  }): Promise<InspectionResult> => {
    if ((await ensureMode()) === "fastapi") {
      const form = new FormData();
      form.append("file", opts.file, opts.filename ?? "panel.jpg");
      form.append("source", opts.source ?? "upload");
      form.append("manual_panel_confirmed", String(Boolean(opts.manualPanelConfirmed)));
      if (opts.saveRecord !== undefined) {
        form.append("save_record", String(opts.saveRecord));
      }
      if (opts.roi) {
        form.append("roi_x", String(opts.roi.x));
        form.append("roi_y", String(opts.roi.y));
        form.append("roi_w", String(opts.roi.w));
        form.append("roi_h", String(opts.roi.h));
      }
      if (opts.notes) {
        form.append("notes", opts.notes);
      }
      return withResolvedMedia(
        await requestJson<InspectionResult>("/api/inspect", {
          method: "POST",
          body: form,
        })
      );
    }
    return inspectInBrowser(opts);
  },

  inspectSample: async (sampleId: string, manualPanelConfirmed = false): Promise<InspectionResult> => {
    if ((await ensureMode()) === "fastapi") {
      const form = new FormData();
      form.append("manual_panel_confirmed", String(manualPanelConfirmed));
      return withResolvedMedia(
        await requestJson<InspectionResult>(`/api/inspect-sample/${sampleId}`, {
          method: "POST",
          body: form,
        })
      );
    }
    const samples = await getBrowserSamples();
    const match = samples.find((s) => s.id === sampleId);
    if (!match) throw new Error("Sample image not found.");
    const res = await fetch(match.image_url);
    if (!res.ok) throw new Error("Could not load sample image.");
    const blob = await res.blob();
    return inspectInBrowser({
      file: blob,
      filename: match.filename,
      source: "sample",
      manualPanelConfirmed,
      saveRecord: true,
      notes: match.title,
    });
  },
};
