# Builds both separate Eventalogy Android apps and optionally uploads to Google Drive.
#   customer = clients + admins (entrypoint lib/main.dart)
#   partner  = vendors + venues (entrypoint lib/main_partner.dart)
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
    flutter build apk --debug --no-pub --flavor customer -t lib/main.dart
    Copy-Artifact "build\app\outputs\flutter-apk\app-customer-debug.apk" "Eventalogy-customer-debug.apk"
    flutter build apk --debug --no-pub --flavor partner -t lib/main_partner.dart
    Copy-Artifact "build\app\outputs\flutter-apk\app-partner-debug.apk" "Eventalogy-partner-debug.apk"
}
if ($IncludeRelease) {
    flutter build apk --release --no-pub --flavor customer -t lib/main.dart
    Copy-Artifact "build\app\outputs\flutter-apk\app-customer-release.apk" "Eventalogy-customer-release-debugsigned.apk"
    flutter build apk --release --no-pub --flavor partner -t lib/main_partner.dart
    Copy-Artifact "build\app\outputs\flutter-apk\app-partner-release.apk" "Eventalogy-partner-release-debugsigned.apk"
}
if ($IncludeBundle) {
    flutter build appbundle --release --no-pub --flavor customer -t lib/main.dart
    Copy-Artifact "build\app\outputs\bundle\customerRelease\app-customer-release.aab" "Eventalogy-customer-release-debugsigned.aab"
    flutter build appbundle --release --no-pub --flavor partner -t lib/main_partner.dart
    Copy-Artifact "build\app\outputs\bundle\partnerRelease\app-partner-release.aab" "Eventalogy-partner-release-debugsigned.aab"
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
