import { OnFileDrop, OnFileDropOff } from "@/wailsjs/runtime/runtime";
import { inWails } from "@/lib/rockoon-ui/platform";

/** Files dragged onto the window. Returns an unsubscribe function. */
export function onFileDrop(cb: (paths: string[]) => void): () => void {
  if (!inWails) return () => {};
  OnFileDrop((_x, _y, paths) => {
    if (Array.isArray(paths) && paths.length > 0) cb(paths);
  }, false);
  return () => OnFileDropOff();
}
