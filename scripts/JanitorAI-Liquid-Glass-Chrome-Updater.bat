@echo off
setlocal
title JanitorAI Liquid Glass - 1-Click Updater (Chrome & Firefox)
echo.
echo [JanitorAI Liquid Glass] Installing / updating extension & 1-click updater host...
echo.

set "LG_CHROME_TARGET=%~1"
set "LG_FIREFOX_TARGET=%~2"
set "LG_SCRIPT_PATH=%~f0"

powershell -NoProfile -ExecutionPolicy Bypass -Command "$parts = (Get-Content -Raw -LiteralPath $env:LG_SCRIPT_PATH) -split '(?m)^#__LG_PS_START__\r?$', 2; if ($parts.Count -lt 2) { throw 'Updater payload missing.' }; Invoke-Expression $parts[1]"

if errorlevel 1 (
  echo.
  echo [ERROR] Update failed. Check your internet connection and try again.
)

echo.
pause
exit /b %errorlevel%

#__LG_PS_START__
$ErrorActionPreference = 'Stop'

$hostName = 'com.janitorai.liquid_glass.updater'
$chromeExtId = 'lkgocopcaklnpdnkidpeonkbadgidofd'
$firefoxExtId = 'liquid-glass@janitorai.local'
$baseUrl = 'https://github.com/certainprod/janitor_liquid_glass/releases/latest/download'

$chromeDir = if ($env:LG_CHROME_TARGET) { $env:LG_CHROME_TARGET } else { Join-Path $env:LOCALAPPDATA 'JanitorAI-Liquid-Glass' }
$firefoxDir = if ($env:LG_FIREFOX_TARGET) { $env:LG_FIREFOX_TARGET } else { Join-Path $env:LOCALAPPDATA 'JanitorAI-Liquid-Glass-Firefox' }
$hostDir = Join-Path $env:LOCALAPPDATA 'JanitorAI-Liquid-Glass-Updater'

function Update-BrowserFiles {
  param(
    [string]$Browser,
    [string]$ZipUrl,
    [string]$TargetDir
  )
  $tmp = Join-Path ([IO.Path]::GetTempPath()) ('lg-upd-' + [Guid]::NewGuid().ToString('N'))
  $zip = Join-Path $tmp 'pkg.zip'
  $ext = Join-Path $tmp 'ext'
  try {
    New-Item -ItemType Directory -Path $tmp -Force | Out-Null
    Invoke-WebRequest -Uri $ZipUrl -OutFile $zip -UseBasicParsing
    Expand-Archive -Path $zip -DestinationPath $ext -Force
    $payloadDir = $ext
    if (-not (Test-Path (Join-Path $payloadDir 'manifest.json'))) {
      $found = Get-ChildItem -Path $ext -Directory -ErrorAction SilentlyContinue | Where-Object { Test-Path (Join-Path $_.FullName 'manifest.json') } | Select-Object -First 1
      if ($found) { $payloadDir = $found.FullName } else { throw "manifest.json not found in $Browser archive." }
    }
    if (Test-Path $TargetDir) {
      Get-ChildItem -Path $TargetDir -Force | Remove-Item -Recurse -Force
    } else {
      New-Item -ItemType Directory -Path $TargetDir -Force | Out-Null
    }
    Copy-Item -Path (Join-Path $payloadDir '*') -Destination $TargetDir -Recurse -Force

    if ($Browser -eq 'firefox') {
      $profileRoots = @(
        (Join-Path $env:APPDATA 'Mozilla\Firefox\Profiles'),
        (Join-Path $env:APPDATA 'zen\Profiles')
      )
      foreach ($root in $profileRoots) {
        if (-not (Test-Path $root)) { continue }
        Get-ChildItem -Path $root -Directory -ErrorAction SilentlyContinue | ForEach-Object {
          $xpiPath = Join-Path $_.FullName ("extensions\$firefoxExtId.xpi")
          if (Test-Path $xpiPath) {
            if ($payloadDir -eq $ext) {
              Copy-Item -Path $zip -Destination $xpiPath -Force
            } else {
              Add-Type -AssemblyName System.IO.Compression.FileSystem
              Remove-Item -LiteralPath $xpiPath -Force
              [IO.Compression.ZipFile]::CreateFromDirectory($payloadDir, $xpiPath)
            }
          }
        }
      }
    }
  } finally {
    if (Test-Path $tmp) {
      Remove-Item -Path $tmp -Recurse -Force -ErrorAction SilentlyContinue
    }
  }
}

Write-Host 'Checking latest release...'
$manifest = Invoke-RestMethod -Uri ($baseUrl + '/version.json') -UseBasicParsing
$ver = [string]$manifest.version
$chromeUrl = if ($manifest.chromeUrl) { [string]$manifest.chromeUrl } else { $baseUrl + '/janitorai-liquid-glass-chrome.zip' }
$firefoxUrl = if ($manifest.firefoxUrl) { [string]$manifest.firefoxUrl } else { $baseUrl + '/janitorai-liquid-glass-firefox.zip' }

