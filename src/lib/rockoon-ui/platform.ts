const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";

export const isMac = /Mac OS X|Macintosh/.test(ua);
export const isWindows = /Windows/.test(ua);
export const isLinux = !isMac && !isWindows && /Linux/.test(ua);

/**
 * 运行在 Wails 的 WebView 里（Wails 会注入 `window.runtime` 和 `window.go`）。
 * 普通浏览器 / `vite` 预览里为 false：窗口相关的 UI 据此降级。
 */
export const inWails =
  typeof window !== "undefined" && "runtime" in window && "go" in window;
