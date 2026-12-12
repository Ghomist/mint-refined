<p align="center">
  <img src="build/appicon.png" width="96" alt="mint-refined" />
</p>

<h1 align="center">mint-refined</h1>

<p align="center">
  《深岩银河》（Deep Rock Galactic）模组管理器 · 基于 <a href="https://github.com/trumank/mint">trumank/mint</a> 的集成内核重写
  <br />
  <a href="https://github.com/Ghomist/mint-refined/releases/latest"><b>下载最新版</b></a> · <a href="#english">English</a>
</p>

---

## 这是什么

mint-refined 是一个 DRG 模组管理器：从 mod.io、任意下载链接或本地文件收集模组，一键「应用到游戏」。

它只继承了 [mint](https://github.com/trumank/mint) 的**模组集成原理**（把模组打包进 `mods_P.pak` 并通过钩子挂载蓝图，Rust 内核），其余部分全部重写：

- 全新的桌面界面（Go + Wails + React），中文 / English
- 适配 mod.io 当前的访问方式（原版 mint 已无法正常下载模组）
- 帮不会创建令牌的用户自动获取 mod.io 令牌

## 功能

- **一键获取 mod.io 令牌**：打开登录窗口，登录后自动创建一个**只读**令牌并保存（只需你亲自确认一次 mod.io 的 API 条款）。也支持在浏览器里复制令牌自动识别，或手动粘贴。
- **导入 mod.io 订阅**：拿到令牌后自动列出你在 mod.io 上订阅的 DRG 模组，一键加入配置。
- **下载**：卡片式浏览 mod.io 上的模组，支持搜索、排序和详情预览（截图、简介、更新日志、依赖），简介和更新日志可以一键机器翻译。
- **多套配置**：拖拽调整加载顺序，单独启用 / 禁用，固定版本，自动补全依赖。
- **本地 / 链接模组**：在工具栏添加或直接把 `.pak` / `.zip` 拖进窗口，也可以粘贴任意下载链接；本地源文件改动后会像在线模组一样提示「有更新」。
- **标签筛选**：模组列表可按 mod.io 标签筛选，配合搜索使用。
- **两种安装方式**：
  - 集成（默认）：与 mint 相同，打包进 `mods_P.pak` 并安装钩子，兼容所有模组；
  - 直装：纯资源替换类模组（比如语音包）可以作为独立的 `_P.pak` 放入游戏，不经过集成。程序会检查模组内容，不适合直装时会提醒。
- **Steam 启动参数**：一键给游戏加上 `-disablemodding`（避免游戏自带的 mod.io 功能干扰集成的模组）。
- **帮助与网络检测**：内置使用说明、原理讲解和常见问题；「网络」页检测能否连上 mod.io 和 GitHub，概览页显示 mod.io 连接状态。
- **模组检查**：文件冲突、着色器文件、过时的 pak 版本、uasset/uexp 不成对等。
- **从 mint 迁移**：检测到原版 mint 的配置时，可一键导入模组列表、令牌和游戏路径。
- **自动更新**：启动时检查 GitHub Release，有新版本可在「关于」页一键更新。
- **单文件**：只有一个 `mint-refined.exe`，内核与钩子都内置。

## 快速开始

1. 从 [Releases](https://github.com/Ghomist/mint-refined/releases/latest) 下载 `mint-refined.exe`，放到任意文件夹运行。
2. 程序会自动检测 Steam 版游戏；找不到时手动选择游戏目录（Xbox / 微软商店版也支持）。
3. 点「连接 mod.io」→「打开登录窗口」，登录 mod.io（可用 Steam 登录），剩下的会自动完成。
4. 添加模组：导入订阅、在「下载」页添加、粘贴链接，或把文件拖进窗口。
5. 点「应用到游戏」，然后「启动游戏」。

移除所有模组：「设置 → 游戏 → 移除游戏中的模组」，会删除 `mods_P.pak`、钩子 DLL 和直装的 pak，恢复原版游戏。

> **运行环境**：Windows 10 / 11，需要 [WebView2 运行时](https://developer.microsoft.com/microsoft-edge/webview2/)（Windows 11 自带）。
> 程序未做代码签名，首次运行如果出现 SmartScreen 提示，点「更多信息 → 仍要运行」。

## 安全与隐私

- mod.io 令牌只保存在本机，只发送给 mod.io，**只用于读取**：mint-refined 不会替你订阅、评分或修改任何内容。自动创建的令牌只勾选 Read 权限。
- 修改 Steam 启动参数时，会先备份 `localconfig.vdf`（`*.mint-refined.bak`），只改动 DRG 的启动选项这一处。Steam 运行时会覆盖这个文件，所以需要先让 Steam 正常退出，写入后再自动重新打开（会先征求你的同意）。
- 模组简介只以纯文本显示，不会渲染网页内容。

## 数据位置

| 内容 | 位置 |
| --- | --- |
| 设置、配置、令牌 | `%APPDATA%\mint-refined` |
| 下载缓存、日志、内核 | `%LOCALAPPDATA%\mint-refined` |

设置环境变量 `MINT_REFINED_HOME` 可以把所有数据放到指定文件夹（便携模式）。

## 从源码构建

需要：Windows、[Go](https://go.dev/) 1.26+、[Rust](https://rustup.rs/) nightly（`core/rust-toolchain.toml` 会自动选择）、Node.js 22+ 与 [pnpm](https://pnpm.io/)、[Wails v2 CLI](https://wails.io/docs/gettingstarted/installation)。

```sh
pnpm install
pnpm build:core          # 编译 Rust 内核，放到 internal/kernel/bin 供嵌入
wails dev                # 开发模式
pnpm release:build       # 发布构建：build/bin/mint-refined.exe（版本号取自 package.json）
go test ./internal/...   # Go 测试
```

目录结构：

```
core/        Rust 内核 mint-core（模组集成、钩子 DLL、检查），源自 mint
internal/    Go 后端（mod.io、下载、配置、安装、Steam、令牌助手、自动更新）
src/         React 前端
```

## 致谢

- [trumank/mint](https://github.com/trumank/mint) 及其贡献者：模组集成内核与钩子来自 mint。
- 本项目与 Ghost Ship Games、mod.io 无关。

## 许可证

[MIT](LICENSE)

---

<a id="english"></a>

## English

mint-refined is a mod manager for **Deep Rock Galactic**. It keeps the mod integration kernel of [mint](https://github.com/trumank/mint) (Rust: bundles mods into `mods_P.pak` and hooks blueprints) and rewrites everything else with a new Go + Wails + React desktop app.

**Highlights**

- Works with mod.io's current API (the original mint can no longer download mods).
- One-click mod.io token: log in inside a built-in window and a **read-only** token is created and saved for you (you only confirm mod.io's API terms yourself).
- Imports your mod.io subscriptions, card-style mod.io browser with previews, multiple profiles with drag-and-drop load order, tag filtering, local / URL mods (with "update available" when the local file changes), version pinning, dependency resolution.
- Two install modes: *integrate* (like mint, works for every mod) and *direct* (asset-only mods such as voice packs go in as their own `_P.pak`).
- Sets the `-disablemodding` Steam launch option for you, mod lints, import from mint, self-update from GitHub Releases.
- Ships as a single `mint-refined.exe`. Chinese and English UI.

**Getting started**: download `mint-refined.exe` from [Releases](https://github.com/Ghomist/mint-refined/releases/latest), run it, click *Connect mod.io → Open login window*, add or import mods, then *Apply to game* and *Launch game*. Requires Windows 10/11 with the WebView2 runtime. The exe is not code-signed; if SmartScreen warns, choose *More info → Run anyway*.

**Privacy**: the token stays on your machine, is only sent to mod.io and is only used for reading. Before editing Steam's `localconfig.vdf`, a backup is written and Steam is closed gracefully (with your consent) and restarted.

**Building**: see the commands above (Go 1.26+, Rust nightly, Node 22+ with pnpm, Wails v2 CLI).

Licensed under [MIT](LICENSE). Not affiliated with Ghost Ship Games or mod.io.
