import { useEffect } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { Boxes, Download, Home, Info, KeyRound, LifeBuoy, ScanSearch, Settings, Wifi } from "lucide-react";
import { TooltipProvider } from "@/components/ui/tooltip";
import AppToaster from "@/components/app/AppToaster";
import GlobalDialogHost from "@/components/app/GlobalDialogHost";
import TitleBar, { AppBrand } from "@/components/app/TitleBar";
import AppSidebar, { SidebarTip, type SidebarEntry } from "@/components/app/AppSidebar";
import StatusDot from "@/components/app/StatusDot";
import AppBackground from "@/components/backgrounds/AppBackground";
import TokenDialog from "@/components/mint/TokenDialog";
import InstallDialog from "@/components/mint/InstallDialog";
import AddModsDialog from "@/components/mint/AddModsDialog";
import PromptDialog from "@/components/mint/PromptDialog";
import VersionsDialog from "@/components/mint/VersionsDialog";
import ModPreview from "@/components/mint/ModPreview";
import SubscriptionsDialog from "@/components/mint/SubscriptionsDialog";
import LegacyImportDialog from "@/components/mint/LegacyImportDialog";
import ProfileSwitcher from "@/components/mint/ProfileSwitcher";
import { AnimatedRoutes, createPageRegistry } from "@/lib/rockoon-ui/pages";
import { useAccent, useDarkMode } from "@/lib/rockoon-ui/theme";
import { watchWindowActivity } from "@/lib/rockoon-ui/activity";
import { message } from "@/lib/rockoon-ui/feedback";
import { initApp, useApp } from "@/stores/app";
import { useInstall } from "@/stores/install";
import { setPref, usePref } from "@/stores/pref";
import { initEvents } from "@/services/events";
import { runNetworkCheck, useVerdict } from "@/stores/network";
import { addMods } from "@/services/profile";
import { openTokenDialog } from "@/services/token";
import { onFileDrop } from "@/platform/window";
import { backend } from "@/backend";
import { t as tt, useT } from "@/i18n";
import Logo from "@/components/mint/Logo";

const { page, preloadPages } = createPageRegistry();
const HomePage = page(() => import("@/views/HomePage"));
const ModsPage = page(() => import("@/views/ModsPage"));
const BrowsePage = page(() => import("@/views/BrowsePage"));
const LintPage = page(() => import("@/views/LintPage"));
const SettingsPage = page(() => import("@/views/SettingsPage"));
const HelpPage = page(() => import("@/views/HelpPage"));
const NetworkPage = page(() => import("@/views/NetworkPage"));
const AboutPage = page(() => import("@/views/AboutPage"));

export default function App() {
  const theme = usePref(s => s.theme);
  useDarkMode(theme);
  useAccent(usePref(s => s.accent));
  const booted = useApp(s => s.booted);

  useEffect(() => watchWindowActivity(), []);
  useEffect(() => {
    const off = initEvents();
    void initApp();
    return off;
  }, []);

  return (
    <>
      <AppToaster theme={theme === "auto" ? "system" : theme} />
      <GlobalDialogHost />
      <TooltipProvider delayDuration={300}>
        {booted ? <MainLayout /> : <BootSplash />}
        <TokenDialog />
        <InstallDialog />
        <AddModsDialog />
        <PromptDialog />
        <VersionsDialog />
        <LegacyImportDialog />
        <SubscriptionsDialog />
        <ModPreview />
      </TooltipProvider>
    </>
  );
}

function BootSplash() {
  return (
    <div className="flex h-screen w-screen items-center justify-center bg-background">
      <Logo className="size-12 animate-pulse text-primary opacity-70" />
    </div>
  );
}

