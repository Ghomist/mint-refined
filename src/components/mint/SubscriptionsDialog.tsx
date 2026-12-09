import { Check, Compass, Download, Loader2 } from "lucide-react";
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
import { Tag } from "@/components/app/ListRow";
import { useT } from "@/i18n";
import {
  closeSubscriptions,
  importSelectedSubs,
  selectAllSubs,
  toggleSub,
  useSubs
} from "@/services/subscriptions";
import { formatCount } from "@/lib/format";

const APPROVAL_CLASS: Record<string, string> = {
  verified: "border-success/40 text-success",
  approved: "border-primary/40 text-primary",
  sandbox: "border-warning/40 text-warning"
};

/** Import the user's mod.io subscriptions into the active profile. */
export default function SubscriptionsDialog() {
  const t = useT();
  const open = useSubs(s => s.open);
  const loading = useSubs(s => s.loading);
  const auto = useSubs(s => s.auto);
  const items = useSubs(s => s.items);
  const selected = useSubs(s => s.selected);
  const importing = useSubs(s => s.importing);

  const fresh = items?.filter(m => !m.inProfile) ?? [];
  const count = fresh.filter(m => selected[m.url]).length;
  const allOn = fresh.length > 0 && count === fresh.length;

  return (
    <Dialog open={open} onOpenChange={o => !o && closeSubscriptions()}>
      <DialogContent className="sm:max-w-xl" showCloseButton={!importing}>
        <DialogHeader>
          <DialogTitle>{t("subs.title")}</DialogTitle>
          <DialogDescription>
            {auto ? t("subs.autoDesc", { n: fresh.length }) : t("subs.desc")}
          </DialogDescription>
        </DialogHeader>

        {loading || !items ? (
          <div className="flex h-40 items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            {t("subs.loading")}
          </div>
        ) : items.length === 0 ? (
          <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">{t("subs.empty")}</div>
        ) : (
          <div className="-mx-2 max-h-[min(22rem,50dvh)] overflow-y-auto">
            {items.map(m => {
              const on = m.inProfile || !!selected[m.url];
              return (
                <label
                  key={m.url}
                  className={`flex items-center gap-3 rounded-md px-2 py-2 ${m.inProfile ? "opacity-60" : "cursor-pointer hover:bg-accent/60"}`}
                >
                  <Checkbox
                    checked={on}
                    disabled={m.inProfile || importing}
                    onCheckedChange={v => toggleSub(m.url, v === true)}
                  />
                  <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-md bg-primary/10 text-primary [&_svg]:size-4">
                    {m.logo ? <img src={m.logo} alt="" className="size-8 object-cover" loading="lazy" draggable={false} /> : <Compass />}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium">{m.name}</span>
                    <span className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                      <Tag className={APPROVAL_CLASS[m.approval]}>{t(`approval.${m.approval}`)}</Tag>
                      <span className="flex items-center gap-1 tabular-nums">
                        <Download className="size-3" />
                        {formatCount(m.downloads)}
                      </span>
                      <span className="truncate">{m.author}</span>
                    </span>
                  </span>
                  {m.inProfile && (
                    <span className="flex shrink-0 items-center gap-1 text-xs text-success">
                      <Check className="size-3.5" />
                      {t("subs.inProfile")}
                    </span>
                  )}
                </label>
              );
            })}
          </div>
        )}

        <DialogFooter className="items-center sm:justify-between">
          <Button
            size="sm"
            variant="ghost"
            disabled={!fresh.length || importing}
            onClick={() => selectAllSubs(!allOn)}
          >
            {allOn ? t("subs.selectNone") : t("subs.selectAll")}
          </Button>
          <div className="flex gap-2">
            <Button variant="outline" disabled={importing} onClick={closeSubscriptions}>
              {auto ? t("subs.later") : t("common.cancel")}
            </Button>
            <Button disabled={!count || importing} onClick={() => void importSelectedSubs()}>
              {importing ? <Loader2 className="animate-spin" /> : <Download />}
              {t("subs.import", { n: count })}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
