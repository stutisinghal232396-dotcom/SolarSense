import React, { useRef, useState } from "react";
import { Crop, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { RoiBox } from "@/types/inspection";

interface RoiSelectorProps {
  imageUrl: string;
  roi: RoiBox | null;
  onChange: (roi: RoiBox | null) => void;
}

export const RoiSelector: React.FC<RoiSelectorProps> = ({ imageUrl, roi, onChange }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [startPt, setStartPt] = useState<{ x: number; y: number } | null>(null);
  const [draftBox, setDraftBox] = useState<RoiBox | null>(null);

  const getNormPoint = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getNormPoint(e);
    setDragging(true);
    setStartPt(pt);
    setDraftBox({ x: pt.x, y: pt.y, w: 0.01, h: 0.01 });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !startPt) return;
    const pt = getNormPoint(e);
    const x = Math.min(startPt.x, pt.x);
    const y = Math.min(startPt.y, pt.y);
    const w = Math.max(0.02, Math.abs(pt.x - startPt.x));
    const h = Math.max(0.02, Math.abs(pt.y - startPt.y));
    setDraftBox({ x, y, w, h });
  };

  const handlePointerUp = () => {
    if (!dragging) return;
    setDragging(false);
    if (draftBox && draftBox.w >= 0.06 && draftBox.h >= 0.06) {
      onChange({
        x: Number(draftBox.x.toFixed(4)),
        y: Number(draftBox.y.toFixed(4)),
        w: Number(draftBox.w.toFixed(4)),
        h: Number(draftBox.h.toFixed(4)),
      });
    }
    setDraftBox(null);
    setStartPt(null);
  };

  const activeBox = draftBox ?? roi;

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between text-xs text-solar-muted">
        <span className="inline-flex items-center gap-1.5">
          <Crop className="h-3.5 w-3.5 text-sky-400" />
          Drag across the image to select the solar panel region (optional)
        </span>
        {roi && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onChange(null)}
            className="h-7 px-2 text-xs"
          >
            <RotateCcw className="h-3 w-3" />
            Reset ROI
          </Button>
        )}
      </div>

      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className="relative overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-slate-950 select-none cursor-crosshair touch-none"
      >
        <img
          src={imageUrl}
          alt="Select solar panel region"
          draggable={false}
          className="block max-h-[340px] w-full object-contain mx-auto pointer-events-none"
        />
        {activeBox && (
          <div
            style={{
              left: `${activeBox.x * 100}%`,
              top: `${activeBox.y * 100}%`,
              width: `${activeBox.w * 100}%`,
              height: `${activeBox.h * 100}%`,
            }}
            className="absolute border-2 border-emerald-400 bg-emerald-500/15 shadow-[0_0_0_9999px_rgba(8,15,28,0.45)] pointer-events-none"
          >
            <span className="absolute -top-5 left-0 rounded bg-emerald-500 px-1.5 py-0.5 text-[10px] font-semibold text-slate-950">
              Panel ROI
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
