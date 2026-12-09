import { create } from "zustand";

/**
 * 窗口在不在前台。失焦、最小化、隐藏到托盘都算「不在」：这时没人看界面，
 * 背景动效、CSS 动画一律停掉，几乎不占 CPU / GPU。
 *
 * - `useWindowActive()` 给 JS 驱动的动效（canvas、定时器、requestAnimationFrame）用，不在前台就卸掉；
 * - `<html data-idle>` 给 CSS 用：rockoon-ui.css 把所有 animation 暂停。
 */
export const useWindowActiveStore = create<{ active: boolean }>(() => ({
  active: true
}));

export const useWindowActive = () => useWindowActiveStore(s => s.active);

/** 在窗口根组件里调一次：`useEffect(() => watchWindowActivity(), [])` */
export function watchWindowActivity(): () => void {
  let timer = 0;
  const update = () => {
    // 焦点挪进页面里的 iframe 时 window 也会 blur，等一拍再用 hasFocus 判断
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      const active =
        document.visibilityState === "visible" && document.hasFocus();
      if (useWindowActiveStore.getState().active !== active)
        useWindowActiveStore.setState({ active });
      document.documentElement.toggleAttribute("data-idle", !active);
    }, 0);
  };
  window.addEventListener("focus", update);
  window.addEventListener("blur", update);
  document.addEventListener("visibilitychange", update);
  update();
  return () => {
    window.clearTimeout(timer);
    window.removeEventListener("focus", update);
    window.removeEventListener("blur", update);
    document.removeEventListener("visibilitychange", update);
    document.documentElement.removeAttribute("data-idle");
  };
}
