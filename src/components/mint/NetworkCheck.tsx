import { useEffect } from "react";
import { CheckCircle2, Github, Globe, Loader2, RefreshCw, TriangleAlert, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n";
import type { NetResult } from "@/backend";
import { SLOW_MS, groupRows, runNetworkCheck, useNetwork, verdict, type NetGroup, type NetVerdict } from "@/stores/network";

export const VERDICT_STYLE: Record<NetVerdict, string> = {
  ok: "bg-success/12 text-success",
  slow: "bg-warning/14 text-warning",
  partial: "bg-warning/14 text-warning",
  down: "bg-destructive/12 text-destructive"
};

/** Results older than this are re-checked when the page opens. */
const STALE_MS = 60_000;

/** Probes mod.io and GitHub and explains what each one is used for. */
export default function NetworkCheck() {
  const t = useT();
  const results = useNetwork(s => s.results);
  const running = useNetwork(s => s.running);

  useEffect(() => {
    if (Date.now() - useNetwork.getState().at > STALE_MS) void runNetworkCheck();
  }, []);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <span className="flex-1 text-xs text-muted-foreground">{t("net.intro")}</span>
        <Button size="sm" variant="outline" onClick={() => void runNetworkCheck()} disabled={running}>
          {running ? <Loader2 className="animate-spin" /> : <RefreshCw />}
          {running ? t("net.running") : t("net.rerun")}
        </Button>
      </div>
      {(["modio", "github"] as NetGroup[]).map(g => (
        <GroupCard key={g} group={g} rows={groupRows(results, g)} running={running} />
      ))}
      <p className="text-xs leading-relaxed text-muted-foreground">{t("net.proxyNote")}</p>
    </div>
  );
}

function GroupCard({ group, rows, running }: { group: NetGroup; rows: NetResult[] | null; running: boolean }) {
  const t = useT();
  const v = verdict(rows);
  const Icon = group === "github" ? Github : Globe;
  return (
    <div className="rounded-lg border bg-background/50">
      <div className="flex items-start gap-3 p-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
          <Icon className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold">{t(`net.${group}.name`)}</span>
            {v && !running && (
              <span className={cn("rounded px-1.5 text-[11px] leading-4.5 font-medium", VERDICT_STYLE[v])}>
                {t(`net.verdict.${v}`)}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{t(`net.${group}.role`)}</p>
          {v && v !== "ok" && !running && (
            <p className="mt-1.5 text-xs leading-relaxed text-warning">{t(`net.${group}.impact.${v === "slow" ? "slow" : "down"}`)}</p>
          )}
        </div>
      </div>
      <div className="divide-y divide-border/50 border-t">
        {rows === null ? (
          <div className="flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" />
            {t("net.running")}
          </div>
        ) : (
          rows.map(r => (
            <div key={r.id} className="flex items-center gap-3 px-3 py-2 text-sm">
              {running ? (
                <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" />
              ) : r.ok && r.latencyMs <= SLOW_MS ? (
                <CheckCircle2 className="size-4 shrink-0 text-success" />
              ) : r.ok ? (
                <TriangleAlert className="size-4 shrink-0 text-warning" />
              ) : (
                <XCircle className="size-4 shrink-0 text-destructive" />
              )}
              <span className="w-28 shrink-0 truncate">{t(`net.target.${r.id}`)}</span>
              <span className="selectable min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground" title={r.error || r.host}>
                {r.host}
              </span>
              <span
                className={cn(
                  "shrink-0 text-xs tabular-nums",
                  !r.ok ? "text-destructive" : r.latencyMs > SLOW_MS ? "text-warning" : "text-muted-foreground"
                )}
                title={r.error || undefined}
              >
                {running ? "…" : r.ok ? `${r.latencyMs} ms` : t(`net.stage.${r.stage || "other"}`)}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
