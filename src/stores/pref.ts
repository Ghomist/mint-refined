import { create } from "zustand";
import { persist } from "zustand/middleware";
import { ACCENTS, type AccentId, type ThemeMode } from "@/lib/rockoon-ui/theme";
import { BACKGROUNDS, type BackgroundId } from "@/components/backgrounds/AppBackground";

export type LangPref = "auto" | "zh-CN" | "en";

interface Pref {
  theme: ThemeMode;
  accent: AccentId;
  background: BackgroundId;
  sidebarCollapsed: boolean;
  route: string;
  lang: LangPref;
}

const defaults: Pref = {
  theme: "auto",
  accent: "slate",
  background: "dots",
  sidebarCollapsed: false,
  route: "/home",
  lang: "auto"
};

export const usePref = create<Pref>()(
  persist(() => defaults, {
    name: "mint-refined-pref",
    merge: (persisted, current) => {
      const p = { ...current, ...(persisted as Partial<Pref>) };
      if (!["auto", "light", "dark"].includes(p.theme)) p.theme = defaults.theme;
      if (!ACCENTS.some(a => a.id === p.accent)) p.accent = defaults.accent;
      if (!(p.background in BACKGROUNDS)) p.background = defaults.background;
      if (!["auto", "zh-CN", "en"].includes(p.lang)) p.lang = defaults.lang;
      return p;
    }
  })
);

export const setPref = (patch: Partial<Pref>) => usePref.setState(patch);
