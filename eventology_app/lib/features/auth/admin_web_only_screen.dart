import 'package:flutter/material.dart';

import '../../core/theme/app_colors.dart';
import '../../services/auth_state_notifier.dart';

/// Shown when an admin account opens the mobile app.
///
/// The admin console lives in the web Studio only; the native Partner app is
/// for vendors and venues.
class AdminWebOnlyScreen extends StatelessWidget {
  const AdminWebOnlyScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.background,
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 420),
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(
                  Icons.desktop_windows_outlined,
                  size: 44,
                  color: AppColors.primary,
                ),
                const SizedBox(height: 16),
                const Text(
                  'Admin console is on the web',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: AppColors.textPrimary,
                    fontSize: 20,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const SizedBox(height: 10),
                const Text(
                  'Open the Eventalogy web Studio to manage vendors, venues, events and payments. The Partner app is only for vendor and venue accounts.',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: AppColors.textSecondary,
                    fontSize: 14,
                    height: 1.45,
                  ),
                ),
                const SizedBox(height: 20),
                OutlinedButton(
                  onPressed: () => authStateNotifier.signOut(),
                  child: const Text('Sign out'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
