import { Fragment, type ReactNode } from "react";
import { CircleHelp } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger
} from "@/components/ui/hover-card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";

/**
 * 声明式设置表单：左列标签（带可选的 ? 说明），右列控件，一行一项。
 * 适合「一堆开关 / 下拉」的设置页；复杂交互用 `custom` 自己渲染。
 *
 * ```tsx
 * const theme = usePref(s => s.theme);   // 订阅：值变了才会重渲染
 * <SchemaForm items={[
 *   { type: "select", label: "主题", field: field(theme, v => setPref({ theme: v })),
 *     options: [{ value: "auto", label: "跟随系统" }, ...] },
 *   { type: "switch", label: "启动时居中", tip: "...", field: ... },
 *   { type: "custom", label: "主题色", render: () => <AccentPicker ... /> },
 * ]} />
 * ```
 *
 * 注意：`field.get()` 只是读当前值，SchemaForm 自己不订阅 store。
 * 调用方必须订阅这些值（zustand selector），否则改了界面不动。
 */

/** 一个可读写的值（受控） */
export interface Field<T> {
  get: () => T;
  set: (value: T) => void;
}

/** 从「当前值 + setter」造一个 Field */
export const field = <T,>(value: T, set: (value: T) => void): Field<T> => ({
  get: () => value,
  set
});

/** 绑到对象的某个键，按不可变方式整体替换 */
export function fieldOf<T extends object, K extends keyof T>(
  obj: T,
  key: K,
  replace: (next: T) => void
): Field<T[K]> {
  return { get: () => obj[key], set: v => replace({ ...obj, [key]: v }) };
}

type Option<V> = { value: V; label: string };

interface Base {
  label: string;
  /** 标签旁边的 ? 悬停说明 */
  tip?: string;
  /** 不显示这一项（按平台 / 能力裁剪时比展开数组好读） */
  hidden?: boolean;
}

export type SchemaItem =
  | (Base & {
      type: "select";
      field: Field<any>;
      options: Option<string | number>[];
    })
  | (Base & { type: "input"; field: Field<string>; placeholder?: string })
  | (Base & { type: "switch"; field: Field<boolean> })
  | (Base & {
      type: "slider";
      field: Field<number>;
      min?: number;
      max?: number;
      step?: number;
      format?: (value: number) => string;
    })
  | (Base & { type: "number"; field: Field<number>; min?: number; max?: number })
  | (Base & {
      type: "number-pair";
      field: Field<number>;
      field2: Field<number>;
      separator?: string;
      /** 表示「未设置 / 自动」的哨兵值：显示为空 + placeholder，清空时写回它 */
      unset?: { value: number; placeholder: string };
    })
  | (Base & {
      type: "button";
      onClick: () => void;
      /** 按钮文字，默认用 label */
      text?: string;
    })
  | (Base & { type: "custom"; render: () => ReactNode });

/** 数字输入框：读不到 / 不是有限数（NaN）时显示空，而不是把 NaN 交给 <input> */
const numberValue = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) ? v : "";

/** 输入框清空 / 输入了非数字时不写回 NaN（写进配置文件会变成字符串 "NaN"） */
const parseNumber = (raw: string): number | undefined => {
  if (raw.trim() === "") return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
};

function Tip({ text }: { text: string }) {
  return (
    <HoverCard openDelay={200}>
      <HoverCardTrigger asChild>
        <button
          type="button"
          tabIndex={-1}
          aria-label={text}
          className="text-muted-foreground/70 transition-colors hover:text-foreground"
        >
          <CircleHelp className="size-3.5" />
        </button>
      </HoverCardTrigger>
      <HoverCardContent side="top" className="w-72 text-xs leading-relaxed">
        {text}
      </HoverCardContent>
    </HoverCard>
  );
}

function Control({ item }: { item: SchemaItem }) {
  switch (item.type) {
    case "select": {
      const current = item.field.get();
      return (
        <Select
          value={String(current)}
          onValueChange={v =>
            // 选项值是数字时按数字写回（Radix Select 只认字符串）
            item.field.set(typeof current === "number" ? Number(v) : v)
          }
        >
          <SelectTrigger className="w-full md:w-60">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {item.options.map(o => (
              <SelectItem key={String(o.value)} value={String(o.value)}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
    }
    case "input":
      return (
        <Input
          value={item.field.get() ?? ""}
          placeholder={item.placeholder}
          onChange={e => item.field.set(e.target.value)}
          className="md:max-w-80"
        />
      );
    case "switch":
      return (
        <Switch
          checked={!!item.field.get()}
          onCheckedChange={v => item.field.set(v)}
        />
      );
    case "slider": {
      const v = Number(item.field.get());
      return (
        <div className="flex w-full max-w-70 items-center gap-3">
          <Slider
            value={[v]}
            min={item.min ?? 0}
            max={item.max ?? 100}
            step={item.step ?? 1}
            className="flex-1"
            onValueChange={arr => item.field.set(arr[0])}
          />
          <span className="w-14 shrink-0 text-right text-xs tabular-nums">
            {item.format ? item.format(v) : v}
          </span>
        </div>
      );
    }
    case "number":
      return (
        <Input
          type="number"
          min={item.min}
          max={item.max}
          className="w-32"
          value={numberValue(item.field.get())}
          onChange={e => {
            const n = parseNumber(e.target.value);
            if (n !== undefined) item.field.set(n);
          }}
        />
      );
    case "number-pair":
      return (
        <>
          {[item.field, item.field2].map((f, i) => (
            <Fragment key={i}>
              {i === 1 && (
                <span className="text-muted-foreground">
                  {item.separator ?? "×"}
                </span>
              )}
              <Input
                type="number"
                className="w-28"
                placeholder={item.unset?.placeholder}
                value={
                  item.unset && f.get() === item.unset.value
                    ? ""
                    : numberValue(f.get())
                }
                onChange={e => {
                  const n = parseNumber(e.target.value);
                  if (n !== undefined) f.set(n);
                  else if (e.target.value === "" && item.unset)
                    f.set(item.unset.value);
                }}
              />
            </Fragment>
          ))}
        </>
      );
    case "button":
      return (
        <Button variant="outline" size="sm" onClick={item.onClick}>
          {item.text ?? item.label}
        </Button>
      );
    case "custom":
      return <>{item.render()}</>;
  }
}

export default function SchemaForm({ items }: { items: SchemaItem[] }) {
  return (
    // 标签列宽度：容器的 35%，夹在 140~360px 之间（纯 CSS，不用 ResizeObserver）
    <div className="@container flex flex-col">
      {items
        .filter(item => !item.hidden)
        .map((item, i) => (
          <div
            key={`${item.type}-${item.label}-${i}`}
            className="flex flex-col gap-2 border-b py-3 last:border-b-0 @md:grid @md:grid-cols-[clamp(140px,35%,360px)_1fr] @md:items-center @md:gap-0"
          >
            <div className="flex items-center gap-1 @md:pr-4">
              <Label className="text-sm font-medium">{item.label}</Label>
              {item.tip && <Tip text={item.tip} />}
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <Control item={item} />
            </div>
          </div>
        ))}
    </div>
  );
}
