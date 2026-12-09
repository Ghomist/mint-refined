import { useEffect, useState } from "react";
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
import { Input } from "@/components/ui/input";
import { t } from "@/i18n";

type PromptRequest = {
  title: string;
  description?: string;
  defaultValue?: string;
  confirmText?: string;
  resolve: (v: string | null) => void;
};

const usePrompt = create<{ req: PromptRequest | null }>(() => ({ req: null }));

/** Ask for a single line of text. Resolves null when cancelled. */
export function prompt(o: Omit<PromptRequest, "resolve">): Promise<string | null> {
  return new Promise(resolve => usePrompt.setState({ req: { ...o, resolve } }));
}

export default function PromptDialog() {
  const req = usePrompt(s => s.req);
  const [value, setValue] = useState("");
  useEffect(() => setValue(req?.defaultValue ?? ""), [req]);

  const finish = (v: string | null) => {
    req?.resolve(v);
    usePrompt.setState({ req: null });
  };

  return (
    <Dialog open={!!req} onOpenChange={o => !o && finish(null)}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{req?.title}</DialogTitle>
          <DialogDescription className={req?.description ? "" : "sr-only"}>
            {req?.description ?? req?.title}
          </DialogDescription>
        </DialogHeader>
        <Input
          autoFocus
          value={value}
          onChange={e => setValue(e.target.value)}
          onKeyDown={e => e.key === "Enter" && value.trim() && finish(value.trim())}
        />
        <DialogFooter>
          <Button variant="ghost" onClick={() => finish(null)}>
            {t("common.cancel")}
          </Button>
          <Button disabled={!value.trim()} onClick={() => finish(value.trim())}>
            {req?.confirmText ?? t("common.ok")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
