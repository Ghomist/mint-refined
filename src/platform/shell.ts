import { OpenExternal, RevealPath, ClipboardSetText } from "@/wailsjs/go/app/App";

/** Open a URL in the system browser. */
export const openUrl = (url: string) => OpenExternal(url);
/** Show a file or folder in the file manager. */
export const revealPath = (path: string) => RevealPath(path);
export const copyText = (text: string) => ClipboardSetText(text);
