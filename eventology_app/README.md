# Eventology App (`eventology_app`)

Unified multiplatform Flutter application (Web, Android, iOS) for **Eventology** — powering client discovery, the AI/deterministic Production Studio, Vendor Portal, and Admin Governance.

## Prerequisites

- **Flutter SDK:** `^3.24.0` (Dart SDK `^3.13.3`)
- **Android Studio / Xcode** (for native mobile builds)

## Key Architecture

- `lib/main.dart` — App bootstrap with `usePathUrlStrategy()` for clean HTML5 URLs on Web.
- `lib/core/config/api_config.dart` — Backend API base URL configuration (`API_URL` `--dart-define`).
- `lib/core/routing/app_router.dart` — `go_router` routes and role-based auth guards.
- `lib/features/` — `admin/`, `user/`, and `vendor/` feature modules.
- `lib/services/` — Firebase Auth, Cloud Firestore, Escrow, and RFQ API clients.
- `firestore.rules` — Production Firestore security rules.

## Local Development

```bash
flutter pub get

# Run on Web (Chrome)
flutter run -d chrome --dart-define=API_URL=http://localhost:3000

# Run on Android
flutter run -d android --dart-define=API_URL=https://eventology-backend-kffn.onrender.com
```

## Production Builds

> **Important:** every production web build MUST pass
> `--dart-define=API_URL=https://api.eventalogy.com`. Without it the compiled
> bundle falls back to the local dev default `http://127.0.0.1:3000`, and
> login/data calls fail with connection refused in production.

```bash
# Partner app (vendors + venues) web bundle — production
flutter build web -t lib/main_partner.dart --release --dart-define=API_URL=https://api.eventalogy.com

# Or use the verified build script (always bakes API_URL and fails the build
# if the bundle is missing api.eventalogy.com or contains a localhost URL):
powershell -ExecutionPolicy Bypass -File tool/build_web_partner.ps1

# Customer Studio web bundle — production
flutter build web --release --dart-define=API_URL=https://api.eventalogy.com

# Android Partner APK / App Bundle (flavors + native mobile release flow)
flutter build appbundle --release --flavor partner -t lib/main_partner.dart --dart-define=API_URL=https://api.eventalogy.com
flutter build apk --release --flavor partner -t lib/main_partner.dart --dart-define=API_URL=https://api.eventalogy.com --split-per-abi

# iOS Partner app (see IOS_BUILD.md; runs on macOS or the iOS GitHub Actions workflow)
flutter build ios --release --no-codesign -t lib/main_partner.dart --dart-define=API_URL=https://api.eventalogy.com
```

- Android release/signing/setup details: [`ANDROID_BUILD.md`](ANDROID_BUILD.md)
- iOS setup, CI workflow and TestFlight secrets: [`IOS_BUILD.md`](IOS_BUILD.md)
- The admin console is web-only; native mobile builds show a notice screen for
  admin accounts and the Partner app only allows vendor/venue accounts.

After building the Partner web bundle, verify the API URL was baked in:

```bash
grep -o "api.eventalogy.com" build/web/main.dart.js | wc -l    # must be > 0
grep -o "127.0.0.1:3000" build/web/main.dart.js | wc -l        # must be 0
```

## Verification

```bash
dart analyze
flutter test
```
