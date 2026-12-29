param(
  [string]$TargetDir = "",
  [string]$Repo = "certainprod/janitor_liquid_glass"
)

$ErrorActionPreference = "Stop"

if (-not $TargetDir) {
  $repoRoot = Resolve-Path (Join-Path $PSScriptRoot "..") -ErrorAction SilentlyContinue
  if ($repoRoot -and (Test-Path (Join-Path $repoRoot "package.json"))) {
    $TargetDir = Join-Path $repoRoot ".output\chrome-mv3"
  } else {
    $TargetDir = Join-Path $env:LOCALAPPDATA "JanitorAI-Liquid-Glass"
  }
}

$baseUrl = "https://github.com/$Repo/releases/latest/download"
$versionUrl = "$baseUrl/version.json"
$zipUrl = "$baseUrl/janitorai-liquid-glass-chrome.zip"

$tempRoot = Join-Path ([System.IO.Path]::GetTempPath()) ("lg-chrome-update-" + [System.Guid]::NewGuid().ToString("N"))
$zipPath = Join-Path $tempRoot "janitorai-liquid-glass-chrome.zip"
$extractDir = Join-Path $tempRoot "extracted"

try {
  New-Item -ItemType Directory -Path $tempRoot -Force | Out-Null

  Write-Host "[update:chrome] Checking latest release..."
  $manifest = Invoke-RestMethod -Uri $versionUrl -UseBasicParsing
  $latestVersion = $manifest.version
  if ($manifest.chromeUrl) {
    $zipUrl = $manifest.chromeUrl
  }

  Write-Host "[update:chrome] Downloading v$latestVersion..."
  Invoke-WebRequest -Uri $zipUrl -OutFile $zipPath -UseBasicParsing

  Write-Host "[update:chrome] Extracting to $TargetDir..."
  Expand-Archive -Path $zipPath -DestinationPath $extractDir -Force

  $payloadDir = $extractDir
  if (-not (Test-Path (Join-Path $payloadDir "manifest.json"))) {
    $found = Get-ChildItem -Path $extractDir -Directory -ErrorAction SilentlyContinue | Where-Object { Test-Path (Join-Path $_.FullName "manifest.json") } | Select-Object -First 1
    if ($found) {
      $payloadDir = $found.FullName
    } else {
      throw "Downloaded archive does not contain manifest.json."
    }
  }

  if (Test-Path $TargetDir) {
    Get-ChildItem -Path $TargetDir -Force | Remove-Item -Recurse -Force
  } else {
    New-Item -ItemType Directory -Path $TargetDir -Force | Out-Null
  }

  Copy-Item -Path (Join-Path $payloadDir "*") -Destination $TargetDir -Recurse -Force

  Write-Host "[update:chrome] Done! Updated to v$latestVersion in: $TargetDir" -ForegroundColor Green
  Write-Host "[update:chrome] Now click Reload (↻) on JanitorAI Liquid Glass in chrome://extensions."
} finally {
  if (Test-Path $tempRoot) {
    Remove-Item -Path $tempRoot -Recurse -Force -ErrorAction SilentlyContinue
  }
}
