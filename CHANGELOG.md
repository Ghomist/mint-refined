# Changelog

## 0.5.1

- Added a setting under Settings → Game to toggle the `[MODDED] ` prefix on hosted public lobby names (enabled by default). Turning it off omits the prefix in the hook and patches `MI_SpawnMods` so public lobbies stay open; re-apply mods after changing.
- Hook DLL updates now compare file contents instead of only file size when applying mods.

## 0.5.0

- New Help page: getting started, installing mods, profiles, how it works, and FAQ.
- New Network page: checks whether mod.io and GitHub can be reached, explains what each is used for, and says where a failed connection broke (DNS, connection, TLS, timeout). The Overview shows the mod.io connection status.
- New About page with version and updates, project links and license. Settings now only holds settings.
- Guide dots in the sidebar point to the next thing to do (unfinished setup, changes not applied to the game, new version, first visit to Help). The Overview highlights the next setup step.
- After adding mods, the success message reminds you to apply them and has an "Apply to game" button; the Mods page shows a notice while changes are not applied.
- Translate mod descriptions and changelogs into your language from the mod details (Bing, with Google as fallback).
- Redesigned mod details: fixed header with actions, uncropped screenshot gallery, side panel with stats, file info, game versions, tags and dependencies.
- "Browse mod.io" is now called "Download".
- Thin scrollbars without the white track; aligned "added" state on mod cards.

## 0.4.0

- Add local `.pak` / `.zip` files straight from the mod list toolbar.
- Local mods now show "update available" when their source file changes after the last apply (re-checked whenever the window regains focus), just like mod.io mods.
- Filter the mod list by mod.io tags (any of the selected tags), combined with search.
- Toolbar fits better on narrow windows.

## 0.3.0

First release of mint-refined: a rewrite of [mint](https://github.com/trumank/mint) that keeps its mod integration kernel.

- New desktop app (Go + Wails + React), Chinese and English UI, single `mint-refined.exe`.
- mod.io: works with the current API (`g-2475.modapi.io`, `X-Modio-Platform`), read-only access.
- Token helper: built-in login window that creates a read-only token automatically; clipboard detection; manual paste.
- Import mod.io subscriptions after connecting.
- mod.io browser with cards, sorting, infinite scroll and a detail preview (also available from the mod list).
- Profiles with drag-and-drop load order, enable/disable, version pinning, dependency resolution.
- Local `.pak` / `.zip` and HTTP mods; drag and drop into the window.
- Install modes: integrate (mint) or direct `_P.pak` for asset-only mods, with a content check.
- Sets the `-disablemodding` Steam launch option (backs up `localconfig.vdf`, restarts Steam with consent).
- Mod lints, import from mint, self-update from GitHub Releases.
