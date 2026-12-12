import {
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
  type ReactNode,
  type RefObject
} from "react";
import { Link, useLocation } from "react-router-dom";
import { ExternalLink, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

type Icon = ComponentType<{ className?: string }>;

/** 侧栏条目。页面链接、分组小标题、点一下执行的动作（开新窗口 / 外链） */
export type SidebarEntry =
  | {
      kind: "link";
      label: string;
      to: string;
      icon: Icon;
      badge?: ReactNode;
      /** 图标右上角的提醒小红点（引导用户去看这一页）；false / 不传 = 没有 */
      dot?: false | "primary" | "warning";
      /** 小红点的 tooltip / 读屏说明 */
      dotLabel?: string;
    }
  | { kind: "section"; label: string }
  | {
      kind: "action";
      label: string;
      icon: Icon;
      onClick: () => void;
      /** 悬停时尾部显示一个「外部」小图标（打开新窗口 / 浏览器） */
      external?: boolean;
    };

interface Props {
  entries: SidebarEntry[];
  collapsed: boolean;
  onCollapsedChange: (next: boolean) => void;
  /** 底部区域（状态、菜单）。拿到 collapsed 自己决定收起时的样子 */
  footer?: (collapsed: boolean) => ReactNode;
  labels?: { expand: string; collapse: string };
}

// 选中底色不画在项上，由 <ActiveIndicator> 统一画一块、切页时滑过去。
// 内边距收起 / 展开都一样（px-3 正好让图标在 w-14 里居中），宽度变化时图标不跳。
export const sidebarItemClass = (active: boolean) =>
  cn(
    "group/item relative flex h-8 w-full cursor-pointer items-center gap-2.5 rounded-md px-3 text-sm transition-colors duration-150 outline-none",
    "focus-visible:ring-2 focus-visible:ring-sidebar-ring",
    active
      ? "font-medium text-sidebar-accent-foreground"
      : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground"
  );

/**
 * 提醒小红点：带一圈脉冲，绝对定位在父元素（需 relative）的角上。
 * 用来把「下一步该做的事」标出来，事情做完就消失。
 */
export function NoticeDot({
  tone = "primary",
  label,
  className
}: {
  tone?: "primary" | "warning";
  label?: string;
  className?: string;
}) {
  const color = tone === "warning" ? "bg-warning" : "bg-primary";
  return (
    <span
      role={label ? "status" : undefined}
      aria-label={label}
      title={label}
      className={cn("pointer-events-none absolute flex size-2.5", className)}
    >
      <span className={cn("absolute inline-flex size-full animate-ping rounded-full opacity-60", color)} />
      <span className={cn("relative inline-flex size-2.5 rounded-full ring-2 ring-sidebar", color)} />
    </span>
  );
}

/** 收起时只剩图标，名字放进右侧 tooltip */
export function SidebarTip({
  collapsed,
  label,
  children
}: {
  collapsed: boolean;
  label: string;
  children: ReactNode;
}) {
  if (!collapsed) return <>{children}</>;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}

/** 项名：收起时淡出（被侧栏宽度裁掉），不卸载 —— 否则宽度动画一开始字就没了 */
function ItemLabel({
  collapsed,
  children
}: {
  collapsed: boolean;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "truncate transition-opacity duration-200",
        collapsed && "opacity-0"
      )}
    >
      {children}
    </span>
  );
}

/**
 * 选中项的底色 + 左侧竖条。量 nav 里 `[data-active="true"]` 那一项的位置，
 * 换页时从旧位置滑过去；侧栏收起 / 条目变化时用 ResizeObserver 跟着走。
 * 新加的可选中条目必须带 `data-active`。
 */
function ActiveIndicator({
  navRef,
  deps
}: {
  navRef: RefObject<HTMLElement | null>;
  deps: unknown[];
}) {
  const [style, setStyle] = useState<CSSProperties>({ opacity: 0 });
  const ready = useRef(false);

  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const measure = () => {
      const el = nav.querySelector<HTMLElement>('[data-active="true"]');
      if (!el || !el.offsetParent) {
        setStyle(prev => ({ ...prev, opacity: 0 }));
        return;
      }
      setStyle({
        opacity: 1,
        height: el.offsetHeight,
        width: el.offsetWidth,
        left: el.offsetLeft,
        transform: `translateY(${el.offsetTop}px)`,
        // 第一次直接就位，别从顶上滑下来
        transition: ready.current ? undefined : "none"
      });
    };
    measure();
    const raf = requestAnimationFrame(() => (ready.current = true));
    const ro = new ResizeObserver(measure);
    ro.observe(nav);
    for (const child of Array.from(nav.children)) ro.observe(child);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return (
    <span
      aria-hidden
      className="pointer-events-none absolute top-0 rounded-md bg-sidebar-accent transition-[transform,height,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
      style={style}
    >
      <span className="absolute top-1.5 bottom-1.5 left-0 w-[3px] rounded-full bg-sidebar-primary" />
    </span>
  );
}

