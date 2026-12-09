import { EventsOn } from "@/wailsjs/runtime/runtime";
import { inWails } from "@/lib/rockoon-ui/platform";

export type UnlistenFn = () => void;

/** Subscribe to a backend event. Outside Wails (browser preview) it is a no-op. */
export function listen<T>(event: string, handler: (payload: T) => void): UnlistenFn {
  if (!inWails) return () => {};
  return EventsOn(event, (payload: T) => handler(payload));
}
