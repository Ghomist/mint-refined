import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { restrictToVerticalAxis } from "@/lib/dnd";
import { BookmarkCheck, Boxes, FileUp, Filter, Info, KeyRound, Plus, RefreshCw, ScanSearch, Upload } from "lucide-react";
import { NoticeDot } from "@/components/app/AppSidebar";
import ListPage from "@/components/app/ListPage";
import { EmptyState } from "@/components/app/ListRow";
import { IconAction, ToolbarDivider, ToolbarSearch } from "@/components/app/Toolbar";
import { Button } from "@/components/ui/button";
import ModRow from "@/components/mint/ModRow";
import { openAddDialog } from "@/components/mint/AddModsDialog";
import { openSubscriptions } from "@/services/subscriptions";
import { useT } from "@/i18n";
import { useActiveProfile, useApp } from "@/stores/app";
import { inspectMods, resolveMods, useMods } from "@/stores/mods";
import { useInstall } from "@/stores/install";
import { addLocalMods, reorderMods } from "@/services/profile";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { startInstall } from "@/services/install";
import { openTokenDialog } from "@/services/token";
import { backend, errorText } from "@/backend";
import { message } from "@/lib/rockoon-ui/feedback";

export default function ModsPage() {
  const t = useT();
  const profile = useActiveProfile();
  const resolved = useMods(s => s.resolved);
  const inspections = useMods(s => s.inspections);
  const resolving = useMods(s => s.resolving);
  const checking = useMods(s => s.checkingUpdates);
  const dirty = useApp(s => s.game?.dirty ?? false);
  const hasToken = useApp(s => !!s.settings?.hasToken);
  const running = useInstall(s => s.running);
  const [q, setQ] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const navigate = useNavigate();

  const mods = profile?.mods ?? [];
  const urlsKey = mods.map(m => m.url).join("\n");

  // Resolve (cache first, then online for unknown mods) and inspect downloaded ones.
  useEffect(() => {
    const urls = urlsKey ? urlsKey.split("\n") : [];
    void resolveMods(urls).then(() => inspectMods(urls).catch(() => undefined));
  }, [urlsKey]);

  // mod.io tags present in this profile, most common first.
  const tagStats = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of mods) for (const tag of resolved[m.url]?.tags ?? []) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [mods, resolved]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return mods.filter(m => {
      const r = resolved[m.url];
      if (s && !(r?.name ?? m.url).toLowerCase().includes(s) && !m.url.toLowerCase().includes(s)) return false;
      // Any of the selected tags matches.
      if (tags.length && !tags.some(tag => r?.tags?.includes(tag))) return false;
      return true;
    });
  }, [mods, q, tags, resolved]);
  const filtering = !!q.trim() || tags.length > 0;

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const urls = mods.map(m => m.url);
    reorderMods(arrayMove(urls, urls.indexOf(String(e.active.id)), urls.indexOf(String(e.over.id))));
  };

  const checkUpdates = async () => {
    if (!hasToken) return openTokenDialog();
    useMods.setState({ checkingUpdates: true });
    try {
      const n = await backend.checkModUpdates();
      await resolveMods(mods.map(m => m.url), true);
      message.success(n ? t("mods.updatesRefreshed", { n }) : t("mods.upToDate"));
    } catch (e) {
      message.error(t("mods.updateCheckFailed"), { description: errorText(e) });
    } finally {
      useMods.setState({ checkingUpdates: false });
    }
  };

  const enabled = mods.filter(m => m.enabled).length;
  const authProblem = mods.some(m => resolved[m.url]?.authError);
  const needsApply = dirty && mods.length > 0 && !running;

  return (
    <ListPage
      icon={Boxes}
      title={t("nav.mods")}
      subtitle={
        <span className="tabular-nums">
          {t("mods.subtitle", { n: mods.length, e: enabled })}
        </span>
      }
      loading={!profile}
      banner={
        needsApply && (
          <div className="flex items-center gap-3 border-b bg-warning/10 px-5 py-2 text-sm">
            <Info className="size-4 shrink-0 text-warning" />
            <span className="min-w-0 flex-1">{t("mods.applyHint")}</span>
            <Button size="sm" variant="outline" onClick={() => void startInstall()}>
              <Upload />
              {t("install.apply")}
            </Button>
          </div>
        )
      }
      empty={
        mods.length === 0 ? (
          <EmptyState
            icon={<Boxes />}
            title={t("mods.emptyTitle")}
            hint={t("mods.emptyHint")}
            action={
              <div className="flex gap-2">
                {hasToken && (
                  <Button size="sm" variant="outline" onClick={() => void openSubscriptions()}>
                    <BookmarkCheck />
                    {t("subs.title")}
                  </Button>
                )}
                <Button size="sm" onClick={openAddDialog}>
                  <Plus />
                  {t("mods.add")}
                </Button>
              </div>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            title={t("common.noResults")}
            action={
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setQ("");
                  setTags([]);
                }}
              >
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
          <ToolbarSearch value={q} onChange={setQ} placeholder={t("common.search")} />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                size="sm"
                variant="outline"
                disabled={!tagStats.length}
                aria-label={t("mods.filterByTag")}
                title={t("mods.filterByTag")}
                className={cn("gap-1.5 px-2.5", tags.length > 0 && "border-primary/50 text-primary")}
              >
                <Filter />
                <span className="hidden xl:inline">{t("mods.filter")}</span>
                {tags.length > 0 && (
                  <span className="rounded bg-primary/15 px-1 text-[11px] leading-4 tabular-nums">{tags.length}</span>
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-h-80 w-56 overflow-y-auto">
              <DropdownMenuLabel className="text-xs text-muted-foreground">{t("mods.filterByTag")}</DropdownMenuLabel>
              {tagStats.map(([tag, n]) => (
                <DropdownMenuCheckboxItem
                  key={tag}
                  checked={tags.includes(tag)}
                  onSelect={e => e.preventDefault()}
                  onCheckedChange={on => setTags(prev => (on ? [...prev, tag] : prev.filter(x => x !== tag)))}
                >
                  <span className="min-w-0 flex-1 truncate">{tag}</span>
                  <span className="ml-2 text-xs text-muted-foreground tabular-nums">{n}</span>
                </DropdownMenuCheckboxItem>
              ))}
              {tags.length > 0 && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => setTags([])}>{t("mods.clearFilter")}</DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          {authProblem && (
            <Button size="sm" variant="outline" className="text-destructive" onClick={() => openTokenDialog("expired")}>
              <KeyRound />
              {t("token.fix")}
            </Button>
          )}
          <ToolbarDivider />
          <IconAction label={t("subs.title")} onClick={() => void openSubscriptions()} disabled={!hasToken}>
            <BookmarkCheck />
          </IconAction>
          <IconAction label={t("mods.addLocal")} onClick={() => void addLocalMods()}>
            <FileUp />
          </IconAction>
          <IconAction label={t("mods.add")} onClick={openAddDialog}>
            <Plus />
          </IconAction>
          <IconAction label={t("mods.checkUpdates")} onClick={() => void checkUpdates()} disabled={checking}>
            <RefreshCw className={checking || resolving ? "animate-spin" : ""} />
          </IconAction>
          <IconAction label={t("nav.lint")} onClick={() => navigate("/lint")}>
            <ScanSearch />
          </IconAction>
          <Button
            size="sm"
            className="relative ml-1"
            onClick={() => void startInstall()}
            disabled={running}
            title={needsApply ? t("mods.dirty") : undefined}
          >
            <Upload />
            {t("install.apply")}
            {needsApply && <NoticeDot tone="warning" className="-top-1 -right-1" />}
          </Button>
        </>
      }
    >
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd} modifiers={[restrictToVerticalAxis]}>
        <SortableContext items={filtered.map(m => m.url)} strategy={verticalListSortingStrategy}>
          {filtered.map(m => (
            <ModRow
              key={m.url}
              entry={m}
              resolved={resolved[m.url]}
              inspection={inspections[m.url]}
              dragDisabled={filtering}
            />
          ))}
        </SortableContext>
      </DndContext>
    </ListPage>
  );
}