/**
 * 可收起的侧栏：分组小标题、滑动选中指示器、收起时名字淡出 + tooltip、徽标。
 * 宽度 w-52 ↔ w-14，带宽度过渡。底色 /95 不透明度、不加 backdrop-blur（下面的背景在动）。
 */
export default function AppSidebar({
  entries,
  collapsed,
  onCollapsedChange,
  footer,
  labels = { expand: "Expand sidebar", collapse: "Collapse sidebar" }
}: Props) {
  const { pathname } = useLocation();
  const navRef = useRef<HTMLElement>(null);
  const isActive = (to: string) =>
    pathname === to || pathname.startsWith(to + "/");

  return (
    <aside
      className={cn(
        "relative z-10 flex shrink-0 flex-col border-r bg-sidebar/95 transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
        collapsed ? "w-14" : "w-52"
      )}
    >
      <nav
        ref={navRef}
        className="relative flex flex-1 flex-col gap-0.5 overflow-x-hidden overflow-y-auto px-2 py-3"
      >
        <ActiveIndicator
          navRef={navRef}
          deps={[pathname, collapsed, entries.length]}
        />
        {entries.map((entry, i) => {
          if (entry.kind === "section") {
            // 收起 / 展开高度不变：文字淡出、换成一条分隔线，下面的项不会上下跳
            return (
              <div
                key={`section-${i}`}
                className="relative flex h-8 shrink-0 items-end px-3 pb-1 text-[11px] font-medium tracking-wider whitespace-nowrap text-muted-foreground/80 uppercase"
              >
                <ItemLabel collapsed={collapsed}>{entry.label}</ItemLabel>
                <span
                  className={cn(
                    "absolute inset-x-3 bottom-2.5 border-t transition-opacity duration-200",
                    collapsed ? "opacity-100" : "opacity-0"
                  )}
                />
              </div>
            );
          }
          const Icon = entry.icon;
          if (entry.kind === "action") {
            return (
              <SidebarTip key={`action-${i}`} collapsed={collapsed} label={entry.label}>
                <button
                  type="button"
                  onClick={entry.onClick}
                  className={sidebarItemClass(false)}
                >
                  <Icon className="size-4 shrink-0" />
                  <ItemLabel collapsed={collapsed}>{entry.label}</ItemLabel>
                  {entry.external && !collapsed && (
                    <ExternalLink className="ml-auto size-3 opacity-0 transition-opacity group-hover/item:opacity-50" />
                  )}
                </button>
              </SidebarTip>
            );
          }
          const active = isActive(entry.to);
          return (
            <SidebarTip key={entry.to} collapsed={collapsed} label={entry.label}>
              <Link
                to={entry.to}
                data-active={active}
                aria-current={active ? "page" : undefined}
                className={sidebarItemClass(active)}
              >
                <span className="relative flex shrink-0">
                  <Icon
                    className={cn(
                      "size-4 shrink-0 transition-colors duration-300",
                      active && "text-sidebar-primary"
                    )}
                  />
                  {entry.dot && <NoticeDot tone={entry.dot} label={entry.dotLabel} className="-top-1 -right-1" />}
                </span>
                <ItemLabel collapsed={collapsed}>{entry.label}</ItemLabel>
                {entry.badge != null && entry.badge !== false && (
                  <span
                    className={cn(
                      "flex min-w-4.5 items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-4.5 font-semibold text-primary-foreground tabular-nums",
                      collapsed
                        ? "absolute top-0 right-0.5 min-w-4 text-[9px] leading-4 ring-2 ring-sidebar"
                        : "ml-auto"
                    )}
                  >
                    {entry.badge}
                  </span>
                )}
              </Link>
            </SidebarTip>
          );
        })}
      </nav>

      <div className="flex flex-col gap-1 border-t p-2">
        {footer?.(collapsed)}
        <div className={cn("flex", collapsed ? "justify-center" : "justify-end")}>
          <SidebarTip
            collapsed
            label={collapsed ? labels.expand : labels.collapse}
          >
            <button
              type="button"
              aria-label={collapsed ? labels.expand : labels.collapse}
              onClick={() => onCollapsedChange(!collapsed)}
              className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground"
            >
              {collapsed ? (
                <PanelLeftOpen className="size-4" />
              ) : (
                <PanelLeftClose className="size-4" />
              )}
            </button>
          </SidebarTip>
        </div>
      </div>
    </aside>
  );
}
