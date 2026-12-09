import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/**
 * 列表的一行：[前置控件] 图标块 + 名字 / 元信息 + 右侧操作。
 * 所有列表页共用这一套，别为某个页面另写一种行。
 */
export function ListRow({
  leading,
  icon,
  iconClassName,
  title,
  meta,
  dimmed,
  selected,
  onClick,
  actions
}: {
  /** 行首控件（开关、复选框），在图标块之前；点击不会触发整行 onClick */
  leading?: ReactNode;
  icon: ReactNode;
  /** 图标块样式，默认主色淡底；比如播放态改成 rounded-full + 实心主色 */
  iconClassName?: string;
  title: ReactNode;
  /** 第二行小字：<Tag>、大小、时间…（flex 排开） */
  meta?: ReactNode;
  /** 已禁用的条目：图标变淡、名字划线 */
  dimmed?: boolean;
  /** 当前选中 / 正在使用 */
  selected?: boolean;
  onClick?: () => void;
  /** 行尾操作，一般是几个 <RowAction>；点击不会触发整行 onClick */
  actions?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "group/row flex min-h-16 items-center gap-3.5 px-6 py-3 transition-colors",
        onClick && "cursor-pointer hover:bg-accent/60",
        selected && "bg-accent/70"
      )}
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? e => {
              if (e.target !== e.currentTarget) return;
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
    >
      {leading && (
        <div className="flex shrink-0" onClick={e => e.stopPropagation()}>
          {leading}
        </div>
      )}
      <span
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary transition-opacity [&_svg]:size-4",
          dimmed && "opacity-40",
          iconClassName
        )}
      >
        {icon}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span
          className={cn(
            "truncate text-sm font-medium",
            dimmed &&
              "text-muted-foreground line-through decoration-muted-foreground/60"
          )}
        >
          {title}
        </span>
        {meta && (
          <div className="flex min-w-0 items-center gap-2.5 text-xs text-muted-foreground/90">
            {meta}
          </div>
        )}
      </div>
      {actions && (
        <div
          className="flex shrink-0 items-center gap-0.5"
          onClick={e => e.stopPropagation()}
        >
          {actions}
        </div>
      )}
    </div>
  );
}

/** 行尾的图标操作：平时淡一点，悬停到这一行（或键盘聚焦）才显眼。名字放 tooltip */
export function RowAction({
  label,
  onClick,
  destructive,
  disabled,
  children
}: {
  label: string;
  onClick: () => void;
  destructive?: boolean;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          disabled={disabled}
          onClick={onClick}
          className={cn(
            "text-muted-foreground opacity-60 transition-opacity group-hover/row:opacity-100 focus-visible:opacity-100",
            destructive &&
              "hover:bg-destructive/10 hover:text-destructive dark:hover:bg-destructive/20"
          )}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

/** 小标签：文件后缀、类型（等宽、大写、细边框） */
export function Tag({
  children,
  className
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "shrink-0 rounded border px-1 py-px font-mono text-[10px] leading-none tracking-wide whitespace-nowrap uppercase",
        className
      )}
    >
      {children}
    </span>
  );
}

/**
 * 空列表 / 搜索无结果。尽量给 `action`（导入、去下载、清空搜索），
 * 别让用户对着一片空白。
 */
export function EmptyState({
  icon,
  title,
  hint,
  action
}: {
  icon?: ReactNode;
  title: ReactNode;
  hint?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-20 text-center">
      {icon && (
        <span className="mb-1 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground [&_svg]:size-5">
          {icon}
        </span>
      )}
      <p className="text-sm font-medium">{title}</p>
      {hint && <p className="max-w-md text-xs text-muted-foreground">{hint}</p>}
      {action && (
        <div className="mt-3 flex flex-wrap justify-center gap-2">{action}</div>
      )}
    </div>
  );
}
