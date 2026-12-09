import { useState } from "react";
import { FileUp, Loader2, Plus } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import { useT } from "@/i18n";
import { addMods } from "@/services/profile";
import { openDialog } from "@/platform/dialog";

export const useAddDialog = create<{ open: boolean }>(() => ({ open: false }));
export const openAddDialog = () => useAddDialog.setState({ open: true });

export default function AddModsDialog() {
  const t = useT();
  const open = useAddDialog(s => s.open);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const close = () => useAddDialog.setState({ open: false });

  const submit = async (inputs: string[]) => {
    setBusy(true);
    const ok = await addMods(inputs);
    setBusy(false);
    if (ok) {
      setText("");
      close();
    }
  };

  const pickFiles = async () => {
    const files = await openDialog({
      title: t("add.pickTitle"),
      multiple: true,
      filters: [{ name: t("add.modFiles"), extensions: ["pak", "zip"] }]
    });
    if (files.length) await submit(files);
  };

  return (
    <Dialog open={open} onOpenChange={o => !o && !busy && close()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("add.title")}</DialogTitle>
          <DialogDescription>{t("add.desc")}</DialogDescription>
        </DialogHeader>
        <Textarea
          autoFocus
          value={text}
          onChange={e => setText(e.target.value)}
          placeholder={"https://mod.io/g/drg/m/…\nhttps://example.com/mod.zip"}
          className="h-36 resize-none font-mono text-xs"
          spellCheck={false}
          onKeyDown={e => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && text.trim()) void submit([text]);
          }}
        />
        <p className="text-xs text-muted-foreground">{t("add.hint")}</p>
        <DialogFooter className="sm:justify-between">
          <Button variant="outline" onClick={() => void pickFiles()} disabled={busy}>
            <FileUp />
            {t("add.pickFiles")}
          </Button>
          <Button onClick={() => void submit([text])} disabled={!text.trim() || busy}>
            {busy ? <Loader2 className="animate-spin" /> : <Plus />}
            {t("add.submit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
