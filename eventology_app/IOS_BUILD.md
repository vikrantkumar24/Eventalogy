# Eventalogy Partner — iOS build guide

The **Eventalogy Partner** app is for vendors and venues. Clients and admins use
the web Studio (`lib/main.dart`), never this app.

| Item | Value |
| --- | --- |
| Entrypoint | `lib/main_partner.dart` |
| Xcode scheme | `Runner` |
| Bundle identifier | `com.eventologyapp.partner` |
| Display name | `Eventalogy Partner` |
| Minimum iOS version | 15.0 (`IPHONEOS_DEPLOYMENT_TARGET = 15.0`) |
| Plugin manager | Swift Package Manager (Flutter 3.50 template; no Podfile needed) |
| Production API | `--dart-define=API_URL=https://api.eventalogy.com` |

## Why there is no Podfile

This project was generated with Flutter 3.50's Swift Package Manager (SPM)
template. `ios/Runner.xcodeproj/project.pbxproj` links
`FlutterGeneratedPluginSwiftPackage` and Flutter generates
`ios/Flutter/ephemeral/Packages/...` at build time. Adding a `Podfile` to an
SPM project makes Flutter link plugins twice (CocoaPods + SPM), so the Podfile
is intentionally omitted.

If you ever need to switch this project to CocoaPods, run
`flutter config --no-enable-swift-package-manager`, then add the standard
Flutter `ios/Podfile` with `platform :ios, '15.0'` at the top (matching the
Xcode deployment target) and run `pod install` in `ios/`.

## Local Mac build (unsigned)

Requirements: macOS with Xcode 15+ (Xcode 16+ recommended for Flutter 3.50),
CocoaPods is not required for SPM builds, and Flutter 3.50.3.

```bash
cd eventology_app
flutter pub get
flutter build ios --release --no-codesign \
  -t lib/main_partner.dart \
  --dart-define=API_URL=https://api.eventalogy.com
```

Output: `eventology_app/build/ios/iphoneos/Runner.app` (unsigned, cannot be
installed on a physical iPhone or submitted to the App Store until signed).

To run on a connected iPhone from Xcode:

```bash
open ios/Runner.xcworkspace
# Select the Runner scheme, pick your team under Signing & Capabilities,
# choose your device, then Run.
```

## CI workflow (no Mac required)

`.github/workflows/ios-build.yml` at the repo root runs on `macos-latest`:

1. **`build-unsigned`** (automatic on push to `main` / pull requests touching
   `eventology_app/**`, no secrets needed):
   - Sets up Flutter 3.50.3, runs `flutter pub get`.
   - Runs `flutter build ios --release --no-codesign -t lib/main_partner.dart --dart-define=API_URL=https://api.eventalogy.com`.
   - Checks the built `Info.plist` display name/bundle id and verifies
     `api.eventalogy.com` is in the compiled Dart snapshot and
     `127.0.0.1:3000` is absent.
   - Uploads `Runner.app` as artifact `eventalogy-partner-ios-unsigned`
     (kept 14 days).
2. **`signed-testflight`** (manual only: Actions → "iOS Partner Build" →
   Run workflow → tick `upload_testflight`):
   - Imports your Apple Distribution certificate `.p12` and App Store
     provisioning profile from repository secrets into a temporary keychain.
   - Builds an archive with manual signing and exports an App Store Connect IPA.
   - Uploads the `.ipa` artifact and sends it to TestFlight via `xcrun altool`.

### Required GitHub repository secrets (only for the signed TestFlight job)

| Secret | What it is |
| --- | --- |
| `APPLE_CERTIFICATE_BASE64` | Base64 of your exported Apple **Distribution** `.p12` certificate (Keychain Access → export `.p12`). |
| `APPLE_CERTIFICATE_PASSWORD` | Password you set when exporting the `.p12`. |
| `APPLE_PROVISIONING_PROFILE_BASE64` | Base64 of the App Store provisioning profile for `com.eventologyapp.partner`. |
| `APPLE_PROVISIONING_PROFILE_NAME` | Exact profile name shown in the Apple Developer portal. |
| `APPLE_TEAM_ID` | 10-character Apple Developer Team ID. |
| `KEYCHAIN_PASSWORD` | Any random password for the ephemeral CI keychain. |
| `APPLE_ID` | Apple ID that has App Manager access in App Store Connect. |
| `APPLE_APP_SPECIFIC_PASSWORD` | App-specific password generated at appleid.apple.com for that Apple ID. |

On Windows, create the base64 values with:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("Certificates.p12")) | Set-Content cert.b64
[Convert]::ToBase64String([IO.File]::ReadAllBytes("EventalogyPartner.mobileprovision")) | Set-Content profile.b64
```

## Signing + TestFlight from a Mac (alternative to CI)

1. In the Apple Developer portal, register App ID `com.eventologyapp.partner`
   and create an App Store provisioning profile for it (and an App Store Connect
   app record with the same bundle ID).
2. Open `ios/Runner.xcworkspace`, select the **Runner** target → Signing &
   Capabilities → tick "Automatically manage signing" and pick your Team.
   Update `DEVELOPMENT_TEAM` in Xcode if you want it saved in the project.
3. Build the Flutter release first:
   `flutter build ios --release --no-codesign -t lib/main_partner.dart --dart-define=API_URL=https://api.eventalogy.com`
4. In Xcode: Product → Archive → Distribute App → App Store Connect → Upload.
   Or from the command line:

```bash
flutter build ipa --release -t lib/main_partner.dart \
  --dart-define=API_URL=https://api.eventalogy.com \
  --export-method app-store-connect
xcrun altool --upload-app --type ios --file build/ios/ipa/*.ipa \
  --username "your-apple-id@example.com" --password "app-specific-password"
```

## Firebase / Google setup still needed from the owner

- The app initializes Firebase from `lib/core/firebase/firebase_options.dart`
  (`DefaultFirebaseOptions.ios`, bundle id `com.eventologyapp.partner`).
- Create (or confirm) a Firebase **iOS app** for `com.eventologyapp.partner` in
  project `eventalogy-p1`, then download `GoogleService-Info.plist` into
  `ios/Runner/` and keep `firebase_options.dart` in sync (the checked-in iOS
  `appId` looks like a placeholder copied from the web app).
- The iOS app uses email/password Firebase Auth only; no Google Sign-In URL
  scheme is needed unless that is added later.

## Info.plist permission strings

- `NSPhotoLibraryUsageDescription` — selecting portfolio / venue / verification
  photos to upload.
- `NSCameraUsageDescription` — taking venue, work or verification photos.
- `NSPhotoLibraryAddUsageDescription` — saving exported images (quotes,
  portfolio previews).

## What still needs the user's Apple account

- Apple Developer Program membership and Team ID.
- App ID + App Store provisioning profile + Distribution certificate.
- App Store Connect app record for `com.eventologyapp.partner`.
- GitHub secrets listed above (for automated TestFlight upload), or manual
  Xcode signing on a Mac.
- App Store privacy answers, screenshots and submission review.
