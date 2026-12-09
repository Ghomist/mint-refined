import { useEffect, useState } from "react";
import { CircleAlert, CircleCheck, Loader2, Play, ScanSearch, Square } from "lucide-react";
import ScrollPage from "@/components/app/ScrollPage";
import FormSection from "@/components/app/FormSection";
import { Tag } from "@/components/app/ListRow";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useT } from "@/i18n";
import { useApp } from "@/stores/app";
import { useMods } from "@/stores/mods";
import { backend, errorText, type LintDone } from "@/backend";
import { listen } from "@/platform/events";
import { message } from "@/lib/rockoon-ui/feedback";

/** Lints that need the game pak and take noticeably longer. */
const SLOW = new Set(["unmodified_game_assets"]);

export default function LintPage() {
  const t = useT();
  const all = useApp(s => s.lints);
  const disabled = useApp(s => s.settings?.disabledLints ?? []);
  const resolved = useMods(s => s.resolved);
  const [selected, setSelected] = useState<string[]>(() => all.filter(l => !SLOW.has(l)));
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<LintDone | null>(null);

  useEffect(() => {
    setSelected(all.filter(l => !SLOW.has(l) && !disabled.includes(l)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all.join()]);

  useEffect(() => {
    const offs = [
      listen<LintDone>("lint:done", r => {
        setRunning(false);
        setResult(r);
      }),
      listen<{ message: string }>("lint:error", e => {
        setRunning(false);
        message.error(t("lint.failed"), { description: e.message });
      })
    ];
    return () => offs.forEach(o => o());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const run = async () => {
    setRunning(true);
    setResult(null);
    try {
      await backend.runLints(selected);
    } catch (e) {
      setRunning(false);
      message.error(t("lint.failed"), { description: errorText(e) });
    }
  };

  const name = (url: string) => resolved[url]?.name ?? url.split(/[\\/#]/).filter(Boolean).pop() ?? url;

  return (
    <ScrollPage
      icon={ScanSearch}
      title={t("nav.lint")}
      subtitle={t("lint.subtitle")}
      actions={
        running ? (
          <Button size="sm" variant="outline" onClick={() => void backend.cancel()}>
            <Square />
            {t("common.cancel")}
          </Button>
        ) : (
          <Button size="sm" onClick={() => void run()} disabled={selected.length === 0}>
            <Play />
            {t("lint.run")}
          </Button>
        )
      }
    >
      <FormSection icon={ScanSearch} title={t("lint.choose")} description={t("lint.chooseDesc")}>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {all.map(id => (
            <label key={id} className="flex cursor-pointer items-start gap-2.5 text-sm">
              <Checkbox
                className="mt-0.5"
                checked={selected.includes(id)}
                onCheckedChange={v => setSelected(s => (v ? [...s, id] : s.filter(x => x !== id)))}
              />
              <span>
                {t(`lint.ids.${id}`)}
                {SLOW.has(id) && <span className="ml-1.5 text-xs text-muted-foreground">({t("lint.slow")})</span>}
              </span>
            </label>
          ))}
        </div>
      </FormSection>

      {running && (
        <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          {t("lint.running")}
        </div>
      )}

      {result && (
        <>
          {result.missing && result.missing.length > 0 && (
            <p className="text-xs text-warning">{t("lint.missing", { n: result.missing.length })}</p>
          )}
          {Object.entries(result.report).map(([id, value]) => (
            <LintResult key={id} id={id} value={value} name={name} />
          ))}
        </>
      )}
    </ScrollPage>
  );
}

function LintResult({ id, value, name }: { id: string; value: unknown; name: (u: string) => string }) {
  const t = useT();
  // Shapes: string[] (mods) | {mod: string[]|string} | {path: mods[]} (conflicting)
  const rows: { title: string; items: string[] }[] = [];
  if (Array.isArray(value)) {
    for (const u of value as string[]) rows.push({ title: name(u), items: [] });
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (id === "conflicting") rows.push({ title: k, items: (v as string[]).map(name) });
      else if (Array.isArray(v)) rows.push({ title: name(k), items: v as string[] });
      else if (typeof v === "string") rows.push({ title: name(k), items: [v] });
      else rows.push({ title: name(k), items: Object.entries(v as Record<string, string>).map(([p, s]) => `${p} (${s})`) });
    }
  }
  const ok = rows.length === 0;
  return (
    <FormSection
      icon={ok ? CircleCheck : CircleAlert}
      title={t(`lint.ids.${id}`)}
      description={ok ? t("lint.clean") : t(`lint.help.${id}`)}
      badge={!ok && <Tag className="border-warning/40 text-warning tabular-nums">{rows.length}</Tag>}
    >
      {!ok && (
        <div className="flex flex-col gap-2">
          {rows.slice(0, 200).map((r, i) => (
            <div key={i} className="text-sm">
              <div className="font-medium break-all">{r.title}</div>
              {r.items.length > 0 && (
                <ul className="mt-0.5 ml-4 list-disc text-xs text-muted-foreground">
                  {r.items.slice(0, 20).map((it, j) => (
                    <li key={j} className="font-mono break-all">
                      {it}
                    </li>
                  ))}
                  {r.items.length > 20 && <li>… +{r.items.length - 20}</li>}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}
    </FormSection>
  );
}
