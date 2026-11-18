<#
.SYNOPSIS
  Downloads the 12 offline clock & timer .woff2 fonts from Google Fonts into .\fonts\
  so the Focus Timer works 100% offline.

.DESCRIPTION
  Uses a modern Windows Chrome desktop User-Agent against https://fonts.googleapis.com/css2
  so Google Fonts serves compact .woff2 font binaries, extracts the Latin subset .woff2 URL,
  and saves each file under the exact filename expected by style.css (@font-face).

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\download_fonts.ps1
#>

$ErrorActionPreference = 'Stop'

# Ensure TLS 1.2 is enabled on Windows PowerShell 5.1
try {
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
} catch {
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
}

$ScriptDir = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$FontsDir = Join-Path $ScriptDir 'fonts'
if (-not (Test-Path -LiteralPath $FontsDir)) {
  New-Item -ItemType Directory -Path $FontsDir -Force | Out-Null
}

# Standard Chrome desktop User-Agent prompts Google Fonts CSS2 to serve .woff2 URLs
$ChromeUA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
$Headers = @{ 'User-Agent' = $ChromeUA }

$FontCatalog = @(
  @{ File = 'default-bold.woff2';    Label = 'Default Bold';    Url = 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@700&display=swap'; Fallback = 'https://fonts.googleapis.com/css2?family=Inter:wght@700&display=swap' }
  @{ File = 'default-light.woff2';   Label = 'Default Light';   Url = 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300&display=swap'; Fallback = 'https://fonts.googleapis.com/css2?family=Inter:wght@300&display=swap' }
  @{ File = 'soft.woff2';            Label = 'Soft';            Url = 'https://fonts.googleapis.com/css2?family=Nunito:wght@700&display=swap';            Fallback = 'https://fonts.googleapis.com/css2?family=Fredoka:wght@600&display=swap' }
  @{ File = 'bubble.woff2';          Label = 'Bubble';          Url = 'https://fonts.googleapis.com/css2?family=Rubik+Bubbles&display=swap';             Fallback = 'https://fonts.googleapis.com/css2?family=Modak&display=swap' }
  @{ File = 'minimal-light.woff2';   Label = 'Minimal Light';   Url = 'https://fonts.googleapis.com/css2?family=DM+Sans:wght@300&display=swap';           Fallback = 'https://fonts.googleapis.com/css2?family=Inter:wght@200&display=swap' }
  @{ File = 'minimal.woff2';         Label = 'Minimal';         Url = 'https://fonts.googleapis.com/css2?family=DM+Sans:wght@600&display=swap';           Fallback = 'https://fonts.googleapis.com/css2?family=Inter:wght@600&display=swap' }
  @{ File = 'serif.woff2';           Label = 'Serif';           Url = 'https://fonts.googleapis.com/css2?family=Lora:wght@700&display=swap';              Fallback = 'https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700&display=swap' }
  @{ File = 'serif-condensed.woff2'; Label = 'Serif Condensed'; Url = 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@700&display=swap'; Fallback = 'https://fonts.googleapis.com/css2?family=Bodoni+Moda:opsz,wght@6..96,700&display=swap' }
  @{ File = 'sporty.woff2';          Label = 'Sporty';          Url = 'https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@1,800&display=swap'; Fallback = 'https://fonts.googleapis.com/css2?family=Saira+Condensed:wght@800&display=swap' }
  @{ File = 'heavy-wide.woff2';      Label = 'Heavy Wide';      Url = 'https://fonts.googleapis.com/css2?family=Syne:wght@800&display=swap';              Fallback = 'https://fonts.googleapis.com/css2?family=Archivo+Black&display=swap' }
  @{ File = 'digital.woff2';         Label = 'Digital';         Url = 'https://fonts.googleapis.com/css2?family=Orbitron:wght@700&display=swap';          Fallback = 'https://fonts.googleapis.com/css2?family=Share+Tech+Mono&display=swap' }
  @{ File = 'handwritten.woff2';     Label = 'Handwritten';     Url = 'https://fonts.googleapis.com/css2?family=Caveat:wght@700&display=swap';            Fallback = 'https://fonts.googleapis.com/css2?family=Patrick+Hand&display=swap' }
)

function Resolve-Woff2Url {
  param([string]$CssUrl)

  $resp = Invoke-WebRequest -Uri $CssUrl -Headers $Headers -UseBasicParsing -TimeoutSec 20
  $css = $resp.Content

  # Prefer the explicit /* latin */ @font-face block (covers digits 0-9, ':', and English UI)
  $latinPattern = '(?s)/\*\s*latin\s*\*/\s*@font-face\s*\{[^}]*?url\(["'']?(https://[^)\s"'']+\.woff2)["'']?\)'
  $latinMatch = [regex]::Match($css, $latinPattern)
  if ($latinMatch.Success) {
    return $latinMatch.Groups[1].Value
  }

  # Fallback: pick the last .woff2 url() in the CSS (Google Fonts orders latin last)
  $allMatches = [regex]::Matches($css, 'url\(["'']?(https://[^)\s"'']+\.woff2)["'']?\)')
  if ($allMatches.Count -gt 0) {
    return $allMatches[$allMatches.Count - 1].Groups[1].Value
  }

  throw "No .woff2 URL found in Google Fonts CSS response for $CssUrl"
}

Write-Host "Downloading 12 offline timer fonts to: $FontsDir" -ForegroundColor Cyan
$okCount = 0
$failCount = 0

foreach ($item in $FontCatalog) {
  $destPath = Join-Path $FontsDir $item.File
  $urlsToTry = @($item.Url)
  if ($item.Fallback) { $urlsToTry += $item.Fallback }

  $saved = $false
  $lastError = $null

  foreach ($cssUrl in $urlsToTry) {
    try {
      $woff2Url = Resolve-Woff2Url -CssUrl $cssUrl
      $tmpPath = "$destPath.tmp"
      Invoke-WebRequest -Uri $woff2Url -Headers $Headers -OutFile $tmpPath -UseBasicParsing -TimeoutSec 30

      $size = (Get-Item -LiteralPath $tmpPath).Length
      if ($size -lt 1024) {
        Remove-Item -LiteralPath $tmpPath -Force -ErrorAction SilentlyContinue
        throw "Downloaded file too small ($size bytes)"
      }

      Move-Item -LiteralPath $tmpPath -Destination $destPath -Force
      $kb = [math]::Round($size / 1KB, 1)
      Write-Host ("  [OK]   {0,-16} -> {1} ({2} KB)" -f $item.Label, $item.File, $kb) -ForegroundColor Green
      $saved = $true
      $okCount++
      break
    } catch {
      $lastError = $_.Exception.Message
    }
  }

  if (-not $saved) {
    $failCount++
    Write-Warning ("  [FAIL] {0,-16} ({1}): {2}" -f $item.Label, $item.File, $lastError)
  }
}

Write-Host ""
if ($failCount -eq 0) {
  Write-Host "Done! Downloaded all $okCount of $($FontCatalog.Count) fonts into $FontsDir." -ForegroundColor Cyan
  Write-Host "Open or refresh index.html to see them right away." -ForegroundColor Cyan
} else {
  Write-Host "Finished with $okCount succeeded and $failCount failed." -ForegroundColor Yellow
  exit 1
}
