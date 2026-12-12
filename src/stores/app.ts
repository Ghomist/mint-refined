import { create } from "zustand";
import {
  backend,
  type GameState,
  type Release,
  type LaunchStatus,
  type Installation,
  type ProfilesData,
  type SettingsView,
  type TokenStatus
} from "@/backend";

interface AppState {
  booted: boolean;
  version: string;
  settings: SettingsView | null;
  installation: Installation | null;
  profiles: ProfilesData | null;
  legacyAvailable: boolean;
  lints: string[];
  dataDir: string;
  cacheDir: string;
  game: GameState | null;
  /** Steam launch option (-disablemodding) state; null = unknown / not loaded. */
  launch: LaunchStatus | null;
  /** Result of the last token check (null = not checked yet). */
  token: TokenStatus | null;
  tokenChecking: boolean;
  /** Last app update check (null = not checked). */
  appUpdate: Release | null;
}

export const useApp = create<AppState>(() => ({
  booted: false,
  version: "",
  settings: null,
  installation: null,
  profiles: null,
  legacyAvailable: false,
  lints: [],
  dataDir: "",
  cacheDir: "",
  game: null,
  launch: null,
  token: null,
  tokenChecking: false,
  appUpdate: null
}));

export async function initApp() {
  const b = await backend.bootstrap();
  useApp.setState({
    booted: true,
    version: b.version,
    settings: b.settings,
    installation: b.installation ?? null,
    profiles: b.profiles,
    legacyAvailable: b.legacyAvailable,
    lints: b.lints,
    dataDir: b.dirs.data,
    cacheDir: b.dirs.cache
  });
  void refreshGame();
  void checkToken();
}

export async function refreshGame() {
  void refreshLaunch();
  try {
    useApp.setState({ game: await backend.gameState() });
  } catch {
    /* keep previous */
  }
}

export async function refreshLaunch() {
  try {
    useApp.setState({ launch: await backend.launchStatus() });
  } catch {
    /* keep previous */
  }
}

export async function checkToken() {
  if (!useApp.getState().settings?.hasToken) {
    useApp.setState({ token: { hasToken: false, valid: false, username: "", problem: "missing", message: "" } });
    return;
  }
  useApp.setState({ tokenChecking: true });
  try {
    useApp.setState({ token: await backend.checkToken() });
  } finally {
    useApp.setState({ tokenChecking: false });
  }
}

export function setToken(st: TokenStatus) {
  const s = useApp.getState().settings;
  useApp.setState({
    token: st,
    settings: s ? ({ ...s, hasToken: st.hasToken, modioUser: st.username } as SettingsView) : s
  });
}

export function setProfiles(p: ProfilesData) {
  useApp.setState({ profiles: p });
  void refreshGame();
}

export function setInstallation(i: Installation | null) {
  const s = useApp.getState().settings;
  useApp.setState({
    installation: i,
    settings: s && i ? ({ ...s, gamePak: mainPak(i) } as SettingsView) : s
  });
  void refreshGame();
}

function mainPak(i: Installation) {
  const name = i.kind === "xbox" ? "FSD-WinGDK.pak" : "FSD-WindowsNoEditor.pak";
  return `${i.root}\\Content\\Paks\\${name}`;
}

/** Active profile (falls back to the first one). */
export function useActiveProfile() {
  return useApp(s => s.profiles?.profiles.find(p => p.name === s.profiles?.active) ?? s.profiles?.profiles[0] ?? null);
}
