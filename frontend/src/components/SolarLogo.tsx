import React from "react";

export const SolarLogo: React.FC<{ collapsed?: boolean }> = ({ collapsed = false }) => {
  return (
    <div className="flex items-center gap-3 select-none">
      <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#6741D9]/20 border border-[#9F8FEF]/45">
        {/* Geometric violet prism mark matching reference screenshots */}
        <svg viewBox="0 0 28 28" className="h-5 w-5" fill="none" aria-hidden="true">
          <path
            d="M14 3.5L24.5 22H3.5L14 3.5Z"
            stroke="#9F8FEF"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <path
            d="M14 9.5L19.2 19H8.8L14 9.5Z"
            stroke="#C4B5FD"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <circle cx="14" cy="16" r="1.6" fill="#A78BFA" />
        </svg>
      </div>
      {!collapsed && (
        <span className="font-display text-lg font-bold tracking-tight text-white">
          SolarLens AI
        </span>
      )}
    </div>
  );
};
