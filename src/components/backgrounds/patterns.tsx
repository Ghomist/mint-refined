import { useId } from "react";

/*
 * 背景图案。颜色一律取 var(--primary)（Tailwind 的 primary），跟着主题色 / 明暗走；
 * 透明度压得很低，只当氛围，不抢内容。动画都很慢（几十秒一圈），
 * 窗口不在前台时由 <html data-idle> 暂停，系统开了「减少动态效果」就停。
 *
 * 新背景的规则：
 * - 动整层用 CSS transform（.bg-drift-*），不要用 SMIL / 每帧改 SVG 属性；
 * - 柔边用 radial-gradient，不用大半径 filter: blur；会动的层加 will-change-transform；
 * - JS 驱动的（canvas、定时器）在 AppBackground 里登记到 SCRIPTED，失焦时整个卸掉；
 * - canvas 拿不到 oklch，用 usePrimaryColor() 取 hex。
 */

/**
 * 极光：几团很淡的主色光晕缓慢漂移；后两团把色相偏开一点，避免单调。
 * 用 radial-gradient 画柔边，**不要用 filter: blur(100px+)**：超大半径模糊在 WebView 里
 * 每帧重算，漂移动画和页面滚动都会卡。
 */
export function AuroraBackground() {
  const blob = (color: string) => ({
    background: `radial-gradient(circle, ${color} 0%, transparent 68%)`
  });
  return (
    <div className="absolute inset-0 overflow-hidden contain-strict">
      <div
        className="bg-drift-a absolute -top-[30%] -left-[15%] size-[78vmax] rounded-full opacity-[0.14] will-change-transform dark:opacity-[0.16]"
        style={blob("var(--primary)")}
      />
      <div
        className="bg-drift-b absolute -right-[20%] -bottom-[35%] size-[72vmax] rounded-full opacity-[0.12] will-change-transform dark:opacity-[0.13]"
        style={blob("oklch(from var(--primary) l c calc(h + 55))")}
      />
      <div
        className="bg-drift-c absolute top-[28%] left-[38%] size-[42vmax] rounded-full opacity-[0.09] will-change-transform dark:opacity-[0.1]"
        style={blob("oklch(from var(--primary) l c calc(h - 40))")}
      />
    </div>
  );
}

/** 等距方块阵列（静止）：顶面最亮、左侧面次之，有一点立体感；四周用 mask 渐隐 */
export function IsometricBackground({ size = 34 }: { size?: number }) {
  const id = useId().replace(/:/g, "");
  const a = size;
  const W = a * Math.sqrt(3);
  const H = 3 * a;

  const cube = (cx: number, cy: number) => {
    const top = `${cx},${cy - a}`;
    const ur = `${cx + W / 2},${cy - a / 2}`;
    const lr = `${cx + W / 2},${cy + a / 2}`;
    const bottom = `${cx},${cy + a}`;
    const ll = `${cx - W / 2},${cy + a / 2}`;
    const ul = `${cx - W / 2},${cy - a / 2}`;
    const c = `${cx},${cy}`;
    return (
      <g key={`${cx}-${cy}`}>
        <polygon
          points={`${top} ${ur} ${c} ${ul}`}
          className="fill-primary/[0.025] dark:fill-primary/[0.03]"
        />
        <polygon
          points={`${ul} ${c} ${bottom} ${ll}`}
          className="fill-primary/[0.01] dark:fill-primary/[0.015]"
        />
        <polygon points={`${top} ${ur} ${lr} ${bottom} ${ll} ${ul}`} fill="none" />
        <polyline points={`${ul} ${c} ${ur}`} fill="none" />
        <line x1={cx} y1={cy} x2={cx} y2={cy + a} />
      </g>
    );
  };

  return (
    <svg
      className="absolute inset-0 size-full stroke-primary/[0.055] [mask-image:radial-gradient(ellipse_75%_70%_at_50%_45%,black,transparent)] dark:stroke-primary/[0.06]"
      strokeWidth={1}
    >
      <defs>
        <pattern id={id} width={W} height={H} patternUnits="userSpaceOnUse">
          {cube(W / 2, a)}
          {cube(0, 2.5 * a)}
          {cube(W, 2.5 * a)}
          {cube(0, -0.5 * a)}
          {cube(W, -0.5 * a)}
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} stroke="none" />
    </svg>
  );
}

/** 点阵（静止，最省资源）：中间实、四周渐隐 */
export function DotsBackground({ gap = 22 }: { gap?: number }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg className="absolute inset-0 size-full fill-primary/[0.18] [mask-image:radial-gradient(ellipse_70%_65%_at_50%_40%,black,transparent)] dark:fill-primary/[0.22]">
      <defs>
        <pattern id={id} width={gap} height={gap} patternUnits="userSpaceOnUse">
          <circle cx={gap / 2} cy={gap / 2} r={1} />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}
