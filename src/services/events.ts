import { offerSubscriptions } from "@/services/subscriptions";
import { listen } from "@/platform/events";
import type { InstallFailure, InstallProgress, InstallState, TokenStatus } from "@/backend";
import { useInstall } from "@/stores/install";
import { refreshGame, setToken, useApp } from "@/stores/app";
import { refreshLocalMods } from "@/stores/mods";
import { useTokenDialog } from "@/services/token";
import { message } from "@/lib/rockoon-ui/feedback";
import { t } from "@/i18n";

/** Wire backend events to stores. Call once at startup. */
export function initEvents(): () => void {
  let frame = 0;
  let pending: InstallProgress | null = null;
  const offs = [
    listen<InstallProgress>("install:progress", p => {
      // rAF-throttle: downloads report very often
      pending = p;
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0;
          useInstall.setState({ progress: pending });
        });
    }),
    listen<InstallState>("install:done", st => {
      useInstall.setState({ running: false, done: st, failure: null });
      void refreshGame();
    }),
    listen<InstallFailure>("install:error", f => {
      useInstall.setState({ running: false, failure: f });
      void refreshGame();
      if (f.authError) useTokenDialog.setState({ open: true, reason: "expired" });
    }),
    listen<TokenStatus>("token:captured", st => {
      setToken(st);
      useTokenDialog.setState({ waiting: null, open: false });
      message.success(t("token.captured", { user: st.username }));
      void offerSubscriptions();
    }),
    listen("token:watch-ended", () => {
      if (useTokenDialog.getState().waiting === "clipboard") useTokenDialog.setState({ waiting: null });
    }),
    listen<{ error: string }>("token:login-ended", e => {
      if (useTokenDialog.getState().waiting === "login") {
        useTokenDialog.setState({ waiting: null });
        if (e?.error && !e.error.includes("closed")) message.error(t("token.loginFailed"), { description: e.error });
      }
    })
  ];
  // Local mod files may have been rebuilt in another tool: re-check on focus.
  const onFocus = () => {
    const { profiles } = useApp.getState();
    const p = profiles?.profiles.find(x => x.name === profiles.active);
    if (!p?.mods.length) return;
    void refreshLocalMods(p.mods.map(m => m.url)).then(() => refreshGame());
  };
  window.addEventListener("focus", onFocus);
  offs.push(() => window.removeEventListener("focus", onFocus));

  return () => offs.forEach(off => off());
}
