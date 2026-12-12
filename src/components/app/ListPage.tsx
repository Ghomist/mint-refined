import type { ComponentType, ReactNode, UIEvent } from "react";
import { Loader2 } from "lucide-react";
import PageHeader from "./PageHeader";

/**
 * 列表类页面的骨架：固定的 PageHeader + 可滚动的行列表（行之间分隔线、依次滑入）。
 * 行用 <ListRow>，空列表用 <EmptyState>。
 *
 * 加载 / 空状态由这里统一处理，页面里不用再写三元表达式：
 * ```tsx
 * <ListPage icon={Music} title="音乐" subtitle={`${n} 首`} loading={loading}
 *           empty={files.length === 0 && <EmptyState title="还没有音乐" />}>
 *   {files.map(f => <ListRow key={f.name} ... />)}
 * </ListPage>
 * ```
 */
export default function ListPage({
  icon,
  title,
  subtitle,
  actions,
  loading,
  empty,
  onScroll,
  layout = "list",
  footer,
  banner,
  children
}: {
  icon?: ComponentType<{ className?: string }>;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  /** 首次加载中：显示居中的转圈，不渲染 children */
  loading?: boolean;
  /** 传了（且非 false）就显示它而不是列表，一般是 <EmptyState /> */
  empty?: ReactNode;
  onScroll?: (e: UIEvent<HTMLDivElement>) => void;
  /** list：分隔线行列表；grid：自适应卡片网格（卡片自己画边框） */
  layout?: "list" | "grid";
  /** 列表 / 网格之后的内容（比如「加载更多」） */
  footer?: ReactNode;
  /** 页头下面、列表上面的一条提示（不随列表滚动） */
  banner?: ReactNode;
  children?: ReactNode;
}) {
  const showEmpty = !loading && empty != null && empty !== false;
  return (
    <div className="flex h-full flex-col overflow-hidden">
      <PageHeader icon={icon} title={title} subtitle={subtitle} actions={actions} />
      {banner}
      {/* bg-background/70：背景动效隐约透出来，但不影响阅读 */}
      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-background/70"
        onScroll={onScroll}
      >
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="size-6 animate-spin text-muted-foreground" />
          </div>
        ) : showEmpty ? (
          empty
        ) : (
          <>
            {layout === "grid" ? (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(12.5rem,1fr))] gap-4 p-5">{children}</div>
            ) : (
              <div className="stagger-rows divide-y divide-border/50">{children}</div>
            )}
            {footer}
          </>
        )}
      </div>
    </div>
  );
}
