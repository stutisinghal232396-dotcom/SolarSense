import type {
  AnalyticsSummary,
  AppSettings,
  InspectionResult,
  RoiBox,
  SampleImageItem,
  SystemHealth,
} from "@/types/inspection";

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) {
        message = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
      }
    } catch {
      // fallback to status text
      message = res.statusText || message;
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getHealth: () => requestJson<SystemHealth>("/api/health"),

  getSettings: () => requestJson<AppSettings>("/api/settings"),

  updateSettings: (payload: Partial<AppSettings>) =>
    requestJson<AppSettings>("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  getSamples: () => requestJson<SampleImageItem[]>("/api/samples"),

  getAnalytics: () => requestJson<AnalyticsSummary>("/api/analytics"),

  listInspections: (params?: {
    label?: string;
    source?: string;
    search?: string;
    limit?: number;
    offset?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.label && params.label !== "All") qs.set("label", params.label);
    if (params?.source && params.source !== "All") qs.set("source", params.source);
    if (params?.search) qs.set("search", params.search);
    if (params?.limit) qs.set("limit", String(params.limit));
    if (params?.offset) qs.set("offset", String(params.offset));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return requestJson<InspectionResult[]>(`/api/inspections${suffix}`);
  },

  getInspection: (id: number) => requestJson<InspectionResult>(`/api/inspections/${id}`),

  updateInspectionNotes: (id: number, notes: string) =>
    requestJson<InspectionResult>(`/api/inspections/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notes }),
    }),

  deleteInspection: (id: number) =>
    requestJson<{ deleted: boolean; id: number }>(`/api/inspections/${id}`, {
      method: "DELETE",
    }),

  clearInspections: () =>
    requestJson<{ cleared: boolean; count: number }>("/api/inspections", {
      method: "DELETE",
    }),

  inspectImage: async (opts: {
    file: File | Blob;
    filename?: string;
    source?: "upload" | "live_camera";
    manualPanelConfirmed?: boolean;
    saveRecord?: boolean;
    roi?: RoiBox | null;
    notes?: string;
  }) => {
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
    return requestJson<InspectionResult>("/api/inspect", {
      method: "POST",
      body: form,
    });
  },

  inspectSample: (sampleId: string, manualPanelConfirmed = false) => {
    const form = new FormData();
    form.append("manual_panel_confirmed", String(manualPanelConfirmed));
    return requestJson<InspectionResult>(`/api/inspect-sample/${sampleId}`, {
      method: "POST",
      body: form,
    });
  },
};
