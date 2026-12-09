import { useEffect, useState } from "react";
import { create } from "zustand";
import {
  Check,
  Download,
  ExternalLink,
  FileArchive,
  Globe,
  Loader2,
  PackageOpen,
  Plus,
  ThumbsUp,
  Users
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Tag } from "@/components/app/ListRow";
import { cn } from "@/lib/utils";
import { currentLang, useT } from "@/i18n";
import { backend, errorText, type ModDetail } from "@/backend";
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

export default function ModPreview() {
  const url = usePreview(s => s.url);
  return (
    <Dialog open={!!url} onOpenChange={o => !o && closePreview()}>
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-3xl [&>[data-slot=dialog-close]]:rounded-full [&>[data-slot=dialog-close]]:bg-background/85 [&>[data-slot=dialog-close]]:p-1 [&>[data-slot=dialog-close]]:opacity-100">{url && <Body key={url} url={url} />}</DialogContent>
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
  const gallery = d ? [d.logo, ...(d.images ?? [])].filter(Boolean) : resolved?.logo ? [resolved.logo] : [];
  const local = d ? d.provider !== "modio" : resolved ? resolved.provider !== "modio" : false;
  const lang = currentLang();

  return (
    <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        {/* media */}
        {gallery.length > 0 ? (
          <div className="bg-muted">
            <img src={gallery[Math.min(shot, gallery.length - 1)]} alt="" className="aspect-video max-h-[min(22rem,42dvh)] w-full object-cover" draggable={false} />
            {gallery.length > 1 && (
              <div className="flex gap-1.5 overflow-x-auto px-3 py-2">
                {gallery.map((g, i) => (
                  <button
                    key={g + i}
                    type="button"
                    onClick={() => setShot(i)}
                    className={cn(
                      "shrink-0 overflow-hidden rounded-md border-2 transition-opacity",
                      i === shot ? "border-primary" : "border-transparent opacity-70 hover:opacity-100"
                    )}
                  >
                    <img src={g} alt="" className="h-11 w-20 object-cover" loading="lazy" draggable={false} />
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="flex h-28 items-center justify-center bg-muted text-muted-foreground [&_svg]:size-8">
            {resolved?.provider === "file" ? <FileArchive /> : resolved?.provider === "http" ? <Globe /> : <PackageOpen />}
          </div>
        )}

        <div className="flex flex-col gap-4 p-6">
          {/* title */}
          <div className="flex flex-wrap items-start gap-3">
            <div className="min-w-0 flex-1">
              <DialogTitle className="text-xl leading-tight">{name}</DialogTitle>
              <DialogDescription className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                {d?.approval && <Tag className={APPROVAL_CLASS[d.approval]}>{t(`approval.${d.approval}`)}</Tag>}
                {(d?.author || resolved?.author) && <span>{d?.author || resolved?.author}</span>}
                {d?.version && <span className="font-mono">· {d.version}</span>}
              </DialogDescription>
            </div>
            <div className="flex shrink-0 gap-2">
              {d?.profileUrl && (
                <Button variant="outline" onClick={() => void openUrl(d.profileUrl)}>
                  <ExternalLink />
                  {t("preview.openPage")}
                </Button>
              )}
              {!local &&
                (inProfile ? (
                  <Button variant="ghost" disabled className="text-success">
                    <Check />
                    {t("preview.inProfile")}
                  </Button>
                ) : (
                  <Button onClick={() => void addMods([url])}>
                    <Plus />
                    {t("preview.add")}
                  </Button>
                ))}
            </div>
          </div>

          {/* stats */}
          {d && !local && (
            <div className="grid grid-cols-2 gap-3 rounded-lg border p-3 text-sm sm:grid-cols-4">
              <Stat icon={<Download />} label={t("preview.downloads")} value={formatCount(d.downloads)} />
              <Stat icon={<Users />} label={t("preview.subscribers")} value={formatCount(d.subscribers)} />
              <Stat icon={<ThumbsUp />} label={t("preview.rating")} value={d.ratingPct ? `${d.ratingPct}%` : "—"} />
              <Stat label={t("preview.updated")} value={d.updated ? formatDate(d.updated, lang) : "—"} />
            </div>
          )}

          {!d && !error && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              {t("preview.loading")}
            </div>
          )}
          {error && !local && <div className="text-sm text-destructive">{error}</div>}

          {/* local / http mods: file info + kernel verdict */}
          {local && (
            <div className="flex flex-col gap-2 text-sm">
              {(d?.localPath || resolved?.localPath) && (
                <Row label={t("preview.file")}>
                  <button
                    type="button"
                    className="truncate text-left font-mono text-xs hover:underline"
                    onClick={() => void revealPath(d?.localPath || resolved?.localPath || "")}
                  >
                    {d?.localPath || resolved?.localPath}
                  </button>
                </Row>
              )}
              {!!(d?.fileSize || resolved?.size) && <Row label={t("preview.size")}>{formatBytes(d?.fileSize || resolved?.size || 0)}</Row>}
              {inspection && !inspection.error && (
                <>
                  <Row label={t("preview.kind")}>{isPure(inspection) ? t("preview.pure") : t("preview.needsIntegration")}</Row>
                  <Row label={t("preview.files")}>{inspection.fileCount}</Row>
                  {inspection.samplePaths?.length ? (
                    <pre className="max-h-40 overflow-auto rounded-md bg-muted p-2 font-mono text-[11px] leading-relaxed text-muted-foreground">
                      {inspection.samplePaths.join("\n")}
                    </pre>
                  ) : null}
                </>
              )}
            </div>
          )}

          {/* tags */}
          {d?.tags?.length ? (
            <div className="flex flex-wrap gap-1.5">
              {d.tags.map(tag => (
                <span key={tag} className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                  {tag}
                </span>
              ))}
            </div>
          ) : null}

          {/* description */}
          {d && !local && (
            <Section title={t("preview.description")}>
              <p className="text-sm leading-relaxed whitespace-pre-line text-foreground/90 select-text">
                {d.description?.trim() || d.summary || t("preview.noDescription")}
              </p>
            </Section>
          )}

          {/* latest file */}
          {d && !local && (d.version || d.changelog) && (
            <Section title={t("preview.file")}>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                {d.version && <span className="font-mono">{d.version}</span>}
                {d.fileSize > 0 && <span>{formatBytes(d.fileSize)}</span>}
                {d.fileDate > 0 && <span>{formatDate(d.fileDate, lang)}</span>}
              </div>
              {d.changelog?.trim() && (
                <p className="mt-2 rounded-md bg-muted p-3 text-xs leading-relaxed whitespace-pre-line text-muted-foreground select-text">
                  {d.changelog.trim()}
                </p>
              )}
            </Section>
          )}

          {/* dependencies */}
          {d?.deps?.length ? (
            <Section title={t("preview.deps")}>
              <div className="flex flex-wrap gap-2">
                {d.deps.map(dep => (
                  <Button key={dep.url} size="sm" variant="outline" onClick={() => openModPreview(dep.url)}>
                    {dep.name}
                  </Button>
                ))}
              </div>
            </Section>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function Stat({ icon, label, value }: { icon?: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col">
      <span className="flex items-center gap-1 text-xs text-muted-foreground [&_svg]:size-3">
        {icon}
        {label}
      </span>
      <span className="truncate font-medium tabular-nums">{value}</span>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 items-baseline gap-3">
      <span className="w-20 shrink-0 text-xs text-muted-foreground">{label}</span>
      <span className="min-w-0 flex-1 truncate">{children}</span>
    </div>
  );
}
