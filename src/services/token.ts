import { create } from "zustand";
import { backend, errorText } from "@/backend";
import { setToken } from "@/stores/app";
import { currentLang, t } from "@/i18n";
import { message } from "@/lib/rockoon-ui/feedback";
import { offerSubscriptions } from "@/services/subscriptions";

interface TokenDialogState {
  open: boolean;
  /** Why the dialog was opened: first setup, or the saved token stopped working. */
  reason: "setup" | "expired";
  /** Which helper is currently waiting for a token. */
  waiting: "login" | "clipboard" | null;
}

export const useTokenDialog = create<TokenDialogState>(() => ({ open: false, reason: "setup", waiting: null }));

export function openTokenDialog(reason: TokenDialogState["reason"] = "setup") {
  useTokenDialog.setState({ open: true, reason });
}

export function closeTokenDialog() {
  const w = useTokenDialog.getState().waiting;
  if (w === "clipboard") void backend.stopTokenWatch();
  useTokenDialog.setState({ open: false, waiting: null });
}

export async function startLogin() {
  try {
    await backend.startLoginWindow(currentLang());
    useTokenDialog.setState({ waiting: "login" });
  } catch (e) {
    message.error(t("token.loginFailed"), { description: errorText(e) });
  }
}

export async function startBrowserFlow() {
  await backend.openTokenPage();
  useTokenDialog.setState({ waiting: "clipboard" });
}

/** Returns true when the token was accepted. */
export async function submitToken(text: string): Promise<boolean> {
  try {
    const st = await backend.setToken(text);
    setToken(st);
    message.success(t("token.captured", { user: st.username }));
    useTokenDialog.setState({ open: false, waiting: null });
    void offerSubscriptions();
    return true;
  } catch (e) {
    const msg = errorText(e);
    message.error(t(msg.includes("11005") ? "token.expired" : "token.invalid"), { description: msg });
    return false;
  }
}
