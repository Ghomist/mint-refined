import { create } from "zustand";
import type { ReactNode } from "react";

export type DialogVariant = "default" | "info" | "success" | "warning" | "error";

/** onConfirm / onCancel 返回 false 时弹窗保持打开（比如校验没通过） */
type DialogHandler = () => void | boolean | Promise<void | boolean>;

export interface DialogOptions {
  title?: ReactNode;
  /** 字符串按 DialogDescription 渲染（保留换行）；函数按任意内容渲染，每次 host 渲染都会重新调用 */
  content?: string | (() => ReactNode);
  /** 不传就不显示对应按钮；两个都不传就没有页脚（纯内容弹窗） */
  confirmText?: string;
  cancelText?: string;
  /** 确认按钮用 destructive 样式（删除、清空之类不可逆操作） */
  destructive?: boolean;
  /** 追加到 DialogContent 的 class（默认 max-w-md） */
  className?: string;
  /** 点遮罩 / Esc 能不能关；默认能 */
  dismissible?: boolean;
  onConfirm?: DialogHandler;
  onCancel?: DialogHandler;
  /** 不管怎么关的（确认 / 取消 / Esc / 遮罩），最后都会调用 */
  onClose?: () => void;
}

export interface DialogInstance extends DialogOptions {
  id: number;
  variant: DialogVariant;
  /** onConfirm 是异步的、还没完成：按钮转圈、禁止重复点 */
  pending?: boolean;
}

interface DialogState {
  dialogs: DialogInstance[];
  open: (variant: DialogVariant, opts: DialogOptions) => number;
  confirm: (id: number) => Promise<void>;
  cancel: (id: number) => Promise<void>;
  dismiss: (id: number) => void;
  closeAll: () => void;
}

let nextId = 1;

export const useDialogStore = create<DialogState>((set, get) => {
  const find = (id: number) => get().dialogs.find(d => d.id === id);
  const patch = (id: number, p: Partial<DialogInstance>) =>
    set(s => ({ dialogs: s.dialogs.map(d => (d.id === id ? { ...d, ...p } : d)) }));
  const remove = (id: number) => {
    const d = find(id);
    if (!d) return;
    set(s => ({ dialogs: s.dialogs.filter(x => x.id !== id) }));
    d.onClose?.();
  };

  return {
    dialogs: [],

    open(variant, opts) {
      const id = nextId++;
      set(s => ({ dialogs: [...s.dialogs, { id, variant, ...opts }] }));
      return id;
    },

    async confirm(id) {
      const d = find(id);
      if (!d || d.pending) return;
      patch(id, { pending: true });
      let result: void | boolean;
      try {
        result = await d.onConfirm?.();
      } catch (e) {
        // 处理函数抛错：弹窗留着让用户重试或取消
        console.error("dialog onConfirm failed:", e);
        patch(id, { pending: false });
        return;
      }
      if (result === false) {
        patch(id, { pending: false });
        return;
      }
      remove(id);
    },

    async cancel(id) {
      const d = find(id);
      if (!d || d.pending) return;
      const result = await d.onCancel?.();
      if (result === false) return;
      remove(id);
    },

    dismiss(id) {
      const d = find(id);
      if (!d || d.pending) return;
      remove(id);
    },

    closeAll() {
      const all = get().dialogs;
      set({ dialogs: [] });
      for (const d of all) d.onClose?.();
    }
  };
});
