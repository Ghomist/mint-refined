import { useState, type ReactNode } from "react";
import { ClipboardPaste, ExternalLink, KeyRound, Loader2, LogIn, Sparkles } from "lucide-react";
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
import { cn } from "@/lib/utils";
import { useT } from "@/i18n";
import { useApp } from "@/stores/app";
import {
  closeTokenDialog,
  startBrowserFlow,
  startLogin,
  submitToken,
  useTokenDialog
} from "@/services/token";

/**
 * Three ways to get a mod.io token, easiest first:
 *  1. embedded login window that captures the token automatically
 *  2. open mod.io in the browser; the clipboard is watched for a copied token
 *  3. paste it manually
 */
export default function TokenDialog() {
  const t = useT();
  const open = useTokenDialog(s => s.open);
  const reason = useTokenDialog(s => s.reason);
  const waiting = useTokenDialog(s => s.waiting);
  const platform = useApp(s => (s.settings ? "ok" : ""));
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    if (await submitToken(text)) setText("");
    setBusy(false);
  };

  return (
    <Dialog open={open} onOpenChange={o => !o && closeTokenDialog()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="size-4 text-primary" />
            {reason === "expired" ? t("token.titleExpired") : t("token.title")}
          </DialogTitle>
          <DialogDescription>
            {reason === "expired" ? t("token.descExpired") : t("token.desc")}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-2.5">
          <Option
            icon={<LogIn />}
            title={t("token.loginTitle")}
            desc={t("token.loginDesc")}
            badge={t("token.recommended")}
            waiting={waiting === "login"}
            waitingText={t("token.loginWaiting")}
            action={
              <Button size="sm" onClick={() => void startLogin()} disabled={waiting === "login" || !platform}>
                <Sparkles />
                {t("token.loginButton")}
              </Button>
            }
          />
          <Option
            icon={<ExternalLink />}
            title={t("token.browserTitle")}
            desc={t("token.browserDesc")}
            waiting={waiting === "clipboard"}
            waitingText={t("token.browserWaiting")}
            action={
              <Button size="sm" variant="outline" onClick={() => void startBrowserFlow()}>
                <ExternalLink />
                {t("token.browserButton")}
              </Button>
            }
          />
          <div className="rounded-xl border bg-card/92 p-3.5">
            <div className="mb-2 flex items-center gap-2 text-sm font-medium">
              <ClipboardPaste className="size-4 text-primary" />
              {t("token.pasteTitle")}
            </div>
            <Textarea
              value={text}
              onChange={e => setText(e.target.value)}
              placeholder={t("token.pastePlaceholder")}
              className="h-20 resize-none font-mono text-xs"
              spellCheck={false}
            />
          </div>
          <p className="px-1 text-xs text-muted-foreground">{t("token.privacy")}</p>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={closeTokenDialog}>
            {t("common.close")}
          </Button>
          <Button onClick={() => void submit()} disabled={!text.trim() || busy}>
            {busy && <Loader2 className="animate-spin" />}
            {t("token.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Option({
  icon,
  title,
  desc,
  badge,
  action,
  waiting,
  waitingText
}: {
  icon: ReactNode;
  title: string;
  desc: string;
  badge?: string;
  action: ReactNode;
  waiting: boolean;
  waitingText: string;
}) {
  return (
    <div className={cn("flex items-center gap-3 rounded-xl border bg-card/92 p-3.5", waiting && "border-primary/50")}>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary [&_svg]:size-5">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-sm font-medium">
          {title}
          {badge && (
            <span className="rounded-full bg-primary/10 px-1.5 py-px text-[10px] font-medium text-primary">{badge}</span>
          )}
        </div>
        <div className="text-xs text-muted-foreground">
          {waiting ? (
            <span className="flex items-center gap-1.5 text-primary">
              <Loader2 className="size-3 animate-spin" />
              {waitingText}
            </span>
          ) : (
            desc
          )}
        </div>
      </div>
      {action}
    </div>
  );
}
