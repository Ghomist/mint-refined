import { create } from "zustand";
import type { InstallFailure, InstallProgress, InstallState } from "@/backend";

interface InstallStore {
  running: boolean;
  progress: InstallProgress | null;
  failure: InstallFailure | null;
  done: InstallState | null;
  /** Progress dialog visible. */
  open: boolean;
}

export const useInstall = create<InstallStore>(() => ({
  running: false,
  progress: null,
  failure: null,
  done: null,
  open: false
}));
