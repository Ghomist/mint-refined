import type { Modifier } from "@dnd-kit/core";

/** Keep dragged rows on the vertical axis (avoids pulling in @dnd-kit/modifiers). */
export const restrictToVerticalAxis: Modifier = ({ transform }) => ({ ...transform, x: 0 });
