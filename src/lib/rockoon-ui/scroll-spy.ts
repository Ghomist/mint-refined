import { useEffect, useState, type RefObject } from "react";

/**
 * 长表单页的「当前看到哪一节」：配合 SectionNav 高亮左侧目录。
 *
 * @param ids   各节根元素的 id（FormSection 的 id），按页面顺序
 * @param root  滚动容器；不传就是视口
 */
export function useScrollSpy(
  ids: string[],
  root?: RefObject<HTMLElement | null>
): string | undefined {
  const [active, setActive] = useState<string | undefined>(ids[0]);
  const key = ids.join("|");

  useEffect(() => {
    const els = ids
      .map(id => document.getElementById(id))
      .filter((el): el is HTMLElement => !!el);
    if (!els.length) return;

    const visible = new Map<string, boolean>();
    const io = new IntersectionObserver(
      entries => {
        for (const e of entries) visible.set(e.target.id, e.isIntersecting);
        // 取最靠上的一节；滚到底时最后一节可能永远到不了顶部，那就取可见的最后一节
        const container = root?.current;
        const atBottom =
          !!container &&
          container.scrollTop + container.clientHeight >=
            container.scrollHeight - 2;
        const shown = ids.filter(id => visible.get(id));
        if (shown.length)
          setActive(atBottom ? shown[shown.length - 1] : shown[0]);
      },
      // 顶部 20% 以下、底部 55% 以上这条带子算「正在看」
      { root: root?.current ?? null, rootMargin: "-20% 0px -55% 0px" }
    );
    els.forEach(el => io.observe(el));
    return () => io.disconnect();
    // ids 按内容比较
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, root]);

  return active;
}

/** 平滑滚到某一节（FormSection 自带 scroll-mt-4，不会顶死在边上） */
export function scrollToSection(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}
