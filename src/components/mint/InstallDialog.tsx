import { CheckCircle2, CircleAlert, KeyRound, Loader2, Play, RotateCcw } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useT } from "@/i18n";
import { useInstall } from "@/stores/install";
import { useMods } from "@/stores/mods";
import { cancelInstall, startInstall } from "@/services/install";
import { openTokenDialog } from "@/services/token";
import { formatBytes } from "@/lib/format";
import { launchGame } from "@/services/game";

export default function InstallDialog() {
  const t = useT();
  const open = useInstall(s => s.open);
  const running = useInstall(s => s.running);
  const progress = useInstall(s => s.progress);
  const failure = useInstall(s => s.failure);
  const done = useInstall(s => s.done);
  const failedName = useMods(s => (failure?.modUrl ? s.resolved[failure.modUrl]?.name : undefined));

  const close = () => !running && useInstall.setState({ open: false });
  const pct = Math.round((progress?.ratio ?? 0) * 100);

  let detail = "";
  if (progress) {
    switch (progress.stage) {
      case "download":
        detail = `${progress.modName ?? ""} · ${formatBytes(progress.bytes ?? 0)}${
          progress.size ? ` / ${formatBytes(progress.size)}` : ""
        }`;
        break;
      case "integrate":
        detail = progress.total ? `${progress.current} / ${progress.total}` : "";
        break;
      case "direct":
        detail = progress.modName ?? "";
        break;
    }
  }

  return (
    <Dialog open={open} onOpenChange={o => !o && close()}>
      <DialogContent className="sm:max-w-md" showCloseButton={!running} onInteractOutside={e => running && e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {running && <Loader2 className="size-4 animate-spin text-primary" />}
            {!running && done && <CheckCircle2 className="size-4 text-success" />}
            {!running && failure && <CircleAlert className="size-4 text-destructive" />}
            {running ? t("install.running") : done ? t("install.doneTitle") : t("install.failedTitle")}
          </DialogTitle>
          <DialogDescription>
            {running
              ? t(`install.stage.${progress?.stage ?? "resolve"}`)
              : done
                ? t("install.doneDesc", { n: done.integrated, d: done.directPaks?.length ?? 0 })
                : failedName
                  ? t("install.failedMod", { name: failedName })
                  : t("install.failedDesc")}
          </DialogDescription>
        </DialogHeader>

        {running && (
          <div className="flex flex-col gap-2">
            <Progress value={pct} />
            <div className="flex justify-between text-xs text-muted-foreground">
              <span className="truncate">{detail}</span>
              <span className="tabular-nums">{pct}%</span>
            </div>
          </div>
        )}

        {!running && failure && (
          <pre className="selectable max-h-48 overflow-auto rounded-lg border bg-muted/50 p-3 font-mono text-xs whitespace-pre-wrap text-muted-foreground">
            {failure.message}
          </pre>
        )}

        <DialogFooter>
          {running && (
            <Button variant="outline" onClick={cancelInstall}>
              {t("common.cancel")}
            </Button>
          )}
          {!running && failure?.authError && (
            <Button
              variant="outline"
              onClick={() => {
                useInstall.setState({ open: false });
                openTokenDialog("expired");
              }}
            >
              <KeyRound />
              {t("token.fix")}
            </Button>
          )}
          {!running && failure && (
            <Button onClick={() => void startInstall()}>
              <RotateCcw />
              {t("common.retry")}
            </Button>
          )}
          {!running && done && (
            <>
              <Button variant="ghost" onClick={close}>
                {t("common.close")}
              </Button>
              <Button
                onClick={() => {
                  void launchGame();
                  close();
                }}
              >
                <Play />
                {t("install.launch")}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
