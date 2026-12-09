import {
  CircleCheck,
  Info,
  Loader2,
  OctagonX,
  TriangleAlert,
  type LucideIcon
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  useDialogStore,
  type DialogVariant
} from "@/lib/rockoon-ui/dialog-store";

const VARIANT_ICON: Record<DialogVariant, [LucideIcon, string] | undefined> = {
  default: undefined,
  info: [Info, "text-primary"],
  success: [CircleCheck, "text-success"],
  warning: [TriangleAlert, "text-warning"],
  error: [OctagonX, "text-destructive"]
};

/**
 * 渲染 dialog-store 里所有打开的弹窗。每个窗口的根组件挂一次
 * （多窗口应用：每个窗口都要挂，否则那个窗口里 `dialog.*` 调了没反应）。
 */
export default function GlobalDialogHost() {
  const dialogs = useDialogStore(s => s.dialogs);
  const dismiss = useDialogStore(s => s.dismiss);
  const confirm = useDialogStore(s => s.confirm);
  const cancel = useDialogStore(s => s.cancel);

  return (
    <>
      {dialogs.map(d => {
        const [Icon, iconClass] = VARIANT_ICON[d.variant] ?? [];
        const Content = typeof d.content === "function" ? d.content : null;
        const dismissible = d.dismissible !== false;
        return (
          <Dialog
            key={d.id}
            open
            onOpenChange={open => {
              if (!open && dismissible) dismiss(d.id);
            }}
          >
            <DialogContent
              className={cn("max-w-md", d.className)}
              showCloseButton={dismissible}
            >
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  {Icon && <Icon className={cn("size-5", iconClass)} />}
                  {d.title}
                </DialogTitle>
                {typeof d.content === "string" ? (
                  <DialogDescription className="whitespace-pre-line">
                    {d.content}
                  </DialogDescription>
                ) : (
                  // Radix 要求有 Description，否则控制台告警
                  <DialogDescription className="sr-only">
                    {typeof d.title === "string" ? d.title : ""}
                  </DialogDescription>
                )}
              </DialogHeader>

              {Content && (
                // min-w-0：让内部的横向滚动容器能缩到弹窗宽度，
                // 否则 flex 子项默认 min-width:auto 会把弹窗撑宽
                <div className="w-full min-w-0 text-sm text-muted-foreground">
                  <Content />
                </div>
              )}

              {/* 页脚只在真的有按钮时出现：纯内容弹窗不该看到一个空的确认按钮 */}
              {(d.cancelText || d.confirmText) && (
                <DialogFooter>
                  {d.cancelText && (
                    <Button
                      variant="outline"
                      disabled={d.pending}
                      onClick={() => void cancel(d.id)}
                    >
                      {d.cancelText}
                    </Button>
                  )}
                  {d.confirmText && (
                    <Button
                      variant={d.destructive ? "destructive" : "default"}
                      disabled={d.pending}
                      onClick={() => void confirm(d.id)}
                      autoFocus
                    >
                      {d.pending && <Loader2 className="animate-spin" />}
                      {d.confirmText}
                    </Button>
                  )}
                </DialogFooter>
              )}
            </DialogContent>
          </Dialog>
        );
      })}
    </>
  );
}