Write-Host ("Downloading & installing Chrome build v$ver -> $chromeDir")
Update-BrowserFiles -Browser 'chrome' -ZipUrl $chromeUrl -TargetDir $chromeDir

Write-Host ("Downloading & installing Firefox/Zen build v$ver -> $firefoxDir")
Update-BrowserFiles -Browser 'firefox' -ZipUrl $firefoxUrl -TargetDir $firefoxDir

Write-Host ("Registering 1-click Native Messaging Host -> $hostDir")
New-Item -ItemType Directory -Path $hostDir -Force | Out-Null

$configJson = (@{
  chromeDir = $chromeDir
  firefoxDir = $firefoxDir
} | ConvertTo-Json -Depth 3)
[IO.File]::WriteAllText((Join-Path $hostDir 'config.json'), $configJson, [Text.UTF8Encoding]::new($false))

$hostCmdPath = Join-Path $hostDir 'host.cmd'
$hostCmd = "@echo off`r`npowershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"%~dp0host.ps1`"`r`n"
[IO.File]::WriteAllText($hostCmdPath, $hostCmd, [Text.ASCIIEncoding]::new())

$hostPs1 = @'
$ErrorActionPreference = 'Stop'
$utf8 = [Text.UTF8Encoding]::new($false)
$stdin = [Console]::OpenStandardInput()
$stdout = [Console]::OpenStandardOutput()

function Read-Exact {
  param([IO.Stream]$Stream, [int]$Count)
  $buf = New-Object byte[] $Count
  $offset = 0
  while ($offset -lt $Count) {
    $read = $Stream.Read($buf, $offset, $Count - $offset)
    if ($read -le 0) { return $null }
    $offset += $read
  }
  return $buf
}

function Write-NativeMessage {
  param([hashtable]$Obj)
  $json = ($Obj | ConvertTo-Json -Compress -Depth 5)
  $bytes = $utf8.GetBytes($json)
  $lenBytes = [BitConverter]::GetBytes([UInt32]$bytes.Length)
  $stdout.Write($lenBytes, 0, 4)
  $stdout.Write($bytes, 0, $bytes.Length)
  $stdout.Flush()
}

try {
  $lenBuf = Read-Exact -Stream $stdin -Count 4
  if ($null -eq $lenBuf) { exit 0 }
  $msgLen = [BitConverter]::ToUInt32($lenBuf, 0)
  if ($msgLen -eq 0 -or $msgLen -gt 1048576) {
    Write-NativeMessage @{ ok = $false; error = 'Invalid message length' }
    exit 0
  }
  $msgBuf = Read-Exact -Stream $stdin -Count ([int]$msgLen)
  if ($null -eq $msgBuf) { exit 0 }
  $req = $utf8.GetString($msgBuf) | ConvertFrom-Json

  $browser = if ($req.browser -eq 'firefox') { 'firefox' } else { 'chrome' }
  $baseUrl = 'https://github.com/certainprod/janitor_liquid_glass/releases/latest/download'
  $allowedPattern = '^https://(github\.com/certainprod/janitor_liquid_glass/|objects\.githubusercontent\.com/|release-assets\.githubusercontent\.com/)'

  $cfgPath = Join-Path $PSScriptRoot 'config.json'
  $cfg = if (Test-Path $cfgPath) { Get-Content -Raw -LiteralPath $cfgPath | ConvertFrom-Json } else { $null }
  $targetDir = if ($browser -eq 'firefox') {
    if ($cfg -and $cfg.firefoxDir) { [string]$cfg.firefoxDir } else { Join-Path $env:LOCALAPPDATA 'JanitorAI-Liquid-Glass-Firefox' }
  } else {
    if ($cfg -and $cfg.chromeDir) { [string]$cfg.chromeDir } else { Join-Path $env:LOCALAPPDATA 'JanitorAI-Liquid-Glass' }
  }

  $manifest = Invoke-RestMethod -Uri ($baseUrl + '/version.json') -UseBasicParsing
  $ver = [string]$manifest.version
  $zipUrl = if ($req.url -and ([string]$req.url -match $allowedPattern)) {
    [string]$req.url
  } elseif ($browser -eq 'firefox' -and $manifest.firefoxUrl) {
    [string]$manifest.firefoxUrl
  } elseif ($browser -eq 'chrome' -and $manifest.chromeUrl) {
    [string]$manifest.chromeUrl
  } else {
    "$baseUrl/janitorai-liquid-glass-$browser.zip"
  }

  $tmp = Join-Path ([IO.Path]::GetTempPath()) ('lg-nh-' + [Guid]::NewGuid().ToString('N'))
  $zip = Join-Path $tmp 'pkg.zip'
  $ext = Join-Path $tmp 'ext'
  try {
    New-Item -ItemType Directory -Path $tmp -Force | Out-Null
    Invoke-WebRequest -Uri $zipUrl -OutFile $zip -UseBasicParsing
    Expand-Archive -Path $zip -DestinationPath $ext -Force
    $payloadDir = $ext
    if (-not (Test-Path (Join-Path $payloadDir 'manifest.json'))) {
      $found = Get-ChildItem -Path $ext -Directory -ErrorAction SilentlyContinue | Where-Object { Test-Path (Join-Path $_.FullName 'manifest.json') } | Select-Object -First 1
      if ($found) { $payloadDir = $found.FullName } else { throw 'manifest.json missing in downloaded archive' }
    }
    if (Test-Path $targetDir) {
      Get-ChildItem -Path $targetDir -Force | Remove-Item -Recurse -Force
    } else {
      New-Item -ItemType Directory -Path $targetDir -Force | Out-Null
    }
    Copy-Item -Path (Join-Path $payloadDir '*') -Destination $targetDir -Recurse -Force

    if ($browser -eq 'firefox') {
      $profileRoots = @(
        (Join-Path $env:APPDATA 'Mozilla\Firefox\Profiles'),
        (Join-Path $env:APPDATA 'zen\Profiles')
      )
      foreach ($root in $profileRoots) {
        if (-not (Test-Path $root)) { continue }
        Get-ChildItem -Path $root -Directory -ErrorAction SilentlyContinue | ForEach-Object {
          $xpiPath = Join-Path $_.FullName 'extensions\liquid-glass@janitorai.local.xpi'
          if (Test-Path $xpiPath) {
            if ($payloadDir -eq $ext) {
              Copy-Item -Path $zip -Destination $xpiPath -Force
            } else {
              Add-Type -AssemblyName System.IO.Compression.FileSystem
              Remove-Item -LiteralPath $xpiPath -Force
              [IO.Compression.ZipFile]::CreateFromDirectory($payloadDir, $xpiPath)
            }
          }
        }
      }
    }
  } finally {
    if (Test-Path $tmp) {
      Remove-Item -Path $tmp -Recurse -Force -ErrorAction SilentlyContinue
    }
  }

  Write-NativeMessage @{ ok = $true; version = $ver }
} catch {
  Write-NativeMessage @{ ok = $false; error = $_.Exception.Message }
}
'@
[IO.File]::WriteAllText((Join-Path $hostDir 'host.ps1'), $hostPs1, [Text.UTF8Encoding]::new($false))

$chromeManifestPath = Join-Path $hostDir ($hostName + '.chrome.json')
$chromeManifest = (@{
  name = $hostName
  description = 'JanitorAI Liquid Glass 1-Click Updater Host (Chromium)'
  path = $hostCmdPath
  type = 'stdio'
  allowed_origins = @("chrome-extension://$chromeExtId/")
} | ConvertTo-Json -Depth 3)
[IO.File]::WriteAllText($chromeManifestPath, $chromeManifest, [Text.UTF8Encoding]::new($false))

$firefoxManifestPath = Join-Path $hostDir ($hostName + '.firefox.json')
$firefoxManifest = (@{
  name = $hostName
  description = 'JanitorAI Liquid Glass 1-Click Updater Host (Firefox/Zen)'
  path = $hostCmdPath
  type = 'stdio'
  allowed_extensions = @($firefoxExtId)
} | ConvertTo-Json -Depth 3)
[IO.File]::WriteAllText($firefoxManifestPath, $firefoxManifest, [Text.UTF8Encoding]::new($false))

$chromeRegKeys = @(
  "HKCU:\Software\Google\Chrome\NativeMessagingHosts\$hostName",
  "HKCU:\Software\Microsoft\Edge\NativeMessagingHosts\$hostName",
  "HKCU:\Software\BraveSoftware\Brave-Browser\NativeMessagingHosts\$hostName",
  "HKCU:\Software\Chromium\NativeMessagingHosts\$hostName"
)
foreach ($key in $chromeRegKeys) {
  New-Item -Path $key -Force | Out-Null
  Set-ItemProperty -Path $key -Name '(default)' -Value $chromeManifestPath
}

$firefoxRegKey = "HKCU:\Software\Mozilla\NativeMessagingHosts\$hostName"
New-Item -Path $firefoxRegKey -Force | Out-Null
Set-ItemProperty -Path $firefoxRegKey -Name '(default)' -Value $firefoxManifestPath

Write-Host ''
Write-Host ("Done! Installed v$ver and enabled 1-click in-extension updates!") -ForegroundColor Green
Write-Host ("  Chrome/Edge/Brave folder : $chromeDir") -ForegroundColor Cyan
Write-Host ("  Firefox/Zen folder       : $firefoxDir") -ForegroundColor Cyan
Write-Host 'Next time, just click Check -> Update inside the extension popup!' -ForegroundColor Green
