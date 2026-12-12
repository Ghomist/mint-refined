import { useMemo, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import {
  BookmarkCheck,
  CheckCircle2,
  Circle,
  Download,
  FolderOpen,
  Gamepad2,
  Home,
  KeyRound,
  LifeBuoy,
  Loader2,
  PackageOpen,
  Play,
  Plus,
  ScanSearch,
  Trash2,
  Upload,
  Wifi,
  Wrench
} from "lucide-react";
import ScrollPage from "@/components/app/ScrollPage";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n";
import { useActiveProfile, useApp, setInstallation } from "@/stores/app";
import { useInstall } from "@/stores/install";
import { useNetwork, useVerdict } from "@/stores/network";
import { startInstall, uninstallAll } from "@/services/install";
import { openTokenDialog } from "@/services/token";
import { openSubscriptions } from "@/services/subscriptions";
import { openAddDialog } from "@/components/mint/AddModsDialog";
import { openLegacyImport } from "@/components/mint/LegacyImportDialog";
import { revealPath } from "@/platform/shell";
import { backend, errorText } from "@/backend";
import { message } from "@/lib/rockoon-ui/feedback";
import { formatBytes } from "@/lib/format";
import { applyLaunchOption, chooseGameFolder, launchGame } from "@/services/game";

type Tone = "success" | "warning" | "muted" | "primary";

const TONE_BG: Record<Tone, string> = {
  success: "bg-success/12 text-success",
  warning: "bg-warning/14 text-warning",
  muted: "bg-muted text-muted-foreground",
  primary: "bg-primary/12 text-primary"
};

export default function HomePage() {
  const t = useT();
  const navigate = useNavigate();
  const profile = useActiveProfile();
  const installation = useApp(s => s.installation);
  const token = useApp(s => s.token);
  const tokenChecking = useApp(s => s.tokenChecking);
  const game = useApp(s => s.game);
  const launch = useApp(s => s.launch);
  const legacy = useApp(s => s.legacyAvailable && !s.settings?.importedLegacy);
  const running = useInstall(s => s.running);
  const progress = useInstall(s => s.progress);
  const modioNet = useVerdict("modio");
  const netRunning = useNetwork(s => s.running);
  const modioApiMs = useNetwork(s => s.results?.find(r => r.id === "modioApi")?.latencyMs ?? 0);

  const mods = useMemo(() => profile?.mods ?? [], [profile]);
  const enabled = mods.filter(m => m.enabled).length;
  const tokenOk = !!token?.valid;
  const installed = !!game?.status.modsPak;
  const dirty = !!game?.dirty && !!installation;
  const steam = installation?.kind === "steam" && !!launch?.supported;
  const netText =
    netRunning || !modioNet
      ? t("common.checking")
      : modioNet === "ok" || modioNet === "slow"
        ? `${t(`net.verdict.${modioNet}`)} · ${modioApiMs} ms`
        : t(`home.net.${modioNet}`);

  const detect = async () => {
    try {
      setInstallation(await backend.detectGame());
      message.success(t("game.detected"));
    } catch (e) {
      message.error(t("game.notDetected"), { description: errorText(e) });
    }
  };

  // ---------- hero: the one thing to do next ----------
  const counts = t("home.heroCounts", { e: enabled, n: mods.length, profile: profile?.name ?? "" });
  let hero: { tone: Tone; icon: ReactNode; title: string; hint: ReactNode; actions: ReactNode };
  if (!installation) {
    hero = {
      tone: "warning",
      icon: <Gamepad2 />,
      title: t("home.heroNoGame"),
      hint: t("setup.gameHint"),
      actions: (
        <>
          <Button variant="outline" onClick={() => void chooseGameFolder()}>
            {t("game.choose")}
          </Button>
          <Button onClick={() => void detect()}>{t("game.detect")}</Button>
        </>
      )
    };
  } else if (running) {
    hero = {
      tone: "primary",
      icon: <Loader2 className="animate-spin" />,
      title: t("home.heroRunning"),
      hint: (
        <span className="flex flex-col gap-2 pt-1">
          <span>{progress?.stage ? t(`install.stage.${progress.stage}`) : counts}</span>
          <Progress value={Math.round((progress?.ratio ?? 0) * 100)} className="h-1.5 max-w-sm" />
        </span>
      ),
      actions: null
    };
  } else if (mods.length === 0 && !installed) {
    hero = {
      tone: "muted",
      icon: <PackageOpen />,
      title: t("home.heroEmpty"),
      hint: t("home.heroEmptyHint"),
      actions: (
        <>
          {tokenOk && (
            <Button variant="outline" onClick={() => void openSubscriptions()}>
              <BookmarkCheck />
              {t("subs.short")}
            </Button>
          )}
          <Button onClick={openAddDialog}>
            <Plus />
            {t("mods.add")}
          </Button>
        </>
      )
    };
  } else if (dirty) {
    hero = {
      tone: "warning",
      icon: <Upload />,
      title: t("home.heroDirty"),
      hint: counts,
      actions: (
        <>
          <Button variant="outline" onClick={() => void launchGame()}>
            <Play />
            {t("install.launch")}
          </Button>
          <Button onClick={() => void startInstall()}>
            <Upload />
            {t("install.apply")}
          </Button>
        </>
      )
    };
  } else {
    hero = {
      tone: "success",
      icon: <CheckCircle2 />,
      title: t("home.heroReady"),
      hint: counts,
      actions: (
        <>
          <Button variant="outline" onClick={() => void startInstall()}>
            <Upload />
            {t("home.reapply")}
          </Button>
          <Button onClick={() => void launchGame()}>
            <Play />
            {t("install.launch")}
          </Button>
        </>
      )
    };
  }

  // ---------- getting started (always shown; done steps stay ticked) ----------
  const steps: { done: boolean; title: string; hint: string; action: ReactNode }[] = [
    {
      done: !!installation,
      title: t("setup.game"),
      hint: installation ? installation.root : t("setup.gameHint"),
      action: (
        <Button size="sm" variant="outline" onClick={() => void detect()}>
          {t("game.detect")}
        </Button>
      )
    },
    {
      done: tokenOk,
      title: t("setup.token"),
      hint: tokenOk
        ? t("token.connectedAs", { user: token?.username ?? "" })
        : token?.problem === "expired"
          ? t("token.expired")
          : t("setup.tokenHint"),
      action: (
        <Button size="sm" variant="outline" onClick={() => openTokenDialog(token?.problem === "expired" ? "expired" : "setup")}>
          <KeyRound />
          {t("setup.tokenAction")}
        </Button>
      )
    },
    ...(steam
      ? [
          {
            done: !!launch?.configured,
            title: t("setup.launch"),
            hint: launch?.configured ? t("launch.ok") : t("setup.launchHint"),
            action: (
              <Button size="sm" variant="outline" onClick={() => void applyLaunchOption()}>
                <Wrench />
                {t("setup.launchAction")}
              </Button>
            )
          }
        ]
      : []),
    {
      done: mods.length > 0,
      title: t("setup.mods"),
      hint: mods.length > 0 ? t("home.statEnabled", { n: enabled }) : t("home.heroEmptyHint"),
      action: tokenOk ? (
        <Button size="sm" variant="outline" onClick={() => void openSubscriptions()}>
          <BookmarkCheck />
          {t("subs.short")}
        </Button>
      ) : (
        <Button size="sm" variant="outline" onClick={openAddDialog}>
          <Plus />
          {t("mods.add")}
        </Button>
      )
    },
    ...(legacy
      ? [
          {
            done: false,
            title: t("setup.legacy"),
            hint: t("setup.legacyHint"),
            action: (
              <Button size="sm" variant="outline" onClick={openLegacyImport}>
                <Download />
                {t("legacy.import")}
              </Button>
            )
          }
        ]
      : [])
  ];
  const doneCount = steps.filter(s => s.done).length;
  const nextStep = steps.findIndex(s => !s.done);

  return (
    <ScrollPage
      icon={Home}
      title={t("nav.home")}
      subtitle={profile ? t("home.subtitle", { profile: profile.name }) : undefined}
      width="max-w-4xl"
    >
      {/* hero */}
      <section className="rounded-xl border bg-card p-5 shadow-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className={cn("flex size-12 shrink-0 items-center justify-center rounded-xl [&_svg]:size-6", TONE_BG[hero.tone])}>
            {hero.icon}
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-lg font-semibold tracking-tight">{hero.title}</div>
            <div className="text-sm text-muted-foreground">{hero.hint}</div>
          </div>
          {hero.actions && <div className="flex shrink-0 gap-2">{hero.actions}</div>}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-2 border-t pt-4 sm:grid-cols-2 xl:grid-cols-4">
          <Fact
            icon={<Gamepad2 />}
            label={t("home.game")}
            value={
              !installation
                ? t("home.gameMissing")
                : installed
                  ? `${t(`game.kind.${installation.kind}`)} · ${formatBytes(game?.status.modsPakSize ?? 0)}`
                  : `${t(`game.kind.${installation.kind}`)} · ${t("home.notInstalled")}`
            }
            warn={!installation}
            onClick={installation ? () => void revealPath(installation.root) : undefined}
          />
          <Fact
            icon={<KeyRound />}
            label={t("home.account")}
            value={tokenOk ? token?.username ?? "" : tokenChecking ? t("common.checking") : t(`token.problem.${token?.problem || "missing"}`)}
            warn={!tokenOk && !tokenChecking}
            onClick={tokenOk ? undefined : () => openTokenDialog(token?.problem === "expired" ? "expired" : "setup")}
          />
          <Fact
            icon={<Wrench />}
            label={t("launch.title")}
            value={!steam ? t("launch.unsupported") : launch?.configured ? t("launch.ok") : t("launch.missing")}
            warn={steam && !launch?.configured}
            onClick={steam && !launch?.configured ? () => void applyLaunchOption() : undefined}
          />
          <Fact
            icon={<Wifi />}
            label={t("home.netLabel")}
            value={netText}
            warn={!netRunning && !!modioNet && modioNet !== "ok"}
            onClick={() => navigate("/network")}
          />
        </div>
      </section>

      {/* getting started */}
      <section className="rounded-xl border bg-card p-2 shadow-xs">
        <div className="flex items-center gap-2 px-3 pt-2 pb-1">
          <span className="text-sm font-semibold">{t("setup.title")}</span>
          <span className="text-xs text-muted-foreground tabular-nums">
            {doneCount} / {steps.length}
          </span>
          <button
            type="button"
            onClick={() => navigate("/help")}
            className="ml-auto flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent/60 hover:text-foreground"
          >
            <LifeBuoy className="size-3.5" />
            {t("help.newHere")}
          </button>
        </div>
        {steps.map((s, i) => (
          <div
            key={i}
            className={cn("flex min-h-12 items-center gap-3 rounded-lg px-3 py-2", i === nextStep && "bg-primary/6 ring-1 ring-primary/25")}
          >
            {s.done ? (
              <CheckCircle2 className="size-5 shrink-0 text-success" />
            ) : i === nextStep ? (
              <span className="relative flex size-5 shrink-0 items-center justify-center">
                <span className="absolute size-3 animate-ping rounded-full bg-primary/50" />
                <Circle className="relative size-5 text-primary" />
              </span>
            ) : (
              <Circle className="size-5 shrink-0 text-muted-foreground/60" />
            )}
            <div className="min-w-0 flex-1">
              <div className={cn("flex items-center gap-2 truncate text-sm font-medium", s.done && "text-muted-foreground")}>
                {s.title}
                {i === nextStep && (
                  <span className="rounded bg-primary/12 px-1.5 text-[11px] leading-4.5 font-medium text-primary">{t("guide.next")}</span>
                )}
              </div>
              <div className="truncate text-xs text-muted-foreground" title={s.hint}>
                {s.hint}
              </div>
            </div>
            {!s.done && s.action}
          </div>
        ))}
      </section>

      {/* secondary actions */}
      <section className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => navigate("/browse")}>
          <Download />
          {t("nav.browse")}
        </Button>
        <Button size="sm" variant="outline" disabled={!tokenOk} onClick={() => void openSubscriptions()}>
          <BookmarkCheck />
          {t("subs.short")}
        </Button>
        <Button size="sm" variant="outline" onClick={() => navigate("/lint")}>
          <ScanSearch />
          {t("nav.lint")}
        </Button>
        <Button size="sm" variant="outline" disabled={!installation} onClick={() => installation && void revealPath(installation.root)}>
          <FolderOpen />
          {t("game.openFolder")}
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="text-destructive hover:text-destructive"
          disabled={!installed && !game?.status.directPaks?.length}
          onClick={() => void uninstallAll()}
        >
          <Trash2 />
          {t("uninstall.title")}
        </Button>
      </section>
    </ScrollPage>
  );
}

function Fact({
  icon,
  label,
  value,
  warn,
  onClick
}: {
  icon: ReactNode;
  label: string;
  value: string;
  warn?: boolean;
  onClick?: () => void;
}) {
  const body = (
    <>
      <span className="text-muted-foreground [&_svg]:size-4">{icon}</span>
      <span className="flex min-w-0 flex-col">
        <span className="text-xs text-muted-foreground">{label}</span>
        <span className={cn("truncate text-sm font-medium", warn && "text-warning")} title={value}>
          {value}
        </span>
      </span>
    </>
  );
  const cls = "flex min-w-0 items-center gap-3 rounded-lg px-2 py-1.5 text-left";
  return onClick ? (
    <button type="button" onClick={onClick} className={cn(cls, "cursor-pointer hover:bg-accent/60")}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}
