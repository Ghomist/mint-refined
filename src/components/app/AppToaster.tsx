import type { CSSProperties, MouseEvent } from "react";
import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon
} from "lucide-react";
import { Toaster, type ToasterProps } from "sonner";

/**
 * sonner 的 Toaster，配好主题 token、图标和「点哪都能关」。
 *
 * `theme` 传应用自己的明暗设置（auto → "system"）。不要读 next-themes：
 * 没挂它的 Provider 时永远是跟随系统，和应用内的明暗切换对不上。
 */
export default function AppToaster({
  theme,
  ...props
}: ToasterProps & { theme: "light" | "dark" | "system" }) {
  // 点 toast 任意位置就关掉：转给它自带的关闭按钮（需要 closeButton）。
  // toast 里的按钮 / 链接照常走自己的点击。
  const dismissOnClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest("button, a")) return;
    target
      .closest("[data-sonner-toast]")
      ?.querySelector<HTMLButtonElement>("[data-close-button]")
      ?.click();
  };

  return (
    <div className="contents" onClick={dismissOnClick}>
      <Toaster
        theme={theme}
        richColors
        closeButton
        position="top-right"
        className="toaster group"
        icons={{
          success: <CircleCheckIcon className="size-4" />,
          info: <InfoIcon className="size-4" />,
          warning: <TriangleAlertIcon className="size-4" />,
          error: <OctagonXIcon className="size-4" />,
          loading: <Loader2Icon className="size-4 animate-spin" />
        }}
        style={
          {
            "--normal-bg": "var(--popover)",
            "--normal-text": "var(--popover-foreground)",
            "--normal-border": "var(--border)",
            "--border-radius": "var(--radius)"
          } as CSSProperties
        }
        {...props}
      />
    </div>
  );
}
