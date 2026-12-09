import "./index.css";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import App from "./App";
import { setPref } from "@/stores/pref";

// Screenshots / previews: ?route=/mods&theme=dark&accent=rose&lang=en
const q = new URLSearchParams(location.search);
if (q.get("route")) setPref({ route: q.get("route")! });
const theme = q.get("theme");
if (theme === "light" || theme === "dark" || theme === "auto") setPref({ theme });
const accent = q.get("accent");
if (accent) setPref({ accent: accent as never });
const lang = q.get("lang");
if (lang === "en" || lang === "zh-CN") setPref({ lang });

// Desktop feel: no WebView context menu in production builds.
document.addEventListener("contextmenu", e => {
  if (!import.meta.env.DEV) e.preventDefault();
});

createRoot(document.getElementById("root")!).render(
  <MemoryRouter>
    <App />
  </MemoryRouter>
);
