import { create } from "zustand";
import { backend, type Inspection, type Resolved } from "@/backend";

interface ModsState {
  /** url -> resolved metadata */
  resolved: Record<string, Resolved>;
  inspections: Record<string, Inspection>;
  resolving: boolean;
  checkingUpdates: boolean;
}

export const useMods = create<ModsState>(() => ({
  resolved: {},
  inspections: {},
  resolving: false,
  checkingUpdates: false
}));

let seq = 0;

/**
 * Resolve urls: first from cache (instant), then online for anything missing.
 * Later calls supersede earlier ones.
 */
export async function resolveMods(urls: string[], forceOnline = false) {
  if (urls.length === 0) return;
  const id = ++seq;
  const merge = (list: Resolved[]) => {
    if (id !== seq) return;
    const next = { ...useMods.getState().resolved };
    for (const r of list) next[r.url] = r;
    useMods.setState({ resolved: next });
  };
  merge(await backend.resolve(urls, false));
  const cur = useMods.getState().resolved;
  const missing = forceOnline ? urls : urls.filter(u => !cur[u] || (cur[u].error && !cur[u].cached));
  if (missing.length === 0) return;
  useMods.setState({ resolving: true });
  try {
    merge(await backend.resolve(missing, true));
  } finally {
    if (id === seq) useMods.setState({ resolving: false });
  }
}

export async function inspectMods(urls: string[]) {
  const res = await backend.inspect(urls);
  useMods.setState({ inspections: { ...useMods.getState().inspections, ...res } });
  return res;
}

/**
 * True when a mod.io mod has a newer file than the one it is pinned to, or a
 * local file mod changed on disk since it was last applied.
 */
export function hasUpdate(r: Resolved | undefined) {
  if (!r) return false;
  if (r.localUpdated) return true;
  return r.pinned && r.latestFileId !== 0 && r.latestFileId !== r.fileId;
}

/** Re-stat local file mods (cheap) so edits made elsewhere show up right away. */
export async function refreshLocalMods(urls: string[]) {
  const local = urls.filter(u => {
    const r = useMods.getState().resolved[u];
    return r ? r.provider === "file" : !/^https?:\/\//i.test(u);
  });
  if (!local.length) return;
  const list = await backend.resolve(local, false);
  const next = { ...useMods.getState().resolved };
  for (const r of list) next[r.url] = r;
  useMods.setState({ resolved: next });
}

/** A downloaded/local mod that only overrides assets (no init actors / registry). */
export function isPure(i: Inspection | undefined) {
  return !!i && !i.error && i.pakCount === 1 && !i.hasInitSpacerig && !i.hasInitCave && !i.hasAssetRegistry;
}
