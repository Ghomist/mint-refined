import { inWails } from "./platform";

/**
 * 宿主窗口的最小接口。界面只认这个接口，不直接 import 任何壳（Wails / Tauri / Electron）的 SDK：
 * 换壳时只换适配器，组件一行不动（Rockoon 从 Tauri 迁到 Wails 时就是这么做的）。
 */
export interface WindowHost {
  isMaximized: () => Promise<boolean>;
  /** 窗口大小变化（含最大化 / 还原），返回取消监听的函数 */
  onResized: (cb: () => void) => () => void;
  minimize: () => Promise<void> | void;
  toggleMaximize: () => Promise<void> | void;
  close: () => Promise<void> | void;
}

interface WailsRuntime {
  WindowMinimise: () => void;
  WindowToggleMaximise: () => void;
  WindowIsMaximised: () => Promise<boolean>;
  Quit: () => void;
}

/**
 * Wails v2：直接用它注入的 `window.runtime`（和 wailsjs/runtime/runtime.js 是同一套），
 * 不需要生成的绑定。关闭默认是 `Quit()`；要先跑 Go 侧的收尾逻辑（比如隐藏到托盘、
 * 写配置），在 setWindowHost 时把 close 换成你的 Go 绑定方法。
 */
export function wailsWindowHost(overrides: Partial<WindowHost> = {}): WindowHost {
  const rt = (window as unknown as { runtime: WailsRuntime }).runtime;
  return {
    isMaximized: () => rt.WindowIsMaximised(),
    onResized: cb => {
      // Wails 没有 resize 事件；WebView 跟着窗口变大小，浏览器的 resize 就够用
      window.addEventListener("resize", cb);
      return () => window.removeEventListener("resize", cb);
    },
    minimize: () => rt.WindowMinimise(),
    toggleMaximize: () => rt.WindowToggleMaximise(),
    close: () => rt.Quit(),
    ...overrides
  };
}

let host: WindowHost | null = inWails ? wailsWindowHost() : null;

/**
 * 换成别的实现（Tauri：包一层 getCurrentWindow()；Electron：走 preload 暴露的 IPC），
 * 或者覆盖 Wails 的 close。在 main.tsx 渲染之前调用。传 null 表示没有可控的窗口。
 */
export function setWindowHost(next: WindowHost | null) {
  host = next;
}

/** 当前窗口宿主；浏览器预览里是 null（窗口按钮不渲染） */
export function getWindowHost(): WindowHost | null {
  return host;
}
