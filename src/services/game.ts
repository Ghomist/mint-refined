import { backend, errorText } from "@/backend";
import { refreshLaunch, setInstallation, useApp } from "@/stores/app";
import { openDialog } from "@/platform/dialog";
import { dialog, message } from "@/lib/rockoon-ui/feedback";
import { t } from "@/i18n";

/** Let the user pick the game folder (or exe / pak) and save it. */
export async function chooseGameFolder() {
  const [dir] = await openDialog({ title: t("game.chooseTitle"), directory: true });
  if (!dir) return;
  await setGamePath(dir);
}

export async function setGamePath(p: string) {
  try {
    setInstallation(await backend.setGamePath(p));
    message.success(t("game.set"));
    return true;
  } catch (e) {
    message.error(t("game.invalid"), { description: errorText(e) });
    return false;
  }
}

/**
 * Add -disablemodding to DRG's Steam launch options. Steam rewrites its config
 * on exit, so a running Steam has to be closed (and is restarted) — ask first.
 */
export async function applyLaunchOption() {
  const st = useApp.getState().launch ?? (await backend.launchStatus());
  if (st.steamRunning) {
    const ok = await dialog.confirm({
      title: t("launch.confirmTitle"),
      content: t("launch.confirmBody"),
      confirmText: t("launch.confirmOk"),
      cancelText: t("common.cancel")
    });
    if (!ok) return;
  }
  const toast = message.loading(st.steamRunning ? t("launch.closingSteam") : t("launch.applying"));
  try {
    const next = await backend.applyLaunchOption();
    useApp.setState({ launch: next });
    toast.destroy();
    message.success(t("launch.done"));
  } catch (e) {
    toast.destroy();
    message.error(t("launch.failed"), { description: errorText(e) });
    void refreshLaunch();
  }
}

export async function launchGame() {
  try {
    await backend.launchGame();
    if (useApp.getState().launch?.configured === false) message.info(t("launch.onceHint"));
  } catch (e) {
    message.error(t("launch.launchFailed"), { description: errorText(e) });
  }
}
