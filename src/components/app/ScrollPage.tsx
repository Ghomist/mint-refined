import type { ComponentType, ReactNode, Ref } from "react";
import { cn } from "@/lib/utils";
import PageHeader from "./PageHeader";

/**
 * 表单页 / 概览页的骨架：
 *
 * ```
 * ┌ nav? ┬ PageHeader（固定，不随内容滚动）──────────┐
 * │      ├ 滚动容器（只有这里滚）                    │
 * │      │   居中限宽的 .stagger 内容：FormSection… │
 * └──────┴────────────────────────────────────────────┘
 * ```
 *
 * 页头在滚动容器**外面**，而不是 sticky + 半透明模糊：后者在 WebView 里每滚一帧都要
 * 重绘模糊层，长表单明显卡顿（Rockoon 实测）。左侧目录同理放在滚动容器外，并 contain。
 *
 * ```tsx
 * const scrollRef = useRef<HTMLDivElement>(null);
 * const active = useScrollSpy(ids, scrollRef);
 * <ScrollPage icon={Settings2} title="设置" scrollRef={scrollRef}
 *   nav={<SectionNav items={items} activeId={active} onSelect={scrollToSection} />}>
 *   <FormSection id="appearance" ...>...</FormSection>
 * </ScrollPage>
 * ```
 */
export default function ScrollPage({
  icon,
  title,
  subtitle,
  actions,
  nav,
  scrollRef,
  width,
  children
}: {
  icon?: ComponentType<{ className?: string }>;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  /** 左侧目录（一般是 <SectionNav>），宽 w-48，md 以下隐藏 */
  nav?: ReactNode;
  /** 滚动容器的 ref（给 useScrollSpy） */
  scrollRef?: Ref<HTMLDivElement>;
  /** 内容最大宽度，默认有目录 max-w-4xl、没有 max-w-3xl */
  width?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex h-full overflow-hidden">
      {nav && (
        <aside className="hidden w-48 shrink-0 flex-col overflow-y-auto border-r bg-background/85 contain-strict lg:flex">
          {nav}
        </aside>
      )}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <PageHeader
          icon={icon}
          title={title}
          subtitle={subtitle}
          actions={actions}
        />
        <div
          ref={scrollRef}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
        >
          <div
            className={cn(
              "stagger mx-auto flex w-full flex-col gap-4 p-5 lg:p-6",
              width ?? (nav ? "max-w-4xl" : "max-w-3xl")
            )}
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
