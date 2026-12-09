import type { ReactNode } from "react";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/*
 * 页面右上角工具栏的统一写法（放进 PageHeader 的 actions）：
 *
 *   [搜索]  [页面特有操作…] │ [刷新] [打开目录] [主操作]
 *
 * - 次要操作：<IconAction>，只有图标，名字放 tooltip；
 * - 主操作：一个 size="sm" 的实心 <Button>，带图标 + 文字，永远在最右；
 * - 页面特有操作和通用操作之间用 <ToolbarDivider />。
 * 各页面保持同一顺序、同一样式。
 */

/** 只有图标的按钮，名字放 tooltip（同时作为 aria-label） */
export function IconAction({
  label,
  onClick,
  disabled,
  active,
  children
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  /** 开关类按钮的按下态 */
  active?: boolean;
  children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          aria-pressed={active}
          disabled={disabled}
          onClick={onClick}
          className={cn(active && "bg-accent text-accent-foreground")}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

/** 工具栏里的搜索框：左侧放大镜，有内容时右侧出清除按钮 */
export function ToolbarSearch({
  value,
  onChange,
  placeholder,
  className
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  className?: string;
}) {
  return (
    <div className={cn("relative mr-1", className)}>
      <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={value}
        onChange={e => onChange(e.target.value)}
        onKeyDown={e => {
          if (e.key === "Escape" && value) {
            e.preventDefault();
            onChange("");
          }
        }}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-8 w-44 bg-background pr-7 pl-8 text-sm lg:w-56"
      />
      {value && (
        <button
          type="button"
          aria-label="Clear"
          onClick={() => onChange("")}
          className="absolute top-1/2 right-1.5 flex size-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-muted-foreground hover:text-foreground"
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}

/** 页面特有操作与通用操作之间的竖线 */
export function ToolbarDivider() {
  return <Separator orientation="vertical" className="mx-1 h-5!" />;
}
