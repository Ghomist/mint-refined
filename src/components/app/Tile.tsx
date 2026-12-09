import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * 首页 / 概览页的快捷卡片：图标块 + 标题 + 一行说明 + 右侧控件（开关、按钮、下拉）。
 * 用 <TileGrid> 排成响应式网格。
 */
export function Tile({
  icon,
  label,
  desc,
  children,
  onClick,
  className
}: {
  icon: ReactNode;
  label: ReactNode;
  desc?: ReactNode;
  /** 右侧控件 */
  children?: ReactNode;
  /** 整块可点（跳转类卡片）；有 children 时别用，控件会和整块点击打架 */
  onClick?: () => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-xl border bg-card p-4 shadow-xs",
        onClick &&
          "cursor-pointer transition-[background-color,translate] hover:-translate-y-0.5 hover:bg-accent/40",
        className
      )}
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? e => {
              if (e.key === "Enter") onClick();
            }
          : undefined
      }
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary [&_svg]:size-5">
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-sm font-semibold">{label}</span>
        {desc && (
          <span className="truncate text-xs text-muted-foreground" title={typeof desc === "string" ? desc : undefined}>
            {desc}
          </span>
        )}
      </span>
      {children && <div className="shrink-0">{children}</div>}
    </div>
  );
}

/** 带小标题的卡片网格（1 / 2 / 3 列响应式），子元素依次浮现 */
export function TileGrid({
  title,
  children,
  className
}: {
  title?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("flex flex-col gap-2", className)}>
      {title && (
        <p className="px-1 text-xs font-medium text-muted-foreground">{title}</p>
      )}
      <div className="stagger grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {children}
      </div>
    </section>
  );
}

/** 数字统计卡（游戏时长、文件数…）：大号数字 + 标签 */
export function StatTile({
  label,
  value,
  hint,
  icon
}: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-xl border bg-card p-4 shadow-xs">
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground [&_svg]:size-3.5">
        {icon}
        {label}
      </span>
      <span className="truncate text-2xl font-semibold tracking-tight tabular-nums">
        {value}
      </span>
      {hint && (
        <span className="truncate text-xs text-muted-foreground" title={typeof hint === "string" ? hint : undefined}>
          {hint}
        </span>
      )}
    </div>
  );
}
