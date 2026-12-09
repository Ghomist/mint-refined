import {
  lazy,
  Suspense,
  useEffect,
  type ComponentType,
  type LazyExoticComponent,
  type ReactNode
} from "react";
import { useLocation } from "react-router-dom";

type PageModule = { default: ComponentType };

/**
 * 页面按需加载 + 空闲预取。
 *
 * ```ts
 * const { page, preloadPages } = createPageRegistry();
 * const Settings = page(() => import("@/views/Settings"));
 * ```
 *
 * 每个页面单独成块，首屏只加载当前页；首屏渲染完后在空闲时把其它页面预取进来，
 * 之后切页不用等磁盘 / 网络（Suspense 的 fallback 基本不会出现）。
 */
export function createPageRegistry() {
  const loaders: (() => Promise<PageModule>)[] = [];
  const page = (
    load: () => Promise<PageModule>
  ): LazyExoticComponent<ComponentType> => {
    loaders.push(load);
    return lazy(load);
  };
  const preloadPages = () => {
    for (const load of loaders) void load().catch(() => {});
  };
  return { page, preloadPages };
}

/** 浏览器空闲时执行（WebView2 / WKWebView 都有 requestIdleCallback；兜底用 setTimeout） */
export const whenIdle = (cb: () => void) =>
  (window.requestIdleCallback ?? ((fn: () => void) => setTimeout(fn, 500)))(
    cb
  );

/**
 * 包住 <Routes>：按 pathname 重挂载触发 `.route-enter` 切页动画，
 * 首屏后空闲时预取全部页面。
 */
export function AnimatedRoutes({
  preload,
  children
}: {
  preload?: () => void;
  children: ReactNode;
}) {
  const location = useLocation();
  useEffect(() => {
    if (preload) whenIdle(preload);
  }, [preload]);
  return (
    <div key={location.pathname} className="route-enter h-full">
      <Suspense fallback={null}>{children}</Suspense>
    </div>
  );
}
