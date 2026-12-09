import { Check } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { ACCENTS, type AccentId } from "@/lib/rockoon-ui/theme";

/**
 * 主题色色板：点一下立即生效（useAccent 会走 View Transition 交叉淡化）。
 * 色块用预设的 h / c 直接画渐变，不依赖当前主题变量。
 */
export default function AccentPicker({
  value,
  onChange,
  labels
}: {
  value: AccentId;
  onChange: (id: AccentId) => void;
  /** 各预设的显示名（tooltip / aria-label），缺省用 id */
  labels?: Partial<Record<AccentId, string>>;
}) {
  return (
    <div role="radiogroup" className="flex flex-wrap items-center gap-2">
      {ACCENTS.map(a => {
        const active = a.id === value;
        const label = labels?.[a.id] ?? a.id;
        return (
          <Tooltip key={a.id}>
            <TooltipTrigger asChild>
              <button
                type="button"
                role="radio"
                aria-label={label}
                aria-checked={active}
                onClick={() => onChange(a.id)}
                className={cn(
                  "flex size-7 cursor-pointer items-center justify-center rounded-full ring-offset-2 ring-offset-card transition-all outline-none hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring",
                  active && "ring-2 ring-foreground/70"
                )}
                style={{
                  background: `linear-gradient(135deg, oklch(0.68 ${a.c} ${a.h}), oklch(0.5 ${a.c} ${a.h}))`
                }}
              >
                {active && <Check className="size-3.5 text-white" />}
              </button>
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
          </Tooltip>
        );
      })}
    </div>
  );
}
