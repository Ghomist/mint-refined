import { useEffect, useRef, useState } from "react";
import {
  Download,
  Gamepad2,
  HardDrive,
  Info,
  KeyRound,
  Palette,
  RefreshCw,
  Settings2
} from "lucide-react";
import ScrollPage from "@/components/app/ScrollPage";
import FormSection from "@/components/app/FormSection";
import SectionNav from "@/components/app/SectionNav";
import SchemaForm, { field } from "@/components/app/SchemaForm";
import AccentPicker from "@/components/app/AccentPicker";
import { BACKGROUNDS } from "@/components/backgrounds/AppBackground";
import { Button } from "@/components/ui/button";
import { useScrollSpy, scrollToSection } from "@/lib/rockoon-ui/scroll-spy";
import { LANGS, useT } from "@/i18n";
import { setPref, usePref, type LangPref } from "@/stores/pref";
import { checkToken, refreshGame, setInstallation, useApp } from "@/stores/app";
import { backend, errorText, type Release } from "@/backend";
import { applyLaunchOption, chooseGameFolder } from "@/services/game";
import { openTokenDialog } from "@/services/token";
import { uninstallAll } from "@/services/install";
import { openLegacyImport } from "@/components/mint/LegacyImportDialog";
import { listen } from "@/platform/events";
import { openUrl, revealPath } from "@/platform/shell";
import { dialog, message } from "@/lib/rockoon-ui/feedback";
import { formatBytes } from "@/lib/format";

