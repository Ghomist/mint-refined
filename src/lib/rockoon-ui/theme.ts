import { useEffect, useLayoutEffect, useRef, useState } from "react";

export type ThemeMode = "auto" | "light" | "dark";

/** 主题色预设（色板展示用；真正的配色在 rockoon-ui.css 的 [data-accent] 里，两边要一致） */
export const ACCENTS = [
  { id: "blue", h: 262, c: 0.19 },
  { id: "indigo", h: 275, c: 0.2 },
  { id: "violet", h: 300, c: 0.2 },
  { id: "rose", h: 8, c: 0.19 },
  { id: "amber", h: 55, c: 0.15 },
  { id: "emerald", h: 158, c: 0.14 },
  { id: "teal", h: 200, c: 0.12 },
  { id: "slate", h: 255, c: 0.035 }
] as const;

export type AccentId = (typeof ACCENTS)[number]["id"];
export const DEFAULT_ACCENT: AccentId = "blue";

const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** 系统是不是暗色（跟着系统设置实时变） */
export function useSystemDark(): boolean {
  const [dark, setDark] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches
  );
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e: MediaQueryListEvent) => setDark(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return dark;
}

/**
 * 偏好（auto / light / dark）+ 系统设置 → 该不该用暗色，并把 `dark` 类挂到 <html> 上。
 * 每个窗口的根组件调用一次（多窗口应用每个窗口都要调）。
 */
export function useDarkMode(mode: ThemeMode): boolean {
  const systemDark = useSystemDark();
  const isDark = mode === "dark" || (mode === "auto" && systemDark);
  useThemeEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
  }, isDark);
  return isDark;
}

/** pref.accent → <html data-accent>，rockoon-ui.css 按它切主题色。每个窗口都要调用 */
export function useAccent(accent: AccentId | undefined): AccentId {
  const value = accent ?? DEFAULT_ACCENT;
  // layout effect：第一帧绘制前就挂上，不然非默认主题色启动时会先闪一下默认色
  useThemeEffect(() => {
    document.documentElement.dataset.accent = value;
  }, value);
  return value;
}

// 同一帧里明暗和主题色一起变（比如导入设置）时并进同一个 View Transition：
// 两个过渡叠在一起会互相打断，中间帧新旧颜色混在一起。
let pending: (() => void)[] | null = null;

/** 在一次 View Transition 里执行改动；同一帧内多次调用会合并成一个过渡 */
export function runInTransition(apply: () => void) {
  if (pending) {
    pending.push(apply);
    return;
  }
  if (!document.startViewTransition || prefersReducedMotion()) {
    apply();
    return;
  }
  pending = [apply];
  document.startViewTransition(() => {
    const fns = pending ?? [];
    pending = null;
    fns.forEach(fn => fn());
  });
}

/**
 * 改 <html> 上的主题类 / 属性。首次直接改（layout effect，不闪）；之后走 View
 * Transition 整页交叉淡化 —— 几百个颜色一帧硬切看着很生硬。
 *
 * 注意：View Transition 的回调是异步的，effect 跑完时新颜色还没生效。
 * 要读主题变量请用 usePrimaryColor（它盯 <html> 的属性变化）。
 */
export function useThemeEffect<T>(apply: () => void, value: T) {
  const first = useRef(true);
  useLayoutEffect(() => {
    if (first.current) {
      first.current = false;
      apply();
      return;
    }
    runInTransition(apply);
    // apply 每次都是新闭包，只按 value 触发
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
}

/**
 * 当前 --primary 的 hex 值（canvas / WebGL 只认 hex/rgb，不认 oklch）。
 * 主题色或明暗一变就重新取。
 */
export function usePrimaryColor(variable = "--primary"): string {
  const [hex, setHex] = useState("#808080");
  useEffect(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const read = () => {
      const value = getComputedStyle(document.documentElement)
        .getPropertyValue(variable)
        .trim();
      if (!ctx || !value) return;
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = value;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
      setHex("#" + [r, g, b].map(n => n.toString(16).padStart(2, "0")).join(""));
    };
    read();
    // class / data-accent 可能在 View Transition 回调里才真正改，直接盯 <html>
    const mo = new MutationObserver(read);
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-accent"]
    });
    return () => mo.disconnect();
  }, [variable]);
  return hex;
}
