# Eventalogy Partner — Android build guide

The **Eventalogy Partner** app is for vendors and venues. Clients and admins use
the web Studio (`lib/main.dart`), never this app.

| Item | Value |
| --- | --- |
| Entrypoint | `lib/main_partner.dart` |
| Flavor | `partner` |
| Application ID | `com.eventology_app.partner` |
| Namespace / Kotlin package | `com.eventology_app` (`MainActivity`) |
| Display name | `Eventalogy Partner` (`resValue app_name` on the `partner` flavor) |
| Version | `1.0.0+1` from `pubspec.yaml` (versionName `1.0.0`, versionCode `1`) |
| Minimum / target SDK | Flutter defaults (`flutter.minSdkVersion` / `flutter.targetSdkVersion`) |
| Production API | `--dart-define=API_URL=https://api.eventalogy.com` |

## Release build commands (Windows PowerShell)

Run from `eventology_app/`:

```powershell
flutter pub get

# Google Play App Bundle
flutter build appbundle --release --flavor partner -t lib/main_partner.dart --dart-define=API_URL=https://api.eventalogy.com

# Per-ABI APKs for direct install / testers
flutter build apk --release --flavor partner -t lib/main_partner.dart --dart-define=API_URL=https://api.eventalogy.com --split-per-abi
```

Outputs:

- `build/app/outputs/bundle/partnerRelease/app-partner-release.aab`
- `build/app/outputs/flutter-apk/app-partner-arm64-v8a-release.apk`
- `build/app/outputs/flutter-apk/app-partner-armeabi-v7a-release.apk`
- `build/app/outputs/flutter-apk/app-partner-x86_64-release.apk`

Built artifacts are copied to `dist/mobile/` (ignored by git) with sizes and
SHA-256 hashes in `dist/mobile/BUILD_INFO.md`.

## Signing status and Play Store steps

`android/key.properties` is **not present** in the repo (correctly untracked).
Without it, `android/app/build.gradle.kts` falls back to **debug signing** — the
release AAB/APKs built that way are **test artifacts only** and Google Play will
reject the AAB.

To create a real Play Store upload:

1. Generate an upload keystore (keep it safe, never commit it):
   ```powershell
   & "D:\jdk-21\bin\keytool.exe" -genkey -v -keystore android\upload-keystore.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload
   ```
2. Copy `android/key.properties.example` to `android/key.properties` (untracked)
   and fill in `storeFile`, `storePassword`, `keyAlias`, `keyPassword`.
   `storeFile` is resolved relative to `android/app/`, so `../upload-keystore.jks`
   points at `android/upload-keystore.jks`.
3. Rebuild the App Bundle with the commands above. Gradle now uses the
   `release` signing config automatically.
4. Enrol in Google Play App Signing when creating the app in Play Console and
   upload `app-partner-release.aab`. Upload the APKs only for internal testers
   (Play requires AAB for new apps).

## Android config audit

- **Internet permission**: present in `android/app/src/main/AndroidManifest.xml`.
- **Cleartext / localhost**: release uses
  `res/xml/network_security_config.xml` with `cleartextTrafficPermitted="false"`
  and **no** localhost / `10.0.2.2` exceptions. Local HTTP dev exceptions live
  only in `src/debug/` and `src/profile/` manifests + resources.
- **Camera / photo picker**: no dangerous storage or camera permission is
  declared. `image_picker` uses the Android system Photo Picker (Android 13+)
  and the system camera intent; `file_picker` uses the Storage Access Framework
  (SAF) document picker. This avoids Play Store photo/video permission policy
  review. The plugin manifest supplies the needed `<queries>` entries.
- **Label / icon**: `partner` flavor sets `app_name` to "Eventalogy Partner".
  Launcher icons (legacy PNG mipmaps + adaptive icon for API 26+) use the amber
  diamond mark on `#070709`; regenerate with
  `powershell -ExecutionPolicy Bypass -File tool\generate_partner_icons.ps1`.
- **Flavor**: only `partner` is the release flow; the legacy `customer` flavor
  remains in Gradle for compatibility and is not built by
  `tool/build_android_apps.ps1`.
- **Firebase**: `android/app/src/partner/google-services.json` has
  `package_name: com.eventology_app.partner`, matching the partner
  `applicationId`.

## Verify the production API URL is baked in

The `--dart-define` constant is compiled into the Dart AOT snapshot
(`libapp.so` inside the AAB/APK) and not into a plain assets file. To check:

```powershell
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::OpenRead("build\app\outputs\bundle\partnerRelease\app-partner-release.aab")
foreach ($e in $zip.Entries) {
  if ($e.FullName -match 'libapp\.so$|flutter_assets') {
    $ms = New-Object IO.MemoryStream; $s = $e.Open(); $s.CopyTo($ms); $s.Close()
    $text = [Text.Encoding]::ASCII.GetString($ms.ToArray())
    "{0}: api.eventalogy.com={1} 127.0.0.1={2}" -f $e.FullName, ([regex]::Matches($text, 'api\.eventalogy\.com')).Count, ([regex]::Matches($text, '127\.0\.0\.1')).Count
  }
}
$zip.Dispose()
```

Expected: `api.eventalogy.com` > 0 and `127.0.0.1` = 0 in every `libapp.so`.
