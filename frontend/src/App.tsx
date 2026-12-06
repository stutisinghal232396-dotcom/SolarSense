import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Menu } from "lucide-react";
import { Sidebar } from "@/components/Sidebar";
import { SolarLogo } from "@/components/SolarLogo";
import { ToastProvider } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { AboutProjectPage } from "@/pages/AboutProjectPage";
import { AnalyticsPage } from "@/pages/AnalyticsPage";
import { HowItWorksPage } from "@/pages/HowItWorksPage";
import { InspectionHistoryPage } from "@/pages/InspectionHistoryPage";
import { InspectionResultsPage } from "@/pages/InspectionResultsPage";
import { LiveDetectionPage } from "@/pages/LiveDetectionPage";
import { OverviewPage } from "@/pages/OverviewPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { UploadAnalyzePage } from "@/pages/UploadAnalyzePage";
import type {
  AnalyticsSummary,
  AppSettings,
  InspectionResult,
  PageId,
  SystemHealth,
} from "@/types/inspection";

function AppShell() {
  const [activePage, setActivePage] = useState<PageId>("overview");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(true);

  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [healthError, setHealthError] = useState(false);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [inspections, setInspections] = useState<InspectionResult[]>([]);
  const [selectedInspection, setSelectedInspection] = useState<InspectionResult | null>(null);
  const [loadingDashboard, setLoadingDashboard] = useState(true);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [darkMode]);

  const refreshAll = useCallback(async () => {
    try {
      const [h, s, a, list] = await Promise.all([
        api.getHealth(),
        api.getSettings(),
        api.getAnalytics(),
        api.listInspections({ limit: 100 }),
      ]);
      setHealth(h);
      setHealthError(false);
      setSettings(s);
      setAnalytics(a);
      setInspections(list);
    } catch {
      setHealthError(true);
    } finally {
      setLoadingDashboard(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
    const timer = window.setInterval(() => {
      api
        .getHealth()
        .then((h) => {
          setHealth(h);
          setHealthError(false);
        })
        .catch(() => setHealthError(true));
    }, 15000);
    return () => window.clearInterval(timer);
  }, [refreshAll]);

  const handleInspectionComplete = useCallback(
    (result: InspectionResult) => {
      setSelectedInspection(result);
      refreshAll();
    },
    [refreshAll]
  );

  const handleSelectInspection = useCallback((item: InspectionResult) => {
    setSelectedInspection(item);
    setActivePage("results");
  }, []);

  const renderPage = () => {
    switch (activePage) {
      case "overview":
        return (
          <OverviewPage
            analytics={analytics}
            recentInspections={inspections}
            health={health}
            loading={loadingDashboard}
            onNavigate={setActivePage}
            onSelectInspection={handleSelectInspection}
          />
        );
      case "live":
        return (
          <LiveDetectionPage
            settings={settings}
            onInspectionComplete={handleInspectionComplete}
          />
        );
      case "upload":
        return <UploadAnalyzePage onInspectionComplete={handleInspectionComplete} />;
      case "results":
        return (
          <InspectionResultsPage
            selectedInspection={selectedInspection}
            recentInspections={inspections}
            onSelectInspection={setSelectedInspection}
            onNavigate={setActivePage}
            onRefreshData={refreshAll}
          />
        );
      case "analytics":
        return <AnalyticsPage analytics={analytics} health={health} />;
      case "history":
        return (
          <InspectionHistoryPage
            inspections={inspections}
            onSelectInspection={handleSelectInspection}
            onRefreshData={refreshAll}
          />
        );
      case "how-it-works":
        return <HowItWorksPage />;
      case "about":
        return <AboutProjectPage />;
      case "settings":
        return (
          <SettingsPage
            settings={settings}
            health={health}
            darkMode={darkMode}
            onToggleTheme={() => setDarkMode((d) => !d)}
            onSettingsUpdated={setSettings}
          />
        );
    }
  };

  return (
    <div className="min-h-screen flex bg-[var(--bg-primary)] text-solar-text">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        health={health}
        healthError={healthError}
        darkMode={darkMode}
        onToggleTheme={() => setDarkMode((d) => !d)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="lg:hidden sticky top-0 z-30 flex h-14 items-center justify-between border-b border-white/10 bg-[#141724]/95 backdrop-blur px-4">
          <SolarLogo />
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-xl border border-white/15 p-2 text-slate-200 hover:bg-white/10"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>
        </header>

        <main className="flex-1 p-5 sm:p-7 lg:p-9 max-w-7xl w-full mx-auto space-y-5">
          {healthError && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong>Backend API Offline:</strong> The Python FastAPI + MobileNetV3 server is not reachable from this browser session. For full live AI detection and database history, run locally via{" "}
                <code className="rounded bg-black/30 px-1.5 py-0.5 font-mono">.\start-solarlens.ps1</code>{" "}
                or configure <code className="rounded bg-black/30 px-1.5 py-0.5 font-mono">VITE_API_BASE_URL</code>.
              </span>
            </div>
          )}
          <AnimatePresence mode="wait">
            <motion.div
              key={activePage}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
            >
              {renderPage()}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AppShell />
    </ToastProvider>
  );
}
