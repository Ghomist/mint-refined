import { useEffect, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { create } from "zustand";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { currentLang, useT } from "@/i18n";
import { backend, errorText, type ModioFile, type Resolved } from "@/backend";
import { setProfiles, useApp } from "@/stores/app";
import { resolveMods } from "@/stores/mods";
import { message } from "@/lib/rockoon-ui/feedback";
import { formatBytes, formatDate } from "@/lib/format";

const useVersions = create<{ url: string; mod: Resolved | null }>(() => ({ url: "", mod: null }));
export const openVersions = (url: string, mod: Resolved) => useVersions.setState({ url, mod });

export default function VersionsDialog() {
  const t = useT();
  const { url, mod } = useVersions();
  const [files, setFiles] = useState<ModioFile[] | null>(null);
  const close = () => useVersions.setState({ url: "", mod: null });

  useEffect(() => {
    setFiles(null);
    if (!mod) return;
    backend
      .modVersions(mod.modioId)
      .then(setFiles)
      .catch(e => {
        message.error(t("versions.loadFailed"), { description: errorText(e) });
        close();
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mod]);

  const choose = async (fileId: number) => {
    const profile = useApp.getState().profiles?.active ?? "";
    try {
      const data = await backend.pinVersion(profile, url, fileId);
      setProfiles(data);
      const next = data.profiles.find(p => p.name === profile)?.mods.find(m => m.url.startsWith(url.split("#")[0]));
      if (next) void resolveMods([next.url]);
      close();
    } catch (e) {
      message.error(errorText(e));
    }
  };

  return (
    <Dialog open={!!mod} onOpenChange={o => !o && close()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("versions.title", { name: mod?.name ?? "" })}</DialogTitle>
          <DialogDescription>{t("versions.desc")}</DialogDescription>
        </DialogHeader>
        {!files ? (
          <div className="flex justify-center py-8">
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="-mx-2 flex max-h-96 flex-col overflow-y-auto">
            <VersionItem active={!mod?.pinned} title={t("versions.latest")} onClick={() => void choose(0)} />
            {files.map(f => (
              <VersionItem
                key={f.id}
                active={!!mod?.pinned && mod.fileId === f.id}
                title={f.version || `#${f.id}`}
                meta={`${formatDate(f.dateAdded, currentLang())} · ${formatBytes(f.size)}`}
                note={f.changelog}
                onClick={() => void choose(f.id)}
              />
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function VersionItem({
  active,
  title,
  meta,
  note,
  onClick
}: {
  active: boolean;
  title: string;
  meta?: string;
  note?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn("flex items-start gap-3 rounded-lg px-2 py-2 text-left hover:bg-accent/60", active && "bg-accent/70")}
    >
      <Check className={cn("mt-0.5 size-4 shrink-0 text-primary", !active && "invisible")} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="font-mono text-sm">{title}</span>
          {meta && <span className="text-xs text-muted-foreground tabular-nums">{meta}</span>}
        </div>
        {note && <div className="line-clamp-2 text-xs text-muted-foreground">{note.replace(/<[^>]+>/g, "")}</div>}
      </div>
    </button>
  );
}
