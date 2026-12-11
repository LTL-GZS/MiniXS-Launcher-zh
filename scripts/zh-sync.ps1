# 同步上游最新代码，同时保留汉化
# 用法：powershell -NoProfile -ExecutionPolicy Bypass -File scripts\zh-sync.ps1
param(
  [string]$Repo = "Androtim/MiniXS-Launcher",
  [string]$Branch = "main"
)
$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root

$zip = Join-Path $env:TEMP "minixs-upstream.zip"
$dir = Join-Path $env:TEMP "minixs-upstream"

Write-Host "[1/3] 下载上游 $Repo ($Branch) ..."
Invoke-WebRequest -Uri "https://github.com/$Repo/archive/refs/heads/$Branch.zip" -OutFile $zip -UseBasicParsing

if (Test-Path -LiteralPath $dir) { Remove-Item -LiteralPath $dir -Recurse -Force }
Expand-Archive -LiteralPath $zip -DestinationPath $dir -Force
$src = (Get-ChildItem -LiteralPath $dir -Directory | Select-Object -First 1).FullName

Write-Host "[2/3] 覆盖源码（src\i18n、scripts、一键脚本、说明文档、.github 会自动保留）..."
# 不覆盖 .github：一是保留我们自己的构建工作流，二是 GitHub 的 GITHUB_TOKEN
# 没有 workflows 权限，同步过来的上游工作流文件会导致 push 被拒
robocopy $src $root /E /XD node_modules dist target .github /NFL /NDL /NJH /NJS /NP | Out-Null
# robocopy 正常也会返回 1~7（表示有文件被复制），别让它污染脚本退出码
if ($LASTEXITCODE -ge 8) { throw "robocopy 失败，退出码 $LASTEXITCODE" }
$global:LASTEXITCODE = 0

Write-Host "[3/3] 重新打上汉化注入点..."

# 写文件统一用「无 BOM 的 UTF-8」：vite 读 package.json 时遇到 BOM 会直接报错
$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)
function Write-Text($path, $text) {
  [System.IO.File]::WriteAllText($path, $text, $Utf8NoBom)
}

# 1) index.html 引入语言层
$idx = Join-Path $root "index.html"
$html = Get-Content -LiteralPath $idx -Raw
if ($html -notmatch "i18n/zh-cn\.ts") {
  $html = $html -replace '<html lang="en"', '<html lang="zh-CN"'
  $html = $html -replace '(\s*)(<script type="module" src="/src/main\.tsx"></script>)', "`$1<script type=`"module`" src=`"/src/i18n/zh-cn.ts`"></script>`$1`$2"
  Write-Text $idx $html
  Write-Host "      index.html 已注入"
}

# 2) tsconfig 允许 import JSON
$ts = Join-Path $root "tsconfig.json"
$cfg = Get-Content -LiteralPath $ts -Raw
if ($cfg -notmatch "resolveJsonModule") {
  $cfg = $cfg -replace '("skipLibCheck":\s*true,)', "`$1`n    `"resolveJsonModule`": true,"
  Write-Text $ts $cfg
  Write-Host "      tsconfig.json 已开启 resolveJsonModule"
}

# 3) package.json 补 shortcut（纯文本插入，保持上游原有格式，不走 ConvertTo-Json）
$pj = Join-Path $root "package.json"
$raw = Get-Content -LiteralPath $pj -Raw
if ($raw -notmatch '"zh:scan"') {
  $insert = @(
    '"zh:scan": "node scripts/zh-scan.mjs",',
    '"zh:add": "node scripts/zh-scan.mjs --add",',
    '"zh:build": "node scripts/zh-scan.mjs && tauri build",',
    '"zh:verify": "node scripts/zh-verify-blocks.mjs"'
  ) -join "`n    "
  $raw = $raw -replace '("tauri"\s*:\s*"tauri")(\s*\r?\n\s*\})', "`$1,`n    $insert`$2"
  Write-Text $pj $raw
  Write-Host "      package.json 已补 zh:scan / zh:add / zh:build / zh:verify"
}

# 4) 中文 README（robocopy 会用上游英文 README 覆盖它，这里补回来）
$zhReadme = Join-Path $PSScriptRoot "README.zh-CN.md"
if (Test-Path -LiteralPath $zhReadme) {
  Copy-Item -LiteralPath $zhReadme -Destination (Join-Path $root "README.md") -Force
  Write-Host "      README.md 已换成中文版"
}

# 5) .gitignore 补回汉化工程自己的忽略项（robocopy 会用上游的覆盖掉）
$gi = Join-Path $root ".gitignore"
$giText = Get-Content -LiteralPath $gi -Raw
$extra = @(".tmp/", "未翻译清单.txt", ".zh-*")
$need = $extra | Where-Object { $giText -split "`r?`n" -notcontains $_ }
if ($need) {
  $giText = $giText.TrimEnd() + "`n" + ($need -join "`n") + "`n"
  Write-Text $gi $giText
  Write-Host "      .gitignore 已补：$($need -join ', ')"
}

$ver = (Get-Content -LiteralPath (Join-Path $root "src-tauri\tauri.conf.json") -Raw | ConvertFrom-Json).version
Write-Host ""
Write-Host "同步完成，当前上游版本：v$ver" -ForegroundColor Green
Write-Host "接下来运行：npm install（若依赖有变）→ node scripts\zh-scan.mjs → npm run tauri build"

# 明确成功退出，避免残留的 $LASTEXITCODE 让调用方（bat / CI）误判失败
exit 0