export default function SettingsPage() {
  const t = useT();
  const scrollRef = useRef<HTMLDivElement>(null);
  const sections = [
    { id: "game", label: t("settings.game"), icon: Gamepad2 },
    { id: "account", label: t("settings.account"), icon: KeyRound },
    { id: "appearance", label: t("settings.appearance"), icon: Palette },
    { id: "data", label: t("settings.data"), icon: HardDrive },
    { id: "update", label: t("settings.update"), icon: RefreshCw },
    { id: "about", label: t("settings.about"), icon: Info }
  ];
  const active = useScrollSpy(sections.map(s => s.id), scrollRef);

  const version = useApp(s => s.version);
  const installation = useApp(s => s.installation);
  const settings = useApp(s => s.settings);
  const token = useApp(s => s.token);
  const tokenChecking = useApp(s => s.tokenChecking);
  const game = useApp(s => s.game);
  const launch = useApp(s => s.launch);
  const dataDir = useApp(s => s.dataDir);
  const theme = usePref(s => s.theme);
  const accent = usePref(s => s.accent);
  const background = usePref(s => s.background);
  const lang = usePref(s => s.lang);

  const [cache, setCache] = useState<{ bytes: number; dir: string } | null>(null);
  const [release, setRelease] = useState<Release | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  useEffect(() => {
    void backend.cacheInfo().then(setCache);
  }, []);

  const saveSettings = async (patch: Parameters<typeof backend.updateSettings>[0]) => {
    useApp.setState({ settings: await backend.updateSettings(patch) });
  };

  const detect = async () => {
    try {
      setInstallation(await backend.detectGame());
      message.success(t("game.detected"));
    } catch (e) {
      message.error(t("game.notDetected"), { description: errorText(e) });
    }
  };

  const checkUpdate = async () => {
    setCheckingUpdate(true);
    try {
      const r = await backend.checkAppUpdate();
      setRelease(r);
      if (!r.newer) message.success(t("update.latest"));
    } catch (e) {
      message.error(t("update.checkFailed"), { description: errorText(e) });
    } finally {
      setCheckingUpdate(false);
    }
  };

  const applyUpdate = async () => {
    const toast = message.loading(t("update.downloading", { p: 0 }));
    const off = listen<{ bytes: number; size: number }>("update:progress", p =>
      toast.update(t("update.downloading", { p: p.size ? Math.round((p.bytes / p.size) * 100) : 0 }))
    );
    try {
      await backend.applyAppUpdate();
    } catch (e) {
      toast.destroy();
      message.error(t("update.failed"), { description: errorText(e) });
    } finally {
      off();
    }
  };

  const tokenText = tokenChecking
    ? t("common.checking")
    : token?.valid
      ? t("token.connectedAs", { user: token.username })
      : t(`token.problem.${token?.problem || "missing"}`);

  return (
    <ScrollPage
      icon={Settings2}
      title={t("nav.settings")}
      subtitle={`mint-refined v${version}`}
      scrollRef={scrollRef}
      nav={<SectionNav items={sections} activeId={active} onSelect={scrollToSection} />}
    >
      <FormSection id="game" icon={Gamepad2} title={t("settings.game")} description={t("settings.gameDesc")}>
        <SchemaForm
          items={[
            {
              type: "custom",
              label: t("game.path"),
              render: () => (
                <div className="flex min-w-0 items-center gap-2">
                  <span className="selectable min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground" title={installation?.root}>
                    {installation?.root ?? t("home.gameMissing")}
                  </span>
                  <Button size="sm" variant="outline" onClick={() => void detect()}>
                    {t("game.detect")}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => void chooseGameFolder()}>
                    {t("game.choose")}
                  </Button>
                </div>
              )
            },
            {
              type: "custom",
              label: t("settings.installed"),
              tip: t("settings.installedTip"),
              render: () => (
                <span className="text-sm text-muted-foreground">
                  {game?.status.modsPak ? `mods_P.pak · ${formatBytes(game.status.modsPakSize)}` : t("home.notInstalled")}
                  {game?.status.hook ? ` · ${t("settings.hook")}` : ""}
                  {game?.status.directPaks?.length ? ` · ${t("settings.directPaks", { n: game.status.directPaks.length })}` : ""}
                  {game?.status.otherPaks?.length ? ` · ${t("settings.otherPaks", { n: game.status.otherPaks.length })}` : ""}
                </span>
              )
            },
            {
              type: "custom",
              label: t("launch.label"),
              tip: t("launch.help"),
              hidden: installation?.kind !== "steam" || !launch?.supported,
              render: () => (
                <div className="flex items-center gap-2">
                  <span className={`flex-1 truncate text-sm ${launch?.configured ? "text-muted-foreground" : "text-warning"}`}>
                    {launch?.configured ? t("launch.ok") : t("launch.missing")}
                  </span>
                  {!launch?.configured && (
                    <Button size="sm" variant="outline" onClick={() => void applyLaunchOption()}>
                      {t("launch.action")}
                    </Button>
                  )}
                </div>
              )
            },
            {
              type: "switch",
              label: t("settings.autoUpdate"),
              tip: t("settings.autoUpdateDesc"),
              field: field(!!settings?.autoUpdateMods, v => void saveSettings({ autoUpdateMods: v }))
            },
            {
              type: "button",
              label: t("game.openFolder"),
              text: t("common.open"),
              hidden: !installation,
              onClick: () => installation && void revealPath(installation.root)
            },
            {
              type: "button",
              label: t("uninstall.title"),
              tip: t("uninstall.short"),
              text: t("uninstall.confirm"),
              onClick: () => void uninstallAll().then(refreshGame)
            }
          ]}
        />
      </FormSection>

      <FormSection id="account" icon={KeyRound} title={t("settings.account")} description={t("settings.accountDesc")}>
        <SchemaForm
          items={[
            {
              type: "custom",
              label: t("settings.token"),
              render: () => (
                <div className="flex items-center gap-2">
                  <span className={`flex-1 text-sm ${token?.valid ? "" : "text-warning"}`}>{tokenText}</span>
                  <Button size="sm" variant="outline" onClick={() => void checkToken()}>
                    {t("settings.verify")}
                  </Button>
                  <Button size="sm" onClick={() => openTokenDialog(token?.problem === "expired" ? "expired" : "setup")}>
                    {token?.valid ? t("settings.replaceToken") : t("setup.tokenAction")}
                  </Button>
                </div>
              )
            },
            {
              type: "button",
              label: t("settings.clearToken"),
              text: t("common.remove"),
              hidden: !settings?.hasToken,
              onClick: async () => {
                const ok = await dialog.confirm({
                  title: t("settings.clearTokenTitle"),
                  confirmText: t("common.remove"),
                  cancelText: t("common.cancel"),
                  destructive: true
                });
                if (!ok) return;
                await backend.clearToken();
                useApp.setState({ settings: { ...settings!, hasToken: false, modioUser: "" } as typeof settings });
                void checkToken();
              }
            },
            {
              type: "button",
              label: t("settings.tokenPage"),
              text: "mod.io/me/access",
              onClick: () => void openUrl("https://mod.io/me/access#tokens")
            }
          ]}
        />
      </FormSection>

      <FormSection id="appearance" icon={Palette} title={t("settings.appearance")}>
        <SchemaForm
          items={[
            {
              type: "select",
              label: t("settings.language"),
              field: field(lang, v => setPref({ lang: v as LangPref })),
              options: [{ value: "auto", label: t("settings.followSystem") }, ...LANGS]
            },
            {
              type: "select",
              label: t("settings.theme"),
              field: field(theme, v => setPref({ theme: v })),
              options: [
                { value: "auto", label: t("settings.followSystem") },
                { value: "light", label: t("settings.light") },
                { value: "dark", label: t("settings.dark") }
              ]
            },
            {
              type: "custom",
              label: t("settings.accent"),
              render: () => <AccentPicker value={accent} onChange={id => setPref({ accent: id })} />
            },
            {
              type: "select",
              label: t("settings.background"),
              field: field(background, v => setPref({ background: v })),
              options: Object.keys(BACKGROUNDS).map(id => ({ value: id, label: t(`settings.bg.${id}`) }))
            }
          ]}
        />
      </FormSection>

      <FormSection id="data" icon={HardDrive} title={t("settings.data")}>
        <SchemaForm
          items={[
            {
              type: "button",
              label: t("legacy.title"),
              tip: t("legacy.desc"),
              text: t("legacy.import"),
              onClick: openLegacyImport
            },
            {
              type: "custom",
              label: t("settings.cache"),
              render: () => (
                <div className="flex items-center gap-2">
                  <span className="flex-1 text-sm text-muted-foreground tabular-nums">{cache ? formatBytes(cache.bytes) : "…"}</span>
                  <Button size="sm" variant="outline" onClick={() => cache && void revealPath(cache.dir)}>
                    {t("common.open")}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      const freed = await backend.pruneCache();
                      message.success(t("settings.pruned", { size: formatBytes(freed) }));
                      setCache(await backend.cacheInfo());
                    }}
                  >
                    {t("settings.prune")}
                  </Button>
                </div>
              )
            },
            {
              type: "button",
              label: t("settings.logs"),
              text: t("common.open"),
              onClick: () => void backend.logPath().then(revealPath)
            },
            {
              type: "button",
              label: t("settings.dataDir"),
              text: t("common.open"),
              onClick: () => void revealPath(dataDir)
            }
          ]}
        />
      </FormSection>

      <FormSection id="update" icon={RefreshCw} title={t("settings.update")}>
        <SchemaForm
          items={[
            {
              type: "switch",
              label: t("settings.checkAppUpdates"),
              field: field(!!settings?.checkAppUpdates, v => void saveSettings({ checkAppUpdates: v }))
            },
            {
              type: "custom",
              label: t("settings.currentVersion"),
              render: () => (
                <div className="flex items-center gap-2">
                  <span className="flex-1 font-mono text-sm">
                    v{version}
                    {release?.newer && <span className="ml-2 text-primary">→ v{release.version}</span>}
                  </span>
                  {release?.newer ? (
                    <Button size="sm" onClick={() => void applyUpdate()}>
                      <Download />
                      {t("update.install")}
                    </Button>
                  ) : (
                    <Button size="sm" variant="outline" onClick={() => void checkUpdate()} disabled={checkingUpdate}>
                      {t("update.check")}
                    </Button>
                  )}
                </div>
              )
            }
          ]}
        />
      </FormSection>

      <FormSection id="about" icon={Info} title={t("settings.about")} description={t("settings.aboutDesc")}>
        <SchemaForm
          items={[
            {
              type: "button",
              label: "mint-refined",
              text: "GitHub",
              onClick: () => void openUrl("https://github.com/Ghomist/mint-refined")
            },
            {
              type: "button",
              label: t("settings.upstream"),
              text: "trumank/mint",
              onClick: () => void openUrl("https://github.com/trumank/mint")
            }
          ]}
        />
      </FormSection>
      <div className="h-[40vh]" />
    </ScrollPage>
  );
}
