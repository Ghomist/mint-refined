# Changelog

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
