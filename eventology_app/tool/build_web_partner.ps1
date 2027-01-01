# Production web build for the Eventalogy Partner app (vendors + venues).
# Always bakes the production API base URL and verifies the JS bundle so
# future builds cannot accidentally ship the localhost dev default.
#
# Usage (from eventology_app/):
#   powershell -ExecutionPolicy Bypass -File tool/build_web_partner.ps1

$ErrorActionPreference = "Stop"
$ApiUrl = "https://api.eventalogy.com"
$ExpectedHost = "api.eventalogy.com"
$LocalhostBackend = "127.0.0.1:3000"

$AppDir = Split-Path -Parent $PSScriptRoot
Push-Location $AppDir
try {
  flutter pub get
  if ($LASTEXITCODE -ne 0) { throw "flutter pub get failed." }

  flutter build web -t lib/main_partner.dart --release --dart-define=API_URL=$ApiUrl
  if ($LASTEXITCODE -ne 0) { throw "flutter build web failed." }

  $Bundle = Join-Path $AppDir "build\web\main.dart.js"
  if (-not (Test-Path $Bundle)) {
    throw "Build output missing: $Bundle"
  }

  $Content = Get-Content -Raw -Path $Bundle
  $ExpectedCount = ([regex]::Matches($Content, [regex]::Escape($ExpectedHost))).Count
  $LocalhostCount = ([regex]::Matches($Content, [regex]::Escape($LocalhostBackend))).Count
  $OtherLocalhostCount = ([regex]::Matches($Content, 'https?://(localhost|127\.0\.0\.1)')).Count

  Write-Host "API host '$ExpectedHost' occurrences: $ExpectedCount"
  Write-Host "Localhost backend '$LocalhostBackend' occurrences: $LocalhostCount"
  Write-Host "Any http(s)://localhost or http(s)://127.0.0.1 occurrences: $OtherLocalhostCount"

  if ($ExpectedCount -lt 1) {
    throw "Production API URL '$ExpectedHost' missing from build/web/main.dart.js. Did you pass --dart-define=API_URL?"
  }
  if ($LocalhostCount -ne 0 -or $OtherLocalhostCount -ne 0) {
    throw "Localhost backend URL found in production bundle build/web/main.dart.js."
  }
  Write-Host "Production Partner web bundle verified: build/web"
} finally {
  Pop-Location
}
