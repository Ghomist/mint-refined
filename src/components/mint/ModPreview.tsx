import { useEffect, useState } from "react";
import { create } from "zustand";
import {
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileArchive,
  Globe,
  Languages,
  Link2,
  Loader2,
  PackageOpen,
  Plus,
  ThumbsUp,
  Users,
  X
} from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Tag } from "@/components/app/ListRow";
import { cn } from "@/lib/utils";
import { currentLang, useT } from "@/i18n";
import { backend, errorText, type ModDetail, type TranslateResult } from "@/backend";
import { message } from "@/lib/rockoon-ui/feedback";
import { useActiveProfile } from "@/stores/app";
import { useMods, isPure } from "@/stores/mods";
import { addMods } from "@/services/profile";
import { openUrl, revealPath } from "@/platform/shell";
import { formatBytes, formatCount, formatDate } from "@/lib/format";

export const APPROVAL_CLASS: Record<string, string> = {
  verified: "border-success/40 text-success",
  approved: "border-primary/40 text-primary",
  sandbox: "border-warning/40 text-warning"
};

const usePreview = create<{ url: string | null }>(() => ({ url: null }));
export const openModPreview = (url: string) => usePreview.setState({ url });
const closePreview = () => usePreview.setState({ url: null });

// Details are fetched once per session per url.
const cache = new Map<string, ModDetail>();
const slug = (url: string) => url.replace(/[#?].*$/, "");
// Translations, per url + target language, for the session.
const trCache = new Map<string, TranslateResult>();
const PROVIDER_NAME: Record<string, string> = { bing: "Bing", google: "Google" };
/** Detected source language already matches the target (e.g. "zh-Hans" vs "zh-CN"). */
const sameLang = (detected: string, target: string) =>
  !!detected && detected.toLowerCase().split("-")[0] === target.toLowerCase().split("-")[0];

export default function ModPreview() {
  const url = usePreview(s => s.url);
  return (
    <Dialog open={!!url} onOpenChange={o => !o && closePreview()}>
      <DialogContent
        showCloseButton={false}
        className="flex h-[min(46rem,calc(100dvh-3rem))] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl"
      >
        {url && <Body key={url} url={url} />}
      </DialogContent>
    </Dialog>
  );
}

function Body({ url }: { url: string }) {
  const t = useT();
  const profile = useActiveProfile();
  const resolved = useMods(s => s.resolved[url]);
  const inspection = useMods(s => s.inspections[url]);
  const [d, setD] = useState<ModDetail | null>(cache.get(url) ?? null);
  const [error, setError] = useState("");
  const [shot, setShot] = useState(0);
  const trKey = `${url}|${currentLang()}`;
  const [tr, setTr] = useState<TranslateResult | null>(trCache.get(trKey) ?? null);
  const [showTr, setShowTr] = useState(false);
  const [translating, setTranslating] = useState(false);

  useEffect(() => {
    if (cache.has(url)) return;
    let alive = true;
    backend
      .modDetail(url)
      .then(r => {
        cache.set(url, r);
        if (alive) setD(r);
      })
      .catch(e => alive && setError(errorText(e)));
    return () => {
      alive = false;
    };
  }, [url]);

  const name = d?.name || resolved?.name || slug(url).split(/[\\/]/).pop() || url;
  const inProfile = (profile?.mods ?? []).some(m => slug(m.url) === slug(url));
  const local = d ? d.provider !== "modio" : resolved ? resolved.provider !== "modio" : false;
  const lang = currentLang();
  const author = d?.author || resolved?.author || "";
  const logo = d?.logo || resolved?.logo || "";
  const shots = d ? [d.logo, ...(d.images ?? [])].filter(Boolean) : [];
  const cur = shots.length ? Math.min(shot, shots.length - 1) : 0;
  // mod.io tags mix game versions ("1.39"), the approval category and real tags.
  const tags = (d?.tags ?? []).filter(x => !/^\d+(\.\d+)+$/.test(x) && x.toLowerCase() !== d?.approval?.toLowerCase());
  const gameVersions = (d?.tags ?? []).filter(x => /^\d+(\.\d+)+$/.test(x));
  const descText = d ? d.description?.trim() || d.summary || "" : "";
  const changelog = d?.changelog?.trim() ?? "";
  const translated = showTr && tr ? { desc: tr.texts[0] || descText, changelog: tr.texts[1] || changelog } : null;

  const toggleTranslate = async () => {
    if (showTr) return setShowTr(false);
    if (tr) return setShowTr(true);
    setTranslating(true);
    try {
      const r = await backend.translate([descText, changelog], lang);
      if (sameLang(r.detected, lang)) {
        message.info(t("preview.sameLang"));
        return;
      }
      trCache.set(trKey, r);
      setTr(r);
      setShowTr(true);
    } catch (e) {
      message.error(t("preview.translateFailed"), { description: errorText(e) });
    } finally {
      setTranslating(false);
    }
  };

  return (
    <>
      {/* header: stays put while the body scrolls */}
      <header className="flex shrink-0 items-center gap-4 border-b bg-muted/30 px-5 py-4">
        <span className="flex aspect-video w-28 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted text-muted-foreground [&_svg]:size-6">
          {logo ? (
            <img src={logo} alt="" className="size-full object-cover" draggable={false} />
          ) : resolved?.provider === "file" ? (
            <FileArchive />
          ) : resolved?.provider === "http" ? (
            <Globe />
          ) : (
            <PackageOpen />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <DialogTitle className="truncate text-lg leading-tight" title={name}>
            {name}
          </DialogTitle>
          <DialogDescription className="mt-1.5 flex min-w-0 items-center gap-2 text-xs">
            {d?.approval && <Tag className={APPROVAL_CLASS[d.approval]}>{t(`approval.${d.approval}`)}</Tag>}
            {author && <span className="truncate">{author}</span>}
            {d?.version && (
              <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground/80">{d.version}</span>
            )}
          </DialogDescription>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {d?.profileUrl && (
            <Button size="sm" variant="outline" onClick={() => void openUrl(d.profileUrl)}>
              <ExternalLink />
              {t("preview.openPage")}
            </Button>
          )}
          {!local &&
            (inProfile ? (
              <span className="flex h-8 items-center gap-1.5 rounded-md bg-success/10 px-3 text-sm font-medium text-success">
                <Check className="size-4" />
                {t("preview.inProfile")}
              </span>
            ) : (
              <Button size="sm" onClick={() => void addMods([url])}>
                <Plus />
                {t("preview.add")}
              </Button>
            ))}
          <DialogClose asChild>
            <Button size="icon" variant="ghost" className="size-8 text-muted-foreground" aria-label={t("common.close")}>
              <X />
            </Button>
          </DialogClose>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {!d && !error && (
          <div className="flex h-40 items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            {t("preview.loading")}
          </div>
        )}
        {error && !local && <div className="m-5 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}

        {/* local / http mods: file info + kernel verdict */}
        {local && (d || resolved) && (
          <div className="flex flex-col gap-4 p-5">
            <InfoCard>
              {(d?.localPath || resolved?.localPath) && (
                <InfoRow label={t("preview.file")}>
                  <button
                    type="button"
                    className="max-w-full truncate text-left font-mono text-xs hover:underline"
                    title={d?.localPath || resolved?.localPath}
                    onClick={() => void revealPath(d?.localPath || resolved?.localPath || "")}
                  >
                    {d?.localPath || resolved?.localPath}
                  </button>
                </InfoRow>
              )}
              {!!(d?.fileSize || resolved?.size) && <InfoRow label={t("preview.size")}>{formatBytes(d?.fileSize || resolved?.size || 0)}</InfoRow>}
              {inspection && !inspection.error && (
                <>
                  <InfoRow label={t("preview.kind")}>{isPure(inspection) ? t("preview.pure") : t("preview.needsIntegration")}</InfoRow>
                  <InfoRow label={t("preview.files")}>{inspection.fileCount}</InfoRow>
                </>
              )}
            </InfoCard>
            {inspection?.samplePaths?.length ? (
              <pre className="max-h-64 overflow-auto rounded-lg border bg-muted/40 p-3 font-mono text-[11px] leading-relaxed text-muted-foreground">
                {inspection.samplePaths.join("\n")}
              </pre>
            ) : null}
          </div>
        )}

        {d && !local && (
          <div className="grid gap-6 p-5 md:grid-cols-[minmax(0,1fr)_14rem]">
            {/* main column */}
            <div className="flex min-w-0 flex-col gap-6">
              {shots.length > 0 && (
                <div className="flex flex-col gap-2">
                  <div className="group relative overflow-hidden rounded-xl border bg-muted">
                    {/* blurred copy fills the letterbox so any aspect ratio looks intentional */}
                    <img src={shots[cur]} alt="" aria-hidden className="absolute inset-0 size-full scale-110 object-cover opacity-40 blur-2xl" draggable={false} />
                    <img src={shots[cur]} alt="" className="relative aspect-video w-full object-contain" draggable={false} />
                    {shots.length > 1 && (
                      <>
                        <GalleryArrow side="left" onClick={() => setShot((cur - 1 + shots.length) % shots.length)} />
                        <GalleryArrow side="right" onClick={() => setShot((cur + 1) % shots.length)} />
                        <span className="absolute right-2 bottom-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] text-white tabular-nums">
                          {cur + 1} / {shots.length}
                        </span>
                      </>
                    )}
                  </div>
                  {shots.length > 1 && (
                    <div className="flex gap-1.5 overflow-x-auto pb-1">
                      {shots.map((g, i) => (
                        <button
                          key={g + i}
                          type="button"
                          onClick={() => setShot(i)}
                          className={cn(
                            // border, not ring: the row scrolls horizontally and would clip an outer ring
                            "shrink-0 cursor-pointer overflow-hidden rounded-md border-2 transition",
                            i === cur ? "border-primary" : "border-transparent opacity-60 hover:opacity-100"
                          )}
                        >
                          <img src={g} alt="" className="aspect-video h-12 object-cover" loading="lazy" draggable={false} />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <Section
                title={t("preview.description")}
                actions={
                  descText || changelog ? (
                    <Button
                      size="sm"
                      variant={showTr ? "secondary" : "ghost"}
                      className={cn("h-7 gap-1.5 px-2 text-xs", showTr ? "text-primary" : "text-muted-foreground hover:text-foreground")}
                      onClick={() => void toggleTranslate()}
                      disabled={translating}
                    >
                      {translating ? <Loader2 className="animate-spin" /> : <Languages />}
                      {translating ? t("preview.translating") : showTr ? t("preview.showOriginal") : t("preview.translate")}
                    </Button>
                  ) : null
                }
              >
                {translated && (
                  <div className="flex items-center gap-1.5 rounded-md bg-primary/8 px-2.5 py-1.5 text-xs text-primary">
                    <Languages className="size-3.5 shrink-0" />
                    {t("preview.translatedBy", { p: PROVIDER_NAME[tr!.provider] ?? tr!.provider })}
                  </div>
                )}
                <p className="text-[13.5px] leading-7 break-words whitespace-pre-line text-foreground/90 select-text">
                  {translated?.desc || descText || <span className="text-muted-foreground">{t("preview.noDescription")}</span>}
                </p>
              </Section>

              {changelog && (
                <Section title={t("preview.changelog")}>
                  <p className="rounded-lg border-l-2 border-primary/40 bg-muted/50 px-3 py-2.5 text-xs leading-6 break-words whitespace-pre-line text-muted-foreground select-text">
                    {translated?.changelog || changelog}
                  </p>
                </Section>
              )}
            </div>

            {/* side column */}
            <aside className="flex min-w-0 flex-col gap-5 md:sticky md:top-5 md:self-start">
              <InfoCard>
                <InfoRow icon={<Download />} label={t("preview.downloads")}>
                  {formatCount(d.downloads)}
                </InfoRow>
                <InfoRow icon={<Users />} label={t("preview.subscribers")}>
                  {formatCount(d.subscribers)}
                </InfoRow>
                <InfoRow icon={<ThumbsUp />} label={t("preview.rating")}>
                  {d.ratingPct ? `${d.ratingPct}%` : "—"}
                </InfoRow>
                <InfoRow icon={<CalendarClock />} label={t("preview.updated")}>
                  {d.updated ? formatDate(d.updated, lang) : "—"}
                </InfoRow>
              </InfoCard>

              {(d.version || d.fileSize > 0) && (
                <SideBlock title={t("preview.file")}>
                  <InfoCard>
                    {d.version && <InfoRow label={t("preview.version")}><span className="font-mono">{d.version}</span></InfoRow>}
                    {d.fileSize > 0 && <InfoRow label={t("preview.size")}>{formatBytes(d.fileSize)}</InfoRow>}
                    {d.fileDate > 0 && <InfoRow label={t("preview.released")}>{formatDate(d.fileDate, lang)}</InfoRow>}
                  </InfoCard>
                </SideBlock>
              )}

              {gameVersions.length > 0 && (
                <SideBlock title={t("preview.gameVersions")}>
                  <Chips items={gameVersions} mono />
                </SideBlock>
              )}

              {tags.length > 0 && (
                <SideBlock title={t("preview.tags")}>
                  <Chips items={tags} />
                </SideBlock>
              )}

              {d.deps?.length ? (
                <SideBlock title={t("preview.deps")}>
                  <div className="flex flex-col gap-1">
                    {d.deps.map(dep => (
                      <button
                        key={dep.url}
                        type="button"
                        onClick={() => openModPreview(dep.url)}
                        className="flex cursor-pointer items-center gap-2 rounded-md border bg-background px-2.5 py-1.5 text-left text-xs transition-colors hover:border-primary/40 hover:bg-accent/60"
                      >
                        <Link2 className="size-3.5 shrink-0 text-muted-foreground" />
                        <span className="min-w-0 flex-1 truncate">{dep.name}</span>
                        <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
                      </button>
                    ))}
                  </div>
                </SideBlock>
              ) : null}
            </aside>
          </div>
        )}
      </div>
    </>
  );
}

function GalleryArrow({ side, onClick }: { side: "left" | "right"; onClick: () => void }) {
  const Icon = side === "left" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "absolute top-1/2 flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/45 text-white opacity-0 transition-opacity group-hover:opacity-100 hover:bg-black/65",
        side === "left" ? "left-2" : "right-2"
      )}
    >
      <Icon className="size-4" />
    </button>
  );
}

function Section({ title, actions, children }: { title: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex min-h-7 items-center gap-2">
        <h3 className="flex-1 text-sm font-semibold">{title}</h3>
        {actions}
      </div>
      {children}
    </section>
  );
}

function SideBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h4 className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">{title}</h4>
      {children}
    </section>
  );
}

function InfoCard({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-col divide-y divide-border/60 rounded-lg border bg-muted/20 text-sm">{children}</div>;
}

function InfoRow({ icon, label, children }: { icon?: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-2 px-3 py-2">
      <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground [&_svg]:size-3.5">
        {icon}
        {label}
      </span>
      <span className="ml-auto min-w-0 truncate text-right font-medium tabular-nums">{children}</span>
    </div>
  );
}

function Chips({ items, mono }: { items: string[]; mono?: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map(x => (
        <span key={x} className={cn("rounded-md border bg-background px-2 py-0.5 text-xs text-muted-foreground", mono && "font-mono")}>
          {x}
        </span>
      ))}
    </div>
  );
}
