import { useEffect, useState, type ReactNode } from "react";
import { Copy, Minus, Square, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { isMac } from "@/lib/rockoon-ui/platform";
import { getWindowHost } from "@/lib/rockoon-ui/window-host";

/**
 * 无边框窗口的自定义标题栏（Wails：`options.App{ Frameless: true }`）。
 *
 * - 拖拽：带 `data-drag-region` 的元素可以按住拖动窗口。rockoon-ui.css 把它映射成
 *   Wails 的 `--wails-draggable: drag`（Electron 的 `-webkit-app-region: drag` 也一并写了），
 *   里面的 button / a / input 等自动 no-drag。CSS 变量会继承，所以只在 header 上标一次即可。
 * - `items-stretch`：右侧窗口按钮靠它撑满整条 header。
 * - macOS：Wails 用 `mac.Options{ TitleBar: mac.TitleBarHiddenInset() }` 保留系统红绿灯，
 *   左侧让出 ~84px（pl-21），不画自己的窗口按钮。
 * - 不透明底（/95），**不要 backdrop-blur**：标题栏下面是会动的背景层，模糊每帧都要重算。
 */
export default function TitleBar({
  brand,
  center,
  actions,
  className
}: {
  /** 左侧：logo + 名字 + 版本，一般用 <AppBrand /> */
  brand?: ReactNode;
  /** 中间（通常留空当拖拽区，或放搜索框） */
  center?: ReactNode;
  /** 右侧窗口按钮之前的操作（配置切换、用户头像…） */
  actions?: ReactNode;
  className?: string;
}) {
  const showControls = !isMac && !!getWindowHost();
  return (
    <header
      data-drag-region
      className={cn(
        "relative z-20 flex h-12 shrink-0 items-stretch gap-4 border-b bg-sidebar/95 pr-2",
        isMac ? "pl-21" : "pl-3.5",
        className
      )}
    >
      <div className="flex items-center gap-2.5">{brand}</div>
      <div className="flex flex-1 items-center justify-center">{center}</div>
      <div className="flex items-center gap-2">
        {actions}
        {showControls && actions && (
          <span className="pointer-events-none mx-1 h-5 w-px bg-border" />
        )}
        {showControls && <WindowControls />}
      </div>
    </header>
  );
}

/** 标题栏左侧的 logo + 应用名 + 版本号。全部 pointer-events-none，不挡拖拽 */
export function AppBrand({
  logo,
  name,
  version
}: {
  logo: ReactNode;
  name: string;
  version?: string;
}) {
  return (
    <>
      <span className="pointer-events-none flex size-7 items-center justify-center rounded-lg border bg-background shadow-xs [&_img]:size-5 [&_svg]:size-4">
        {logo}
      </span>
      <span className="pointer-events-none text-[15px] font-semibold tracking-tight">
        {name}
      </span>
      {version && (
        <span className="pointer-events-none rounded-full border px-1.5 py-px font-mono text-[10px] text-muted-foreground">
          v{version}
        </span>
      )}
    </>
  );
}

/**
 * 最小化 / 最大化-还原 / 关闭。和 header 里其它图标按钮同一套样式（ghost + icon-sm），
 * 只有关闭按钮悬停变红（Windows 惯例）。没有窗口宿主（浏览器预览）时不渲染。
 */
export function WindowControls() {
  const host = getWindowHost();
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    if (!host) return;
    let alive = true;
    const refresh = () =>
      void host.isMaximized().then(v => alive && setMaximized(v));
    refresh();
    const off = host.onResized(refresh);
    return () => {
      alive = false;
      off();
    };
  }, [host]);

  if (!host) return null;

  const base = "cursor-pointer text-muted-foreground";
  return (
    <div className="flex shrink-0 items-center gap-1">
      <Button
        variant="ghost"
        size="icon-sm"
        className={base}
        aria-label="Minimize"
        onClick={() => void host.minimize()}
      >
        <Minus />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        className={base}
        aria-label={maximized ? "Restore" : "Maximize"}
        onClick={() => void host.toggleMaximize()}
      >
        {maximized ? (
          <Copy className="size-3.5" />
        ) : (
          <Square className="size-3.5" />
        )}
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        className={cn(
          base,
          "hover:bg-red-600 hover:text-white dark:hover:bg-red-600"
        )}
        aria-label="Close"
        onClick={() => void host.close()}
      >
        <X />
      </Button>
    </div>
  );
}
