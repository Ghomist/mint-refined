import { openModPreview } from "@/components/mint/ModPreview";
import { memo } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  AlertTriangle,
  Download,
  ExternalLink,
  FileArchive,
  FolderOpen,
  Globe,
  GripVertical,
  History,
  Layers,
  MoreHorizontal,
  PackageOpen,
  ShieldCheck,
  Trash2
} from "lucide-react";
import { ListRow, RowAction, Tag } from "@/components/app/ListRow";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n";
import type { Inspection, ModEntry, Resolved } from "@/backend";
import { hasUpdate, isPure } from "@/stores/mods";
import { removeMod, updateMod } from "@/services/profile";
import { openUrl, revealPath } from "@/platform/shell";
import { dialog } from "@/lib/rockoon-ui/feedback";
import { formatBytes } from "@/lib/format";
import { openVersions } from "@/components/mint/VersionsDialog";

const APPROVAL_CLASS: Record<string, string> = {
  verified: "border-success/40 text-success",
  approved: "border-primary/40 text-primary",
  sandbox: "border-warning/40 text-warning"
};

function ModIcon({ r }: { r?: Resolved }) {
  if (r?.logo) return <img src={r.logo} alt="" className="size-9 rounded-lg object-cover" draggable={false} loading="lazy" />;
  if (r?.provider === "file") return <FileArchive />;
  if (r?.provider === "http") return <Globe />;
  return <PackageOpen />;
}

function ModRow({
  entry,
  resolved: r,
  inspection,
  dragDisabled
}: {
  entry: ModEntry;
  resolved?: Resolved;
  inspection?: Inspection;
  dragDisabled: boolean;
}) {
  const t = useT();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: entry.url,
    disabled: dragDisabled
  });
  const name = r?.name || entry.url.split(/[\\/]/).pop() || entry.url;
  const direct = entry.mode === "direct";

  const setMode = async (mode: string) => {
    if (mode === "direct" && inspection && !isPure(inspection)) {
      const ok = await dialog.confirm({
        title: t("mode.warnTitle"),
        content: t("mode.warnContent"),
        confirmText: t("mode.useDirect"),
        cancelText: t("common.cancel"),
        variant: "warning"
      });
      if (!ok) return;
    }
    updateMod(entry.url, { mode });
  };

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("relative bg-background/0", isDragging && "z-10 bg-card shadow-lg")}
    >
      <ListRow
        leading={
          <div className="flex items-center gap-2">
            <button
              type="button"
              className={cn(
                "flex h-8 w-4 cursor-grab items-center justify-center text-muted-foreground/60 opacity-0 transition-opacity group-hover/row:opacity-100 hover:text-foreground focus-visible:opacity-100 active:cursor-grabbing",
                dragDisabled && "invisible"
              )}
              aria-label={t("mods.drag")}
              {...attributes}
              {...listeners}
            >
              <GripVertical className="size-4" />
            </button>
            <Switch checked={entry.enabled} onCheckedChange={v => updateMod(entry.url, { enabled: v })} />
          </div>
        }
        icon={<ModIcon r={r} />}
        iconClassName={r?.logo ? "bg-transparent overflow-hidden" : "bg-muted text-muted-foreground"}
        dimmed={!entry.enabled}
        onClick={() => openModPreview(entry.url)}
        title={name}
        meta={
          <>
            {r?.version && <Tag className="font-mono">{r.version}</Tag>}
            {r?.approval && r.provider === "modio" && (
              <Tag className={APPROVAL_CLASS[r.approval]}>{t(`approval.${r.approval}`)}</Tag>
            )}
            {direct && <Tag className="border-primary/40 text-primary">{t("mode.directShort")}</Tag>}
            {(entry.required || r?.requiredByAll) && <Tag>{t("mods.required")}</Tag>}
            {r?.pinned && <Tag>{t("mods.pinned")}</Tag>}
            {hasUpdate(r) && <span className="text-primary" title={r?.localUpdated ? t("mods.localUpdated") : undefined}>{t("mods.updateAvailable")}</span>}
            {r?.pending && !r.cached ? (
              <span className="truncate">{t("mods.pending")}</span>
            ) : r?.error && !r.cached ? (
              <span className="flex min-w-0 items-center gap-1 text-destructive">
                <AlertTriangle className="size-3 shrink-0" />
                <span className="truncate">{r.gone ? t("mods.gone") : r.authError ? t("mods.authError") : r.error}</span>
              </span>
            ) : r && !r.cached ? (
              <span className="flex items-center gap-1">
                <Download className="size-3" />
                {r.size ? formatBytes(r.size) : t("mods.notDownloaded")}
              </span>
            ) : (
              r?.author && <span className="truncate">{r.author}</span>
            )}
          </>
        }
        actions={
          <>
            {r?.profileUrl && (
              <RowAction label={t("mods.openPage")} onClick={() => void openUrl(r.profileUrl)}>
                <ExternalLink />
              </RowAction>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("common.more")}
                  className="opacity-60 group-hover/row:opacity-100 data-[state=open]:opacity-100"
                >
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel className="text-xs text-muted-foreground">{t("mode.title")}</DropdownMenuLabel>
                <DropdownMenuRadioGroup value={entry.mode} onValueChange={v => void setMode(v)}>
                  <DropdownMenuRadioItem value="integrate">
                    <Layers className="size-4" />
                    {t("mode.integrate")}
                  </DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="direct">
                    <PackageOpen className="size-4" />
                    {t("mode.direct")}
                    {isPure(inspection) && (
                      <span className="ml-auto text-[10px] text-primary">{t("mode.suggested")}</span>
                    )}
                  </DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
                <DropdownMenuSeparator />
                <DropdownMenuCheckboxItem
                  checked={entry.required}
                  onCheckedChange={v => updateMod(entry.url, { required: !!v })}
                >
                  <ShieldCheck className="size-4" />
                  {t("mods.markRequired")}
                </DropdownMenuCheckboxItem>
                {r?.provider === "modio" && r.modioId > 0 && (
                  <DropdownMenuItem onSelect={() => openVersions(entry.url, r)}>
                    <History />
                    {t("mods.versions")}
                  </DropdownMenuItem>
                )}
                {r?.cached && r.localPath && (
                  <DropdownMenuItem onSelect={() => void revealPath(r.localPath)}>
                    <FolderOpen />
                    {t("mods.reveal")}
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={() => void removeMod(entry.url, name)}>
                  <Trash2 />
                  {t("common.remove")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />
    </div>
  );
}

export default memo(ModRow);
