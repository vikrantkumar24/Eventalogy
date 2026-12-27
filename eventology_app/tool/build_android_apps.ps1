# Builds the Eventalogy Partner Android app for vendors and venues.
# Clients and admins use the web Studio (2D Space Planner + 3D Wedding Studio),
# so Android APK/AAB builds target only the Partner entrypoint (lib/main_partner.dart).
# Without android/key.properties, release outputs use debug signing and are
# NOT store-ready. Provide key.properties + upload keystore for Play.
param(
    [switch]$IncludeDebug,
    [switch]$IncludeRelease,
    [switch]$IncludeBundle,
    [switch]$SkipDriveUpload
)

$ErrorActionPreference = "Continue"
$appRoot = Split-Path -Parent $PSScriptRoot
Set-Location $appRoot

if (-not ($IncludeDebug -or $IncludeRelease -or $IncludeBundle)) {
    $IncludeDebug = $true
    $IncludeRelease = $true
    $IncludeBundle = $true
}

$date = Get-Date -Format "yyyy-MM-dd"
$distDir = Join-Path $appRoot "dist\android-$date"
New-Item -ItemType Directory -Force -Path $distDir | Out-Null

function Copy-Artifact($source, $name) {
    if (Test-Path $source) {
        Copy-Item $source (Join-Path $distDir $name) -Force
    }
}

if ($IncludeDebug) {
    flutter build apk --debug --no-pub --flavor partner -t lib/main_partner.dart
    Copy-Artifact "build\app\outputs\flutter-apk\app-partner-debug.apk" "Eventalogy-Partner-debug.apk"
}
if ($IncludeRelease) {
    flutter build apk --release --no-pub --flavor partner -t lib/main_partner.dart
    Copy-Artifact "build\app\outputs\flutter-apk\app-partner-release.apk" "Eventalogy-Partner-release-debugsigned.apk"
}
if ($IncludeBundle) {
    flutter build appbundle --release --no-pub --flavor partner -t lib/main_partner.dart
    Copy-Artifact "build\app\outputs\bundle\partnerRelease\app-partner-release.aab" "Eventalogy-Partner-release-debugsigned.aab"
}

Write-Host "Outputs copied to $distDir"

if (-not $SkipDriveUpload) {
    if (Get-Command node -ErrorAction SilentlyContinue) {
        try {
            node tool\upload_to_drive.js $distDir
            if ($LASTEXITCODE -ne 0) {
                Write-Host "Google Drive upload failed (run: gcloud auth login --enable-gdrive-access). Artifacts are still in $distDir."
            }
        } catch {
            Write-Host "Google Drive upload skipped: $($_.Exception.Message)"
        }
    } else {
        Write-Host "Node.js not found; skipped Google Drive upload."
    }
}
