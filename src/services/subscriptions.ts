import { create } from "zustand";
import { backend, errorText, type SubscribedMod } from "@/backend";
import { useApp } from "@/stores/app";
import { addMods } from "@/services/profile";
import { message } from "@/lib/rockoon-ui/feedback";
import { t } from "@/i18n";

interface SubsState {
  open: boolean;
  loading: boolean;
  /** Opened automatically right after a token was saved. */
  auto: boolean;
  items: SubscribedMod[] | null;
  selected: Record<string, boolean>;
  importing: boolean;
}

export const useSubs = create<SubsState>(() => ({
  open: false,
  loading: false,
  auto: false,
  items: null,
  selected: {},
  importing: false
}));

const activeProfile = () => useApp.getState().profiles?.active ?? "";

async function load(): Promise<SubscribedMod[] | null> {
  try {
    const items = await backend.subscriptions(activeProfile());
    const selected: Record<string, boolean> = {};
    for (const m of items) if (!m.inProfile) selected[m.url] = true;
    useSubs.setState({ items, selected });
    return items;
  } catch (e) {
    useSubs.setState({ items: [] });
    message.error(t("subs.loadFailed"), { description: errorText(e) });
    return null;
  } finally {
    useSubs.setState({ loading: false });
  }
}

/** Manual entry point (Mods page toolbar). */
export async function openSubscriptions() {
  useSubs.setState({ open: true, auto: false, loading: true, items: null, selected: {} });
  await load();
}

/**
 * Called after a token was saved: if the user has subscribed mods that are not
 * in the active profile yet, offer to import them. Stays silent otherwise.
 */
export async function offerSubscriptions() {
  if (useSubs.getState().open) return;
  useSubs.setState({ loading: true, auto: true, items: null, selected: {} });
  let items: SubscribedMod[];
  try {
    items = await backend.subscriptions(activeProfile());
  } catch {
    useSubs.setState({ loading: false });
    return;
  }
  const fresh = items.filter(m => !m.inProfile);
  if (!fresh.length) {
    useSubs.setState({ loading: false });
    return;
  }
  const selected: Record<string, boolean> = {};
  for (const m of fresh) selected[m.url] = true;
  useSubs.setState({ open: true, loading: false, items, selected });
}

export function closeSubscriptions() {
  if (useSubs.getState().importing) return;
  useSubs.setState({ open: false });
}

export function toggleSub(url: string, on: boolean) {
  useSubs.setState(s => ({ selected: { ...s.selected, [url]: on } }));
}

export function selectAllSubs(on: boolean) {
  const items = useSubs.getState().items ?? [];
  const selected: Record<string, boolean> = {};
  if (on) for (const m of items) if (!m.inProfile) selected[m.url] = true;
  useSubs.setState({ selected });
}

export async function importSelectedSubs() {
  const { selected } = useSubs.getState();
  const urls = Object.keys(selected).filter(u => selected[u]);
  if (!urls.length) return;
  useSubs.setState({ importing: true });
  const ok = await addMods(urls);
  useSubs.setState({ importing: false });
  if (ok) useSubs.setState({ open: false });
}
