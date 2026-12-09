import { useEffect, useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { create } from "zustand";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { useT } from "@/i18n";
import { backend, errorText, type LegacyPreview } from "@/backend";
import { setToken, useApp } from "@/stores/app";
import { message } from "@/lib/rockoon-ui/feedback";
import { openTokenDialog } from "@/services/token";

const useLegacy = create<{ open: boolean }>(() => ({ open: false }));
export const openLegacyImport = () => useLegacy.setState({ open: true });

export default function LegacyImportDialog() {
  const t = useT();
  const open = useLegacy(s => s.open);
  const [preview, setPreview] = useState<LegacyPreview | null>(null);
  const [opts, setOpts] = useState({ profiles: true, token: true, gamePath: true });
  const [busy, setBusy] = useState(false);
  const close = () => useLegacy.setState({ open: false });

  useEffect(() => {
    if (!open) return;
    setPreview(null);
    backend
      .previewLegacy()
      .then(setPreview)
      .catch(e => message.error(errorText(e)));
  }, [open]);

  const run = async () => {
    setBusy(true);
    try {
      const r = await backend.importLegacy(opts);
      const b = r.bootstrap;
      useApp.setState({
        settings: b.settings,
        installation: b.installation ?? null,
        profiles: b.profiles,
        legacyAvailable: b.legacyAvailable
      });
      if (r.tokenTried) setToken(r.token);
      message.success(t("legacy.done", { p: r.profiles, m: r.mods }));
      close();
      if (r.tokenTried && !r.token.valid) {
        message.warning(t("legacy.tokenExpired"));
        openTokenDialog("expired");
      }
    } catch (e) {
      message.error(t("legacy.failed"), { description: errorText(e) });
    } finally {
      setBusy(false);
    }
  };

  const row = (key: keyof typeof opts, label: string, disabled: boolean) => (
    <div className="flex items-center gap-2.5">
      <Checkbox
        id={`legacy-${key}`}
        checked={opts[key] && !disabled}
        disabled={disabled}
        onCheckedChange={v => setOpts(o => ({ ...o, [key]: !!v }))}
      />
      <Label htmlFor={`legacy-${key}`} className={disabled ? "text-muted-foreground" : ""}>
        {label}
      </Label>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={o => !o && !busy && close()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("legacy.title")}</DialogTitle>
          <DialogDescription>{t("legacy.desc")}</DialogDescription>
        </DialogHeader>
        {!preview ? (
          <div className="flex justify-center py-6">
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          </div>
        ) : !preview.found ? (
          <p className="text-sm text-muted-foreground">{t("legacy.notFound")}</p>
        ) : (
          <div className="flex flex-col gap-3">
            {row("profiles", t("legacy.profiles", { p: preview.profiles?.length ?? 0, m: preview.modCount }), !preview.profiles?.length)}
            {row("token", t("legacy.token"), !preview.hasToken)}
            {row("gamePath", t("legacy.gamePath"), !preview.gamePak)}
            <p className="font-mono text-[11px] break-all text-muted-foreground">{preview.configDir}</p>
          </div>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={close} disabled={busy}>
            {t("common.cancel")}
          </Button>
          <Button onClick={() => void run()} disabled={!preview?.found || busy}>
            {busy ? <Loader2 className="animate-spin" /> : <Download />}
            {t("legacy.import")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
