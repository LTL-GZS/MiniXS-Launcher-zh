@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
title MiniXS 启动器 · 一键汉化更新

echo ==================================================
echo    MiniXS 启动器 中文版 · 一键汉化更新
echo    拉取上游最新代码（保留汉化）→ 自检 → 构建
echo ==================================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [x] 没有找到 Node.js，请先安装 LTS 版本：https://nodejs.org/
  pause
  exit /b 1
)

echo [1/4] 同步上游最新代码...
powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\zh-sync.ps1"
if errorlevel 1 (
  echo.
  echo [x] 同步失败，通常是网络访问不了 github.com。
  echo     可先挂加速器，或手动下载：
  echo     https://github.com/Androtim/MiniXS-Launcher/archive/refs/heads/main.zip
  echo     解压后把里面的文件覆盖到本文件夹（src\i18n、scripts、一键脚本、汉化说明.md 会自动保留），
  echo     然后再次双击本脚本。
  echo.
  pause
  exit /b 1
)

echo.
echo [2/4] 检查依赖...
if not exist "node_modules" (
  call npm install
  if errorlevel 1 (
    echo [x] 依赖安装失败，可换国内镜像：npm config set registry https://registry.npmmirror.com
    pause
    exit /b 1
  )
) else (
  echo      node_modules 已存在，跳过安装
)

echo.
echo [3/4] 汉化覆盖率自检...
node scripts\zh-scan.mjs
echo.
echo      若"未汉化"条数不为 0，说明上游加了新文案，
echo      清单已写入 未翻译清单.txt，发给我就能补上。

echo.
echo [4/4] 开始构建中文版（首次约 10-20 分钟）...
call npm run tauri build
if errorlevel 1 (
  echo.
  echo [x] 构建失败。常见原因：
  echo     - 没装 Rust：https://rustup.rs/（默认 MSVC 工具链）
  echo     - 没装 Visual Studio 生成工具里的"使用 C++ 的桌面开发"
  echo     - 不想装环境：把仓库推到 GitHub，用"构建中文版 Windows 安装包"工作流云端出包
  echo.
  pause
  exit /b 1
)

echo.
echo ==================================================
echo   构建完成！
echo   安装包：src-tauri\target\release\bundle\nsis\
echo   绿色版：src-tauri\target\release\minivi-launcher.exe
echo ==================================================
start "" "src-tauri\target\release\bundle\nsis"
pause