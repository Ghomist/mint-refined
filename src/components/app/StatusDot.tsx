import { cn } from "@/lib/utils";

/**
 * 状态点：运行中是带脉冲的绿点，空闲是灰点。侧栏底部、列表行里标「在跑 / 在线」。
 * `tone` 换成 warning / destructive 表示异常。
 */
export default function StatusDot({
  active,
  tone = "success",
  className
}: {
  active: boolean;
  tone?: "success" | "warning" | "destructive" | "primary";
  className?: string;
}) {
  const color = {
    success: "bg-success",
    warning: "bg-warning",
    destructive: "bg-destructive",
    primary: "bg-primary"
  }[tone];
  return (
    <span className={cn("relative flex size-2 shrink-0", className)}>
      {active && (
        <span
          className={cn(
            "absolute inline-flex size-full animate-ping rounded-full opacity-60",
            color
          )}
        />
      )}
      <span
        className={cn(
          "relative inline-flex size-2 rounded-full",
          active ? color : "bg-muted-foreground/40"
        )}
      />
    </span>
  );
}
