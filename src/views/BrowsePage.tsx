import { useCallback, useEffect, useRef, useState, type UIEvent } from "react";
import { Check, Compass, Download, KeyRound, Loader2, Plus } from "lucide-react";
import ListPage from "@/components/app/ListPage";
import { EmptyState, Tag } from "@/components/app/ListRow";
import { ToolbarSearch } from "@/components/app/Toolbar";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useT } from "@/i18n";
import { useActiveProfile, useApp } from "@/stores/app";
import { backend, errorText, type SearchHit } from "@/backend";
import { addMods } from "@/services/profile";
import { openTokenDialog } from "@/services/token";
import { APPROVAL_CLASS, openModPreview } from "@/components/mint/ModPreview";
import { formatCount } from "@/lib/format";
import { message } from "@/lib/rockoon-ui/feedback";

const SORTS = ["-popular", "-downloads_total", "-date_updated", "-rating"] as const;
type Sort = (typeof SORTS)[number];
const SORT_KEY: Record<Sort, string> = {
  "-popular": "popular",
  "-downloads_total": "downloads",
  "-date_updated": "updated",
  "-rating": "rating"
};

const slug = (url: string) => url.replace(/[#?].*$/, "");

export default function BrowsePage() {
  const t = useT();
  const tokenOk = useApp(s => !!s.token?.valid);
  const profile = useActiveProfile();
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("-popular");
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState("");
  const [more, setMore] = useState(false);
  const gen = useRef(0);

  useEffect(() => {
    if (!tokenOk) return;
    const id = ++gen.current;
    const timer = setTimeout(
      () => {
        setError("");
        setHits(null);
        backend
          .search(q, sort, 0)
          .then(r => {
            if (id !== gen.current) return;
            setHits(r.hits ?? []);
            setTotal(r.total);
          })
          .catch(e => id === gen.current && setError(errorText(e)));
      },
      q ? 400 : 0
    );
    return () => clearTimeout(timer);
  }, [q, sort, tokenOk]);

  const loadMore = useCallback(() => {
    if (!hits || more || hits.length >= total) return;
    const id = gen.current;
    setMore(true);
    backend
      .search(q, sort, hits.length)
      .then(r => {
        if (id !== gen.current) return;
        setHits(prev => {
          const seen = new Set((prev ?? []).map(h => h.url));
          return [...(prev ?? []), ...(r.hits ?? []).filter(h => !seen.has(h.url))];
        });
        setTotal(r.total);
      })
      .catch(e => message.error(t("browse.failed"), { description: errorText(e) }))
      .finally(() => setMore(false));
  }, [hits, more, total, q, sort, t]);

  const onScroll = (e: UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 400) loadMore();
  };

  const inProfile = new Set((profile?.mods ?? []).map(m => slug(m.url)));

  if (!tokenOk)
    return (
      <ListPage
        icon={Download}
        title={t("nav.browse")}
        empty={
          <EmptyState
            icon={<KeyRound />}
            title={t("browse.needToken")}
            hint={t("setup.tokenHint")}
            action={
              <Button size="sm" onClick={() => openTokenDialog()}>
                <KeyRound />
                {t("setup.tokenAction")}
              </Button>
            }
          />
        }
      />
    );

  return (
    <ListPage
      icon={Download}
      title={t("nav.browse")}
      subtitle={hits ? t("browse.results", { n: formatCount(total) }) : undefined}
      loading={hits === null && !error}
      layout="grid"
      onScroll={onScroll}
      footer={
        hits && hits.length < total ? (
          <div className="flex justify-center pb-6">
            <Button size="sm" variant="ghost" disabled={more} onClick={loadMore}>
              {more && <Loader2 className="animate-spin" />}
              {t("browse.loadMore")}
            </Button>
          </div>
        ) : null
      }
      empty={
        error ? (
          <EmptyState title={t("browse.failed")} hint={error} />
        ) : hits?.length === 0 ? (
          <EmptyState
            title={t("common.noResults")}
            action={
              <Button size="sm" variant="outline" onClick={() => setQ("")}>
                {t("common.clearSearch")}
              </Button>
            }
          />
        ) : (
          false
        )
      }
      actions={
        <>
          <ToolbarSearch value={q} onChange={setQ} placeholder={t("browse.search")} className="w-64" />
          <Select value={sort} onValueChange={v => setSort(v as Sort)}>
            <SelectTrigger size="sm" className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SORTS.map(s => (
                <SelectItem key={s} value={s}>
                  {t(`browse.sort.${SORT_KEY[s]}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </>
      }
    >
      {hits?.map(h => (
        <ModCard key={h.url} hit={h} added={inProfile.has(slug(h.url))} />
      ))}
    </ListPage>
  );
}

function ModCard({ hit: h, added }: { hit: SearchHit; added: boolean }) {
  const t = useT();
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => openModPreview(h.url)}
      onKeyDown={e => {
        if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          openModPreview(h.url);
        }
      }}
      className="group flex cursor-pointer flex-col overflow-hidden rounded-xl border bg-card text-left shadow-xs transition-[border-color,box-shadow] outline-none hover:border-primary/40 hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <div className="relative aspect-video overflow-hidden bg-muted">
        {h.logo ? (
          <img
            src={h.logo}
            alt=""
            loading="lazy"
            draggable={false}
            className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex size-full items-center justify-center text-muted-foreground [&_svg]:size-8">
            <Compass />
          </div>
        )}
        <Tag className={`absolute top-2 left-2 bg-background/95 ${APPROVAL_CLASS[h.approval] ?? ""}`}>
          {t(`approval.${h.approval}`)}
        </Tag>
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <div className="truncate text-sm font-semibold" title={h.name}>
          {h.name}
        </div>
        <p className="line-clamp-2 min-h-[2lh] text-xs text-muted-foreground">{h.summary}</p>
        <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
          <span className="flex shrink-0 items-center gap-1 tabular-nums">
            <Download className="size-3" />
            {formatCount(h.downloads)}
          </span>
          <span className="min-w-0 flex-1 truncate">{h.author}</span>
          {added ? (
            // same h-7 as the add button, so both card states line up
            <span className="flex h-7 shrink-0 items-center gap-1 rounded-md bg-success/10 px-2 font-medium text-success">
              <Check className="size-3.5" />
              {t("browse.added")}
            </span>
          ) : (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  size="icon"
                  variant="outline"
                  className="size-7 shrink-0"
                  aria-label={t("browse.add")}
                  onClick={e => {
                    e.stopPropagation();
                    void addMods([h.url]);
                  }}
                >
                  <Plus />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{t("browse.add")}</TooltipContent>
            </Tooltip>
          )}
        </div>
      </div>
    </div>
  );
}
