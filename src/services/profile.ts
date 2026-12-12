import { openDialog } from "@/platform/dialog";
import { backend, errorText, type ModEntry } from "@/backend";
import { setProfiles, useApp } from "@/stores/app";
import { resolveMods } from "@/stores/mods";
import { dialog, message } from "@/lib/rockoon-ui/feedback";
import { openTokenDialog } from "@/services/token";
import { startInstall } from "@/services/install";
import { t } from "@/i18n";

const active = () => {
  const p = useApp.getState().profiles;
  return p?.profiles.find(x => x.name === p.active) ?? null;
};

async function save(mods: ModEntry[]) {
  const p = active();
  if (!p) return;
  // optimistic: update immediately, then persist
  const data = useApp.getState().profiles!;
  useApp.setState({
    profiles: { ...data, profiles: data.profiles.map(x => (x.name === p.name ? { ...x, mods } : x)) } as typeof data
  });
  try {
    setProfiles(await backend.setMods(p.name, mods));
  } catch (e) {
    message.error(t("mods.saveFailed"), { description: errorText(e) });
    setProfiles(data);
  }
}

export function updateMod(url: string, patch: Partial<ModEntry>) {
  const p = active();
  if (p) void save(p.mods.map(m => (m.url === url ? ({ ...m, ...patch } as ModEntry) : m)));
}

export function reorderMods(urls: string[]) {
  const p = active();
  if (!p) return;
  const byUrl = new Map(p.mods.map(m => [m.url, m]));
  void save(urls.map(u => byUrl.get(u)!).filter(Boolean));
}

export function setAllEnabled(enabled: boolean) {
  const p = active();
  if (p) void save(p.mods.map(m => ({ ...m, enabled }) as ModEntry));
}

export async function removeMod(url: string, name: string) {
  const ok = await dialog.confirm({
    title: t("mods.removeTitle", { name }),
    content: t("mods.removeContent"),
    confirmText: t("common.remove"),
    cancelText: t("common.cancel"),
    destructive: true
  });
  const p = active();
  if (ok && p) void save(p.mods.filter(m => m.url !== url));
}

/** Add links / paths to the active profile. Returns true if anything was added. */
/** Pick .pak / .zip files from disk and add them to the active profile. */
export async function addLocalMods(): Promise<boolean> {
  const files = await openDialog({
    title: t("add.pickTitle"),
    multiple: true,
    filters: [{ name: t("add.modFiles"), extensions: ["pak", "zip"] }]
  });
  return files.length ? addMods(files) : false;
}

export async function addMods(inputs: string[]): Promise<boolean> {
  const p = active();
  if (!p || inputs.length === 0) return false;
  const toast = message.loading(t("mods.adding"));
  try {
    const res = await backend.addMods(p.name, inputs);
    toast.destroy();
    setProfiles(res.data);
    const added = [...res.added, ...res.depsAdded];
    if (added.length) void resolveMods(added);
    if (res.added.length)
      message.success(
        res.depsAdded.length
          ? t("mods.addedWithDeps", { n: res.added.length, d: res.depsAdded.length })
          : t("mods.added", { n: res.added.length }),
        {
          description: t("mods.addedHint"),
          duration: 8000,
          action: useApp.getState().installation ? { label: t("install.apply"), onClick: () => void startInstall() } : undefined
        }
      );
    else if (res.skipped.length && !res.errors.length) message.info(t("mods.alreadyAdded"));
    if (res.errors.length) {
      if (res.errors.some(e => e.authError)) openTokenDialog("expired");
      message.error(t("mods.addFailed", { n: res.errors.length }), {
        description: res.errors.map(e => `${e.input}: ${e.message}`).join("\n")
      });
    }
    return res.added.length > 0;
  } catch (e) {
    toast.destroy();
    message.error(t("mods.addFailed", { n: inputs.length }), { description: errorText(e) });
    return false;
  }
}

export async function switchProfile(name: string) {
  setProfiles(await backend.setActiveProfile(name));
}

export async function createProfile(name: string, copyFrom = "") {
  try {
    setProfiles(await backend.createProfile(name, copyFrom));
    return true;
  } catch (e) {
    message.error(errorText(e));
    return false;
  }
}

export async function renameProfile(from: string, to: string) {
  try {
    setProfiles(await backend.renameProfile(from, to));
    return true;
  } catch (e) {
    message.error(errorText(e));
    return false;
  }
}

export async function deleteProfile(name: string) {
  const ok = await dialog.confirm({
    title: t("profiles.deleteTitle", { name }),
    content: t("profiles.deleteContent"),
    confirmText: t("common.delete"),
    cancelText: t("common.cancel"),
    destructive: true
  });
  if (!ok) return;
  try {
    setProfiles(await backend.deleteProfile(name));
  } catch (e) {
    message.error(errorText(e));
  }
}