function MainLayout() {
  const t = useT();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const collapsed = usePref(s => s.sidebarCollapsed);
  const background = usePref(s => s.background);
  const version = useApp(s => s.version);
  const modCount = useApp(s => s.profiles?.profiles.find(p => p.name === s.profiles?.active)?.mods.length ?? 0);
  const tokenBad = useApp(s => !!s.token && !s.token.valid);
  const tokenMissing = useApp(s => s.token?.problem === "missing");
  const dirty = useApp(s => !!s.game?.dirty && !!s.game.installation);
  const running = useInstall(s => s.running);
  // Guide dots: point at the page where the next thing to do lives.
  const setupPending = useApp(
    s =>
      !s.installation ||
      (!!s.token && !s.token.valid && !s.tokenChecking) ||
      (s.installation.kind === "steam" && !!s.launch?.supported && !s.launch.configured)
  );
  const updateReady = useApp(s => !!s.appUpdate?.newer);
  const helpUnseen = usePref(s => !s.seen.includes("help"));
  const modioNet = useVerdict("modio");

  // Quiet network check on start (feeds the Overview card and the sidebar dot).
  useEffect(() => void runNetworkCheck(), []);

  useEffect(() => {
    const last = usePref.getState().route;
    if (last && last !== pathname) navigate(last, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => setPref({ route: pathname }), [pathname]);

  // Drop .pak / .zip files anywhere to add them.
  useEffect(
    () =>
      onFileDrop(paths => {
        void addMods(paths).then(ok => ok && navigate("/mods"));
      }),
    [navigate]
  );

  // Quiet update check on start.
  useEffect(() => {
    if (!useApp.getState().settings?.checkAppUpdates) return;
    backend
      .checkAppUpdate()
      .then(r => {
        useApp.setState({ appUpdate: r });
        if (r.newer)
          message.info(tt("update.available", { v: r.version }), {
            description: tt("update.whereToInstall"),
            duration: 10000,
            action: { label: tt("update.view"), onClick: () => navigate("/about") }
          });
      })
      .catch(() => undefined);
  }, [navigate]);

  const entries: SidebarEntry[] = [
    { kind: "link", label: t("nav.home"), to: "/home", icon: Home, dot: setupPending && "warning", dotLabel: t("guide.setup") },
    { kind: "section", label: t("nav.sectionMods") },
    {
      kind: "link",
      label: t("nav.mods"),
      to: "/mods",
      icon: Boxes,
      badge: modCount || undefined,
      dot: dirty && modCount > 0 && !running && "warning",
      dotLabel: t("guide.apply")
    },
    { kind: "link", label: t("nav.browse"), to: "/browse", icon: Download },
    { kind: "link", label: t("nav.lint"), to: "/lint", icon: ScanSearch },
    { kind: "section", label: t("nav.sectionApp") },
    { kind: "link", label: t("nav.settings"), to: "/settings", icon: Settings },
    {
      kind: "link",
      label: t("nav.network"),
      to: "/network",
      icon: Wifi,
      dot: (modioNet === "down" || modioNet === "partial") && "warning",
      dotLabel: t("guide.network")
    },
    { kind: "link", label: t("nav.help"), to: "/help", icon: LifeBuoy, dot: helpUnseen && "primary", dotLabel: t("guide.help") },
    { kind: "link", label: t("nav.about"), to: "/about", icon: Info, dot: updateReady && "primary", dotLabel: t("guide.update") }
  ];

  const status = running ? t("status.installing") : dirty ? t("status.dirty") : t("status.ready");

  return (
    <div className="flex h-screen flex-col bg-background text-foreground">
      <TitleBar
        brand={<AppBrand logo={<Logo className="size-5 text-primary" />} name="mint-refined" version={version} />}
        actions={<ProfileSwitcher />}
      />
      <div className="relative flex flex-1 overflow-hidden">
        <AppBackground type={background} />
        <AppSidebar
          entries={entries}
          collapsed={collapsed}
          onCollapsedChange={v => setPref({ sidebarCollapsed: v })}
          labels={{ expand: t("nav.expand"), collapse: t("nav.collapse") }}
          footer={c => (
            <>
              {tokenBad && (
                <SidebarTip collapsed={c} label={tokenMissing ? t("token.connect") : t("token.fix")}>
                  <button
                    type="button"
                    onClick={() => openTokenDialog(tokenMissing ? undefined : "expired")}
                    className="flex h-8 w-full items-center gap-2.5 rounded-md px-3 text-xs text-warning hover:bg-accent/60"
                  >
                    <KeyRound className="size-3.5 shrink-0" />
                    {!c && <span className="truncate">{tokenMissing ? t("token.connect") : t("token.fix")}</span>}
                  </button>
                </SidebarTip>
              )}
              <SidebarTip collapsed={c} label={status}>
                <div className="flex h-8 items-center gap-2.5 px-3 text-xs text-muted-foreground">
                  <StatusDot active={running} tone={dirty ? "warning" : "success"} />
                  {!c && <span className="truncate">{status}</span>}
                </div>
              </SidebarTip>
            </>
          )}
        />
        <main className="relative flex-1 overflow-auto">
          <AnimatedRoutes preload={preloadPages}>
            <Routes>
              <Route path="/home" element={<HomePage />} />
              <Route path="/mods" element={<ModsPage />} />
              <Route path="/browse" element={<BrowsePage />} />
              <Route path="/lint" element={<LintPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/help" element={<HelpPage />} />
              <Route path="/network" element={<NetworkPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="*" element={<Navigate to="/home" replace />} />
            </Routes>
          </AnimatedRoutes>
        </main>
      </div>
    </div>
  );
}
