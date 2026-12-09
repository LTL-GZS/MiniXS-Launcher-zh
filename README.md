# MiniXS Launcher 简体中文版

[MiniXS Launcher](https://github.com/Androtim/MiniXS-Launcher) 的简体中文汉化版 —— **不改上游一行界面代码**，用运行时语言层把界面翻译成中文，所以作者更新后依然能一键重汉化。

> 上游项目：`Androtim/MiniXS-Launcher` · GPL-3.0-or-later · Tauri v2 + React 19 + TypeScript

## 直接下载

到 [Releases](../../releases) 下载最新中文版：

- `MiniXS Launcher_x.y.z_x64-setup.exe` —— 安装版
- `minivi-launcher.exe` —— 绿色版，双击即用

## 汉化是怎么做的

官方只发编译好的 exe，前端资源都打在二进制里，所以只能「源码汉化 + 自己构建」。汉化全部集中在一个独立语言层：

| 文件 | 作用 |
| --- | --- |
| `src/i18n/zh-cn.ts` | 注入引擎。扫描文本节点、`title` / `placeholder` / `aria-label` / `alt` 等属性、`document.title`，用 `MutationObserver` 持续处理 React 后续渲染 |
| `src/i18n/zh-cn.json` | 词典。`strings` 精确匹配 + `patterns` 模板（带版本号、文件名的句子） |
| `index.html` | 只多了一行 `<script type="module" src="/src/i18n/zh-cn.ts">` |
| `scripts/zh-scan.mjs` | 覆盖率自检，列出源码里还没翻译的英文 |
| `scripts/zh-sync.ps1` | 拉上游最新源码并覆盖，自动保留汉化文件、自动补回注入点 |
| `一键汉化更新.bat` | 同步 → 自检 → 构建，一条龙 |
| `.github/workflows/zh-build.yml` | 云端构建，本机不用装 Rust |

词库当前 **981 条精确词条 + 33 条模板 + 10 段整段替换**，覆盖侧边栏、开始游戏、安装检查、设置、模组、存档、更新提示、日志、跑分、反馈等页面，以及 Rust 后端 preflight 的检查项文案。

因为翻译是「贴」在界面上的，上游改组件结构、加新功能都不影响已有汉化；只有新增的英文会保持英文，自检脚本会把它们列进 `未翻译清单.txt`。

## 自己构建

1. 装 [Node.js LTS](https://nodejs.org/)（勾选 Add to PATH）
2. 装 [Rust](https://rustup.rs/)（默认 MSVC 工具链）+ Visual Studio 生成工具里的「使用 C++ 的桌面开发」
3. `npm install`
4. 双击 `一键构建中文版.bat`

产物在 `src-tauri\target\release\bundle\nsis\`。

不想装 Rust：编辑任意文件触发 Actions，或进 **Actions → 构建中文版 Windows 安装包 → Run workflow**，几分钟后到 Artifacts 下载。

## 作者更新后怎么办

**云端会自动跟。** 仓库里有一个定时工作流「定时跟进上游并自动出中文版」，每天北京时间 04:00 检查一次上游 `tauri.conf.json` 的版本号：

- 版本没变 → 直接跳过，不产生任何提交
- 版本变了 → 下载上游源码覆盖、保留 `src/i18n`、补回注入点 → 跑自检 → 提交 → 构建 → 自动发一个 `v{版本}-zh` 的 Release，安装包和绿色版都挂在里面

想立刻跑一次：**Actions → 定时跟进上游并自动出中文版 → Run workflow**，勾上 `force` 就是上游没升级也强制重建。

自动化只能覆盖「文本没变的部分」：上游新增的英文会暂时保持英文，工作流会把它们列进 Release 说明的「未翻译清单」里，补完词条下次就正常了。

本机也能手动跑：双击 **`一键汉化更新.bat`**，它会下载上游最新源码包覆盖、保留汉化文件、补回注入点、自检、重新构建。

> 没用 `git pull`：上游仓库是 sha256 对象格式，GitHub 新建仓库是 sha1，历史本来也合不进来。源码包覆盖的方式反而永远不会冲突。
> 同步会覆盖 `src`、`src-tauri` 下的文件，**你自己改过的源码要另存**；`src\i18n` 不受影响。

## 补词条

- `src/i18n/zh-cn.json` → `strings` 里加 `"英文原文": "中文",`，重新构建生效
- 带数字/版本号的句子放 `patterns`，用 `$1`、`$2` 占位
- 查漏：`npm run zh:scan`（或 `npm run zh:add` 把待译键批量写入词典）
- 运行时：开发模式 F12 控制台执行 `__zhReport()`

## 已知取舍

- `DLSS / FSR / DLAA / FPS / RAM / MiniXS` 等专有名词与技术缩写保留英文
- Rust 后端部分深层诊断长句（崩溃分析、日志解释）仍是英文，不影响日常操作
- 被 `<code>` 切开的句子按片段翻译，个别语序略生硬

## 还原成英文版

删除 `index.html` 里那行 `<script type="module" src="/src/i18n/zh-cn.ts">` 并重新构建即可，其余文件不影响运行。

## 许可

跟随上游 GPL-3.0-or-later。汉化部分同样以 GPL-3.0-or-later 发布，欢迎提交 PR 补词条。