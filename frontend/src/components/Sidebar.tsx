import React from "react";
import {
  Activity,
  BarChart3,
  Camera,
  ChevronLeft,
  ChevronRight,
  Cpu,
  FileCheck2,
  History,
  Home,
  Info,
  Moon,
  Settings,
  Sun,
  UploadCloud,
  Workflow,
  X,
} from "lucide-react";
import { SolarLogo } from "@/components/SolarLogo";
import { cn } from "@/lib/utils";
import type { PageId, SystemHealth } from "@/types/inspection";

interface SidebarProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  health: SystemHealth | null;
  healthError: boolean;
  darkMode: boolean;
  onToggleTheme: () => void;
}

const NAV_ITEMS: { id: PageId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "overview", label: "Overview", icon: Home },
  { id: "live", label: "Live Detection", icon: Camera },
  { id: "upload", label: "Upload & Analyze", icon: UploadCloud },
  { id: "results", label: "Inspection Results", icon: FileCheck2 },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "history", label: "Inspection History", icon: History },
  { id: "how-it-works", label: "How It Works", icon: Workflow },
  { id: "about", label: "About Project", icon: Info },
  { id: "settings", label: "Settings", icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  onNavigate,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  health,
  healthError,
  darkMode,
  onToggleTheme,
}) => {
  const backendOnline = Boolean(health && !healthError);
  const modelReady = Boolean(health?.model_loaded);

  const renderContent = (isMobile = false) => {
    const isCollapsed = collapsed && !isMobile;

    return (
      <div className="flex h-full flex-col justify-between border-r border-white/10 bg-[#141724] text-slate-100">
        <div>
          {/* Brand Header */}
          <div className="flex h-16 items-center justify-between px-4 border-b border-white/5">
            <SolarLogo collapsed={isCollapsed} />
            {isMobile ? (
              <button
                type="button"
                onClick={onCloseMobile}
                className="rounded-lg p-1.5 text-slate-400 hover:text-white hover:bg-white/10"
                aria-label="Close sidebar"
              >
                <X className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onToggleCollapse}
                className="hidden lg:inline-flex rounded-lg p-1.5 text-slate-400 hover:text-white hover:bg-white/10"
                title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              >
                {isCollapsed ? (
                  <ChevronRight className="h-4 w-4" />
                ) : (
                  <ChevronLeft className="h-4 w-4" />
                )}
              </button>
            )}
          </div>

          {/* Navigation Items matching reference active purple pill */}
          <nav className="p-3 space-y-1.5" aria-label="Main navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onNavigate(item.id);
                    if (isMobile) onCloseMobile();
                  }}
                  title={isCollapsed ? item.label : undefined}
                  className={cn(
                    "w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all",
                    isActive
                      ? "bg-[#6741D9] text-white shadow-glow"
                      : "text-slate-200/85 hover:text-white hover:bg-white/5",
                    isCollapsed && "justify-center px-2"
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Status & Theme Toggle */}
        <div className="p-3 border-t border-white/5 space-y-2.5">
          {!isCollapsed ? (
            <div className="rounded-xl border border-white/10 bg-[#1B1F30] p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-slate-400">
                  <Activity className="h-3.5 w-3.5 text-[#9F8FEF]" />
                  {health?.device_in_use === "wasm" ? "AI Engine" : "Backend API"}
                </span>
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 font-medium",
                    backendOnline ? "text-emerald-400" : "text-red-400"
                  )}
                >
                  <span
                    className={cn(
                      "h-2 w-2 rounded-full",
                      backendOnline ? "bg-emerald-400 animate-pulse" : "bg-red-400"
                    )}
                  />
                  {backendOnline
                    ? health?.device_in_use === "wasm"
                      ? "Browser WASM"
                      : "Online"
                    : "Offline"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-slate-400">
                  <Cpu className="h-3.5 w-3.5 text-[#7AA5E8]" />
                  AI Model
                </span>
                <span
                  className={cn(
                    "font-medium",
                    modelReady ? "text-emerald-400" : "text-amber-400"
                  )}
                >
                  {modelReady ? "MobileNetV3" : "Unavailable"}
                </span>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 py-1">
              <span
                className={cn(
                  "h-2.5 w-2.5 rounded-full",
                  backendOnline ? "bg-emerald-400" : "bg-red-400"
                )}
                title={backendOnline ? "Backend Online" : "Backend Offline"}
              />
              <span
                className={cn(
                  "h-2.5 w-2.5 rounded-full",
                  modelReady ? "bg-[#9F8FEF]" : "bg-amber-400"
                )}
                title={modelReady ? "AI Model Ready" : "AI Model Unavailable"}
              />
            </div>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            className={cn(
              "w-full flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#1B1F30] px-3 py-2 text-xs font-medium text-slate-300 hover:text-white hover:bg-white/10 transition-colors",
              isCollapsed && "justify-center px-2"
            )}
            title={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
          >
            {darkMode ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4 text-[#9F8FEF]" />
            )}
            {!isCollapsed && <span>{darkMode ? "Light Theme" : "Dark Theme"}</span>}
          </button>
        </div>
      </div>
    );
  };

  return (
    <>
      <aside
        className={cn(
          "hidden lg:block shrink-0 transition-all duration-200",
          collapsed ? "w-20" : "w-64"
        )}
      >
        <div className="sticky top-0 h-screen">{renderContent(false)}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-full">
            {renderContent(true)}
          </div>
        </div>
      )}
    </>
  );
};
