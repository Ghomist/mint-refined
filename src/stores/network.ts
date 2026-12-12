import { create } from "zustand";
import { backend, type NetResult } from "@/backend";

/** Latency above this counts as slow. */
export const SLOW_MS = 1500;

export type NetGroup = "modio" | "github";
export type NetVerdict = "ok" | "slow" | "partial" | "down";

interface NetState {
  results: NetResult[] | null;
  running: boolean;
  /** When the last check finished (ms since epoch). */
  at: number;
}

export const useNetwork = create<NetState>(() => ({ results: null, running: false, at: 0 }));

/** Probes mod.io and GitHub. Shared by the Overview card, the Network page and the sidebar dot. */
export async function runNetworkCheck() {
  if (useNetwork.getState().running) return;
  useNetwork.setState({ running: true });
  try {
    useNetwork.setState({ results: await backend.networkCheck(), at: Date.now() });
  } catch {
    /* keep previous */
  } finally {
    useNetwork.setState({ running: false });
  }
}

export function groupRows(results: NetResult[] | null, g: NetGroup) {
  return results?.filter(r => r.group === g) ?? null;
}

export function verdict(rows: NetResult[] | null): NetVerdict | null {
  if (!rows?.length) return null;
  const ok = rows.filter(r => r.ok);
  if (ok.length === 0) return "down";
  if (ok.length < rows.length) return "partial";
  return ok.some(r => r.latencyMs > SLOW_MS) ? "slow" : "ok";
}

/** Verdict for one group, re-rendering when results change. */
export function useVerdict(g: NetGroup) {
  return useNetwork(s => verdict(groupRows(s.results, g)));
}
