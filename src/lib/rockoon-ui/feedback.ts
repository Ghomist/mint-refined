import { toast } from "sonner";
import {
  useDialogStore,
  type DialogOptions,
  type DialogVariant
} from "./dialog-store";

// ── 轻提示（toast）────────────────────────────────────────────────
// 用于：操作结果、后台任务进度。不打断用户，几秒后自己消失。

interface ToastOptions {
  description?: string;
  /** 毫秒；0 = 不自动消失（需要用户点掉或代码 destroy） */
  duration?: number;
  /** 右侧一个按钮（比如「立即应用」），点了执行并关闭 */
  action?: { label: string; onClick: () => void };
}

export interface ToastHandle {
  /** 关掉这条 */
  destroy: () => void;
  /** 原地改文字（变成 loading 样式，常用于进度） */
  update: (text: string) => void;
}

type Kind = "success" | "error" | "info" | "warning" | "loading";

const show =
  (kind: Kind) =>
  (text: string, opts: ToastOptions = {}): ToastHandle => {
    const duration =
      opts.duration === 0 || kind === "loading" ? Infinity : opts.duration;
    const id = toast[kind](text, { description: opts.description, duration, action: opts.action });
    return {
      destroy: () => toast.dismiss(id),
      update: next => toast.loading(next, { id, duration: Infinity })
    };
  };

export const message = {
  success: show("success"),
  error: show("error"),
  info: show("info"),
  warning: show("warning"),
  /** 不会自动消失：拿到 handle 后 `destroy()` 或改成 success/error */
  loading: show("loading"),
  /** 包一个 Promise：进行中 → 成功 / 失败，自动切换 */
  promise: toast.promise
};

// ── 弹窗（dialog）────────────────────────────────────────────────
// 用于：需要用户做决定的事（确认覆盖、确认删除）、必须读到的错误。
// 能用 toast 就别用弹窗。弹窗由 <GlobalDialogHost /> 统一渲染（根组件挂一次）。

const open = (variant: DialogVariant) => (opts: DialogOptions) =>
  useDialogStore.getState().open(variant, opts);

export interface ConfirmOptions
  extends Omit<DialogOptions, "onConfirm" | "onCancel"> {
  variant?: DialogVariant;
}

export const dialog = {
  create: open("default"),
  info: open("info"),
  success: open("success"),
  warning: open("warning"),
  error: open("error"),
  /**
   * 问一句、等用户回答：确认 → true，取消 / Esc / 点遮罩 → false。
   *
   * ```ts
   * if (!(await dialog.confirm({ title: "删除地图？", destructive: true }))) return;
   * ```
   */
  confirm: ({ variant = "warning", ...opts }: ConfirmOptions) =>
    new Promise<boolean>(resolve => {
      let answered = false;
      useDialogStore.getState().open(variant, {
        confirmText: "OK",
        cancelText: "Cancel",
        ...opts,
        onConfirm: () => {
          answered = true;
          resolve(true);
        },
        onClose: () => {
          opts.onClose?.();
          if (!answered) resolve(false);
        }
      });
    }),
  close: (id: number) => useDialogStore.getState().dismiss(id),
  closeAll: () => useDialogStore.getState().closeAll()
};

export type { DialogOptions, DialogVariant };
