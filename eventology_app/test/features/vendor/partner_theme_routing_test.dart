import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:eventology_app/core/routing/app_router.dart';
import 'package:eventology_app/core/theme/app_colors.dart';
import 'package:eventology_app/core/theme/app_theme.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  group('Partner dark + amber theme', () {
    test('uses dark background, amber accent and consistent component themes', () {
      final theme = AppTheme.darkTheme;
      expect(theme.brightness, Brightness.dark);
      expect(theme.scaffoldBackgroundColor, AppColors.background);
      expect(AppColors.background, const Color(0xFF070709));
      expect(AppColors.primary, const Color(0xFFFFD700));
      expect(theme.colorScheme.primary, AppColors.primary);
      expect(theme.colorScheme.onPrimary, Colors.black);
      expect(theme.colorScheme.surface, AppColors.surface);
      expect(theme.cardTheme.color, AppColors.surface);
      expect(theme.dialogTheme.backgroundColor, AppColors.surface);
      expect(theme.bottomSheetTheme.backgroundColor, AppColors.surface);
      expect(theme.chipTheme.selectedColor, AppColors.primary);
      expect(theme.inputDecorationTheme.fillColor, AppColors.surface);
      expect(theme.appBarTheme.backgroundColor, AppColors.background);
      expect(theme.elevatedButtonTheme.style?.backgroundColor?.resolve({}),
          AppColors.primary);
      expect(theme.snackBarTheme.backgroundColor, AppColors.surfaceLighter);
    });
  });

  group('Partner route guards', () {
    test('partner app allows dashboard, onboarding, inventory and work orders for vendor role', () {
      for (final location in [
        '/vendor',
        '/vendor/onboarding',
        '/vendor/inventory',
        '/vendor/work-orders',
        '/vendor/enquiries',
        '/vendor/bookings',
        '/vendor/settlements',
        '/vendor/chat',
        '/vendor/profile',
        '/vendor/availability',
        '/vendor/rfqs',
        '/vendor/gear',
      ]) {
        expect(
          routeGuard(
            location: location,
            isLoading: false,
            isLoggedIn: true,
            role: 'vendor',
            isPartner: true,
          ),
          isNull,
          reason: '$location should be reachable in the partner app',
        );
      }
    });

    test('partner app redirects /become-vendor to the 3-step onboarding', () {
      expect(
        routeGuard(
          location: '/become-vendor',
          isLoading: false,
          isLoggedIn: true,
          role: 'vendor',
          isPartner: true,
        ),
        '/vendor/onboarding',
      );
    });

    test('partner app sends signed-out users to login and vendors to /vendor from other paths', () {
      expect(
        routeGuard(
          location: '/vendor/inventory',
          isLoading: false,
          isLoggedIn: false,
          role: 'unauthorized',
          isPartner: true,
        ),
        '/login',
      );
      expect(
        routeGuard(
          location: '/home',
          isLoading: false,
          isLoggedIn: true,
          role: 'vendor',
          isPartner: true,
        ),
        '/vendor',
      );
    });

    test('customer app keeps vendor routes guarded', () {
      expect(
        routeGuard(
          location: '/vendor/work-orders',
          isLoading: false,
          isLoggedIn: true,
          role: 'user',
          isPartner: false,
        ),
        '/become-vendor',
      );
    });

    test('admin console is web-only and blocked in native apps', () {
      // Native (Android/iOS) admin accounts land on the web-only notice.
      expect(
        routeGuard(
          location: '/admin',
          isLoading: false,
          isLoggedIn: true,
          role: 'admin',
          isPartner: false,
          isWeb: false,
        ),
        '/admin-web-only',
      );
      // Web Studio keeps the admin dashboard.
      expect(
        routeGuard(
          location: '/admin',
          isLoading: false,
          isLoggedIn: true,
          role: 'admin',
          isPartner: false,
          isWeb: true,
        ),
        isNull,
      );
      // Partner app never lets an admin into vendor routes.
      expect(
        routeGuard(
          location: '/vendor',
          isLoading: false,
          isLoggedIn: true,
          role: 'admin',
          isPartner: true,
          isWeb: false,
        ),
        '/partner-required',
      );
    });
  });
}
