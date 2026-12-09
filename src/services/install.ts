import { backend, errorText } from "@/backend";
import { useInstall } from "@/stores/install";
import { refreshGame, useApp } from "@/stores/app";
import { dialog, message } from "@/lib/rockoon-ui/feedback";
import { t } from "@/i18n";

export async function startInstall() {
  if (!useApp.getState().installation) {
    message.error(t("install.noGame"));
    return;
  }
  useInstall.setState({ running: true, open: true, progress: null, failure: null, done: null });
  try {
    await backend.install();
  } catch (e) {
    useInstall.setState({ running: false, failure: { modUrl: "", message: errorText(e), authError: false } });
  }
}

export function cancelInstall() {
  void backend.cancel();
}

export async function uninstallAll() {
  const ok = await dialog.confirm({
    title: t("uninstall.title"),
    content: t("uninstall.content"),
    confirmText: t("uninstall.confirm"),
    cancelText: t("common.cancel"),
    destructive: true
  });
  if (!ok) return;
  try {
    await backend.uninstall();
    message.success(t("uninstall.done"));
  } catch (e) {
    message.error(t("uninstall.failed"), { description: errorText(e) });
  }
  void refreshGame();
}
