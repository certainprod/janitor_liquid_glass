@echo off
setlocal
title JanitorAI Liquid Glass - Chrome Updater
echo.
echo [JanitorAI Liquid Glass] Updating Chromium extension...
echo.

set "LG_TARGET=%~1"
if "%LG_TARGET%"=="" set "LG_TARGET=%LOCALAPPDATA%\JanitorAI-Liquid-Glass"

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ErrorActionPreference='Stop';" ^
  "$target=$env:LG_TARGET;" ^
  "$base='https://github.com/certainprod/janitor_liquid_glass/releases/latest/download';" ^
  "$tmp=Join-Path ([IO.Path]::GetTempPath()) ('lg-chrome-'+[Guid]::NewGuid().ToString('N'));" ^
  "$zip=Join-Path $tmp 'chrome.zip';" ^
  "$ext=Join-Path $tmp 'ext';" ^
  "try {" ^
  "  New-Item -ItemType Directory -Path $tmp -Force | Out-Null;" ^
  "  Write-Host 'Checking latest release...';" ^
  "  $m=Invoke-RestMethod -Uri ($base+'/version.json') -UseBasicParsing;" ^
  "  $ver=$m.version;" ^
  "  $url=if($m.chromeUrl){$m.chromeUrl}else{$base+'/janitorai-liquid-glass-chrome.zip'};" ^
  "  Write-Host ('Downloading v'+$ver+'...');" ^
  "  Invoke-WebRequest -Uri $url -OutFile $zip -UseBasicParsing;" ^
  "  Write-Host ('Extracting to '+$target+'...');" ^
  "  Expand-Archive -Path $zip -DestinationPath $ext -Force;" ^
  "  if(-not (Test-Path (Join-Path $ext 'manifest.json'))){throw 'manifest.json not found in archive.'};" ^
  "  if(Test-Path $target){Get-ChildItem -Path $target -Force | Remove-Item -Recurse -Force}else{New-Item -ItemType Directory -Path $target -Force | Out-Null};" ^
  "  Copy-Item -Path (Join-Path $ext '*') -Destination $target -Recurse -Force;" ^
  "  Write-Host ('Done! Installed v'+$ver+' in: '+$target) -ForegroundColor Green;" ^
  "  Write-Host 'Open chrome://extensions: Load unpacked (first time) or click Reload.' -ForegroundColor Cyan;" ^
  "} finally { if(Test-Path $tmp){Remove-Item -Path $tmp -Recurse -Force -ErrorAction SilentlyContinue} }"

if errorlevel 1 (
  echo.
  echo [ERROR] Update failed. Check your internet connection and try again.
)

echo.
pause
