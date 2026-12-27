// Eventalogy Web Studio entrypoint for clients and admins (hosted at /studio/).
// Android APK/AAB builds ship only lib/main_partner.dart (vendors + venues).
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';
import 'package:firebase_core/firebase_core.dart';

import 'core/firebase/firebase_options.dart';
import 'core/firebase/emulator_config.dart';
import 'core/firebase/firestore_config.dart';
import 'core/theme/app_theme.dart';
import 'core/config/app_variant.dart';
import 'core/routing/app_router.dart';
import 'core/widgets/analytics_consent_banner.dart';
import 'services/analytics_service.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final startedAt = DateTime.now();
  var firstFrameRendered = false;
  final previousOnError = FlutterError.onError;
  FlutterError.onError = (details) {
    // Flutter web can deliver its first browser focus event before the first
    // frame lays out focusable widgets, producing a one-off focus-traversal
    // "RenderBox was not laid out" report. On slow connections CanvasKit can
    // take several seconds to reach the first frame, so ignore only this
    // pre-first-frame startup race (capped at 30s) or the first 8 seconds.
    final elapsedMs = DateTime.now().difference(startedAt).inMilliseconds;
    final startupWindow = elapsedMs < 8000;
    final waitingForFirstFrame = !firstFrameRendered && elapsedMs < 30000;
    if (kIsWeb &&
        (startupWindow || waitingForFirstFrame) &&
        details.exceptionAsString().contains('RenderBox was not laid out')) {
      return;
    }
    previousOnError?.call(details);
  };
  WidgetsBinding.instance.addPostFrameCallback((_) {
    firstFrameRendered = true;
  });
  SemanticsBinding.instance.ensureSemantics();

  // Default hash URL strategy works when the studio is hosted under /studio/.
  AppVariant.initFromEnvironment();

  try {
    await Firebase.initializeApp(
      options: DefaultFirebaseOptions.currentPlatform,
    );
    if (EmulatorConfig.useEmulator) {
      EmulatorConfig.configure();
    } else {
      FirestoreConfig.configureSettings();
    }
    await AnalyticsService.instance.init();
    runApp(const EventalogyApp());
  } catch (e) {
    debugPrint('Firebase initialization failed: $e');

    runApp(
      const MaterialApp(
        home: Scaffold(
          body: Center(
            child: Text(
              'Failed to initialize application.\nPlease restart.',
              textAlign: TextAlign.center,
            ),
          ),
        ),
      ),
    );
  }
}

class EventalogyApp extends StatelessWidget {
  const EventalogyApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp.router(
      title: 'Eventalogy | Event Venues, Vendors & Planning',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.darkTheme,
      routerConfig: appRouter,
      builder: (context, child) =>
          AnalyticsConsentBanner(child: child ?? const SizedBox.shrink()),
    );
  }
}
