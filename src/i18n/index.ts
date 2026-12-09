import { usePref } from "@/stores/pref";

const modules = import.meta.glob("./languages/*.json", { eager: true }) as Record<
  string,
  { default: Record<string, unknown> }
>;
const messages: Record<string, Record<string, unknown>> = {};
for (const path in modules) {
  const lang = path.match(/([\w-]+)\.json$/)![1];
  messages[lang] = modules[path].default ?? modules[path];
}

export type Lang = "zh-CN" | "en";
export const LANGS: { value: Lang; label: string }[] = [
  { value: "zh-CN", label: "简体中文" },
  { value: "en", label: "English" }
];

type Params = Record<string, string | number>;

function lookup(lang: string, key: string): string | undefined {
  let cur: unknown = messages[lang];
  for (const part of key.split(".")) {
    if (cur && typeof cur === "object" && part in (cur as object)) cur = (cur as Record<string, unknown>)[part];
    else return undefined;
  }
  return typeof cur === "string" ? cur : undefined;
}

export function systemLang(): Lang {
  return navigator.language.toLowerCase().startsWith("zh") ? "zh-CN" : "en";
}

/** Effective language (resolves "auto"). */
export function currentLang(): Lang {
  const l = usePref.getState().lang;
  return l === "auto" ? systemLang() : l;
}

function translate(lang: Lang, key: string, params?: Params): string {
  const s = lookup(lang, key) ?? lookup("en", key) ?? key;
  if (!params) return s;
  return s.replace(/\{(\w+)\}/g, (_, k) => (params[k] !== undefined ? String(params[k]) : `{${k}}`));
}

/** Translate outside React (services, toasts). */
export const t = (key: string, params?: Params) => translate(currentLang(), key, params);

/** Translate inside components; re-renders when the language changes. */
export function useT() {
  const pref = usePref(s => s.lang);
  const lang: Lang = pref === "auto" ? systemLang() : pref;
  return (key: string, params?: Params) => translate(lang, key, params);
}
