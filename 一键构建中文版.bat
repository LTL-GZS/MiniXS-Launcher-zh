@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
title MiniXS 启动器 · 只构建不更新

echo ==================================================
echo    只构建中文版（不拉取上游代码）
echo    改完词条后想马上出包时用这个
echo ==================================================
echo.

echo [1/2] 汉化覆盖率自检...
node scripts\zh-scan.mjs

echo.
echo [2/2] 正在构建...
call npm run tauri build
if errorlevel 1 (
  echo.
  echo [x] 构建失败，请检查是否已安装 Rust 与 Visual Studio C++ 生成工具。
  pause
  exit /b 1
)

echo.
echo 完成！安装包在 src-tauri\target\release\bundle\nsis\
start "" "src-tauri\target\release\bundle\nsis"
pause