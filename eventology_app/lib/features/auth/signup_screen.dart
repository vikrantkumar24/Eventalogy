import 'dart:convert';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/config/api_config.dart';
import '../../core/config/app_variant.dart';
import '../../core/theme/app_colors.dart';
import '../../services/auth_state_notifier.dart';
import '../../services/firebase_auth_service.dart';
import '../../services/vendor_registration_service.dart';
import '../../core/firebase/firestore_config.dart';
import '../../core/database/collections.dart';
import 'auth_provider_buttons.dart';

class SignupScreen extends StatefulWidget {
  const SignupScreen({super.key});

  @override
  State<SignupScreen> createState() => _SignupScreenState();
}

class _SignupScreenState extends State<SignupScreen> {
  final _nameController = TextEditingController();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();

  // Vendor specific controllers
  final _businessNameController = TextEditingController();
  final _phoneController = TextEditingController();
  final _gstController = TextEditingController();

  final bool _isVendor = AppVariant.isPartner;
  bool _isLoading = false;
  bool _categoriesLoading = true;
  bool _acceptedLegal = false;
  bool _analyticsOptIn = false;

  List<Map<String, dynamic>> _categories = [];
  final List<String> _selectedCategories = [];

  @override
  void initState() {
    super.initState();
    _fetchCategories();
  }

  Future<void> _fetchCategories() async {
    try {
      // Load public categories via backend so unauthenticated partner signup
      // works without opening direct Firestore reads.
      final res = await http
          .get(Uri.parse('${ApiConfig.baseUrl}/api/public/categories'))
          .timeout(const Duration(seconds: 10));
      if (res.statusCode == 200) {
        final decoded = jsonDecode(res.body);
        final rawList = decoded is Map<String, dynamic>
            ? decoded['categories']
            : null;
        if (rawList is List) {
          final parsed = rawList
              .whereType<Map>()
              .map(
                (item) => {
                  'id': item['id']?.toString() ?? '',
                  'name': item['name']?.toString() ?? '',
                },
              )
              .where((item) => item['id']!.isNotEmpty && item['name']!.isNotEmpty)
              .toList();
          if (mounted && parsed.isNotEmpty) {
            setState(() {
              _categories = parsed;
              _categoriesLoading = false;
            });
            return;
          }
        }
      }
    } catch (e) {
      debugPrint('Error fetching public categories: $e');
    }

    try {
      final snap = await FirestoreConfig.instance
          .collection(Collections.categories)
          .get();
      if (mounted) {
        setState(() {
          _categories = snap.docs
              .map((d) => {'id': d.id, 'name': d.data()['name']})
              .toList();
        });
      }
    } catch (e) {
      debugPrint('Error fetching categories from Firestore: $e');
      // Categories load from the live catalog; no placeholder list is shown.
    } finally {
      if (mounted) {
        setState(() {
          _categoriesLoading = false;
        });
      }
    }
  }

  @override
  void dispose() {
    _nameController.dispose();
    _emailController.dispose();
    _passwordController.dispose();
    _businessNameController.dispose();
    _phoneController.dispose();
    _gstController.dispose();
    super.dispose();
  }

  void _handleSignup() async {
    final name = _nameController.text.trim();
    final email = _emailController.text.trim();
    final password = _passwordController.text;

    if (name.isEmpty || email.isEmpty || password.isEmpty) {
      _showError('Please fill in all required fields');
      return;
    }

    if (!_acceptedLegal) {
      _showError(
        'Please accept the Privacy Policy and Terms & Conditions to continue.',
      );
      return;
    }

    if (_isVendor) {
      if (_businessNameController.text.isEmpty ||
          _phoneController.text.isEmpty ||
          _selectedCategories.isEmpty) {
        _showError(
          'Please fill in vendor details and select at least one category',
        );
        return;
      }
    }

    setState(() => _isLoading = true);

    try {
      final user = await FirebaseAuthService.signUp(
        email: email,
        password: password,
        name: name,
      );

      // Persist legal & optional analytics consent cleanly
      try {
        final prefs = await SharedPreferences.getInstance();
        await prefs.setString(
          'eventalogy_analytics_consent',
          _analyticsOptIn ? 'granted' : 'denied',
        );
        await prefs.setBool('eventalogy_privacy_accepted_v1', true);
      } catch (_) {}

      final uid = user.user?.uid;
      if (uid != null) {
        try {
          await FirestoreConfig.instance
              .collection(Collections.users)
              .doc(uid)
              .set({
            'privacyAccepted': true,
            'termsAccepted': true,
            'analyticsConsent': _analyticsOptIn,
            'consentVersion': 'v1',
            'consentedAt': FieldValue.serverTimestamp(),
          }, SetOptions(merge: true));
        } catch (_) {
          // Non-blocking: do not break signup if rules restrict immediate profile merge.
        }
      }

      if (_isVendor && user.user != null) {
        // Register the vendor through the backend so the account receives the
        // vendor role claim together with its Firestore profile.
        try {
          await VendorRegistrationService.registerVendor({
            'businessName': _businessNameController.text.trim(),
            'ownerName': name,
            'email': email,
            'phone': _phoneController.text.trim(),
            'categoryIds': _selectedCategories,
            'gstNumber': _gstController.text.trim(),
            'privacyAccepted': true,
            'termsAccepted': true,
            'analyticsConsent': _analyticsOptIn,
            'consentVersion': 'v1',
          });
          await authStateNotifier.refreshRoleClaims();
        } catch (_) {
          if (mounted) {
            _showError(
              AppVariant.isPartner
                  ? 'Your account was created, but your partner profile could not be saved. Please contact support to complete partner activation.'
                  : 'Your account was created, but your partner profile could not be saved. Sign in and finish your partner profile from Account.',
            );
          }
          return;
        }

        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text(
                'Partner application received. Next: set up your availability (operating days, hours, and capacity). Your profile goes live after review.',
              ),
              backgroundColor: AppColors.success,
            ),
          );
        }
      }

      // The auth state listener will automatically redirect to home/dashboard.
    } catch (e) {
      if (mounted) {
        _showError(_friendlySignupError(e));
      }
    } finally {
      if (mounted) {
        setState(() => _isLoading = false);
      }
    }
  }

  String _friendlySignupError(Object error) {
    final text = error.toString().toLowerCase();
    if (text.contains('email-already-in-use')) {
      return 'An account with this email already exists. Try signing in instead.';
    }
    if (text.contains('weak-password')) {
      return 'Use a password with at least 6 characters.';
    }
    if (text.contains('invalid-email')) {
      return 'Enter a valid email address.';
    }
    if (text.contains('network') || text.contains('unavailable')) {
      return "Couldn't reach the server. Check your connection and try again.";
    }
    return "Couldn't create your account. Check your details and try again.";
  }

  void _showLegalDialog({required bool isPrivacy}) {
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppColors.surface,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
        title: Text(
          isPrivacy ? 'Privacy Policy' : 'Terms & Conditions',
          style: const TextStyle(
            color: AppColors.textPrimary,
            fontSize: 17,
            fontWeight: FontWeight.bold,
          ),
        ),
        content: Text(
          isPrivacy
              ? 'Eventalogy uses your account details to manage event briefs, bookings, and communication. Essential cookies/storage keep you signed in. Optional app analytics help us improve the app and can be declined anytime.\n\nFull policy: https://eventalogy.com/privacy'
              : 'By creating an account, you agree to provide accurate details, confirm quotes and availability directly with partners before paying, and follow our booking, payment, and cancellation rules.\n\nFull terms: https://eventalogy.com/terms',
          style: const TextStyle(
            color: AppColors.textSecondary,
            fontSize: 13.5,
            height: 1.45,
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: const Text('Close'),
          ),
        ],
      ),
    );
  }

  void _showError(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(message), backgroundColor: AppColors.error),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.background,
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24.0),
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 460),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const SizedBox(height: 20),
                  Center(
                    child: Container(
                      padding: const EdgeInsets.all(16),
                      decoration: BoxDecoration(
                        color: AppColors.primary.withValues(alpha: 0.1),
                        shape: BoxShape.circle,
                      ),
                      child: const Icon(
                        Icons.diamond_outlined,
                        size: 48,
                        color: AppColors.primary,
                      ),
                    ),
                  ),
                  const SizedBox(height: 24),
                  Text(
                    AppVariant.isPartner
                        ? 'Partner Registration'
                        : 'Join Eventalogy',
                    style: Theme.of(context).textTheme.displaySmall?.copyWith(
                      color: AppColors.textPrimary,
                      fontWeight: FontWeight.bold,
                    ),
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 8),
                  Text(
                    AppVariant.isPartner
                        ? 'Register your venue or production business'
                        : 'Create a customer account to plan your events',
                    style: const TextStyle(color: AppColors.textSecondary),
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 32),

                  if (!AppVariant.isPartner)
                    const Padding(
                      padding: EdgeInsets.only(bottom: 16),
                      child: Text(
                        'Vendors & venues should register from the Eventalogy Partner app.',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontSize: 12,
                          color: AppColors.textSecondary,
                        ),
                      ),
                    ),

                  // Basic Info
                  _buildGlassTextField(
                    controller: _nameController,
                    label: 'Full Name',
                    hint: 'Enter your name',
                  ),
                  const SizedBox(height: 16),
                  _buildGlassTextField(
                    controller: _emailController,
                    label: 'Email Address',
                    hint: 'Enter your email',
                  ),
                  const SizedBox(height: 16),
                  _buildGlassTextField(
                    controller: _passwordController,
                    label: 'Password',
                    hint: 'Create a password',
                    isPassword: true,
                  ),
                  const SizedBox(height: 32),

                  // Vendor specific info
                  if (_isVendor) ...[
                    const Divider(color: AppColors.glassBorder),
                    const SizedBox(height: 24),
                    const Text(
                      'Partner Details',
                      style: TextStyle(
                        color: AppColors.textPrimary,
                        fontSize: 18,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    const SizedBox(height: 16),
                    _buildGlassTextField(
                      controller: _businessNameController,
                      label: 'Business Name',
                      hint: 'E.g. Royal Catering',
                    ),
                    const SizedBox(height: 16),
                    _buildGlassTextField(
                      controller: _phoneController,
                      label: 'Phone Number',
                      hint: 'E.g. +91 9876543210',
                    ),
                    const SizedBox(height: 16),
                    _buildGlassTextField(
                      controller: _gstController,
                      label: 'GST Number (Optional)',
                      hint: 'E.g. 22AAAAA0000A1Z5',
                    ),
                    const SizedBox(height: 24),

                    const Text(
                      'Expertise / Category',
                      style: TextStyle(
                        color: AppColors.textPrimary,
                        fontSize: 14,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    const SizedBox(height: 12),
                    if (_categoriesLoading)
                      const Center(child: CircularProgressIndicator())
                    else if (_categories.isEmpty)
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            AppVariant.isPartner
                                ? "Categories couldn't be loaded right now. Check your connection and try again."
                                : "Categories couldn't be loaded right now. Check your connection and try again, or sign up as a customer and apply later.",
                            style: const TextStyle(
                              color: AppColors.textSecondary,
                              fontSize: 13,
                              height: 1.45,
                            ),
                          ),
                          const SizedBox(height: 8),
                          OutlinedButton(
                            onPressed: () {
                              setState(() => _categoriesLoading = true);
                              _fetchCategories();
                            },
                            child: const Text('Try again'),
                          ),
                        ],
                      )
                    else
                      GridView.builder(
                        shrinkWrap: true,
                        physics: const NeverScrollableScrollPhysics(),
                        gridDelegate:
                            const SliverGridDelegateWithFixedCrossAxisCount(
                              crossAxisCount: 2,
                              crossAxisSpacing: 12,
                              mainAxisSpacing: 12,
                              childAspectRatio: 2.5,
                            ),
                        itemCount: _categories.length,
                        itemBuilder: (context, index) {
                          final cat = _categories[index];
                          final isSelected = _selectedCategories.contains(
                            cat['id'],
                          );
                          return GestureDetector(
                            onTap: () {
                              setState(() {
                                if (isSelected) {
                                  _selectedCategories.remove(cat['id']);
                                } else {
                                  _selectedCategories.add(cat['id']);
                                }
                              });
                            },
                            child: Container(
                              decoration: BoxDecoration(
                                color: isSelected
                                    ? AppColors.primary.withValues(alpha: 0.15)
                                    : AppColors.textPrimary.withValues(
                                        alpha: 0.03,
                                      ),
                                borderRadius: BorderRadius.circular(12),
                                border: Border.all(
                                  color: isSelected
                                      ? AppColors.primary
                                      : AppColors.glassBorder,
                                  width: isSelected ? 2 : 1,
                                ),
                              ),
                              child: Row(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  Icon(
                                    _getIconForCategory(cat['name']),
                                    color: isSelected
                                        ? AppColors.primary
                                        : AppColors.textSecondary,
                                    size: 16,
                                  ),
                                  const SizedBox(width: 8),
                                  Flexible(
                                    child: Text(
                                      cat['name'],
                                      style: TextStyle(
                                        color: isSelected
                                            ? AppColors.textPrimary
                                            : AppColors.textSecondary,
                                        fontWeight: isSelected
                                            ? FontWeight.bold
                                            : FontWeight.normal,
                                        fontSize: 12,
                                      ),
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          );
                        },
                      ),
                    const SizedBox(height: 32),
                  ],

                  // Consent checkboxes: Required Privacy + Terms, Optional App Analytics
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 10,
                    ),
                    decoration: BoxDecoration(
                      color: AppColors.textPrimary.withValues(alpha: 0.03),
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: AppColors.glassBorder),
                    ),
                    child: Column(
                      children: [
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            SizedBox(
                              height: 24,
                              width: 24,
                              child: Checkbox(
                                key: const Key('signup_legal_checkbox'),
                                value: _acceptedLegal,
                                activeColor: AppColors.primary,
                                checkColor: Colors.black,
                                onChanged: (val) => setState(
                                  () => _acceptedLegal = val ?? false,
                                ),
                              ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: RichText(
                                text: TextSpan(
                                  style: const TextStyle(
                                    color: AppColors.textSecondary,
                                    fontSize: 12.5,
                                    height: 1.4,
                                  ),
                                  children: [
                                    const TextSpan(text: 'I agree to the '),
                                    TextSpan(
                                      text: 'Privacy Policy',
                                      style: const TextStyle(
                                        color: AppColors.primary,
                                        fontWeight: FontWeight.w600,
                                        decoration: TextDecoration.underline,
                                      ),
                                      recognizer: TapGestureRecognizer()
                                        ..onTap = () => _showLegalDialog(
                                              isPrivacy: true,
                                            ),
                                    ),
                                    const TextSpan(text: ' and '),
                                    TextSpan(
                                      text: 'Terms & Conditions',
                                      style: const TextStyle(
                                        color: AppColors.primary,
                                        fontWeight: FontWeight.w600,
                                        decoration: TextDecoration.underline,
                                      ),
                                      recognizer: TapGestureRecognizer()
                                        ..onTap = () => _showLegalDialog(
                                              isPrivacy: false,
                                            ),
                                    ),
                                    const TextSpan(text: ' *'),
                                  ],
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            SizedBox(
                              height: 24,
                              width: 24,
                              child: Checkbox(
                                key: const Key('signup_analytics_checkbox'),
                                value: _analyticsOptIn,
                                activeColor: AppColors.primary,
                                checkColor: Colors.black,
                                onChanged: (val) => setState(
                                  () => _analyticsOptIn = val ?? false,
                                ),
                              ),
                            ),
                            const SizedBox(width: 10),
                            const Expanded(
                              child: Text(
                                'Allow optional app analytics to help improve Eventalogy (no ads or personal form content).',
                                style: TextStyle(
                                  color: AppColors.textSecondary,
                                  fontSize: 12,
                                  height: 1.4,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 18),

                  // Submit
                  SizedBox(
                    width: double.infinity,
                    height: 54,
                    child: ElevatedButton(
                      onPressed: _isLoading ? null : _handleSignup,
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppColors.primary,
                        foregroundColor: Colors.black,
                        disabledBackgroundColor: AppColors.surfaceLighter,
                        elevation: 0,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(14),
                        ),
                      ),
                      child: _isLoading
                          ? const SizedBox(
                              height: 20,
                              width: 20,
                              child: CircularProgressIndicator(
                                color: Colors.black,
                                strokeWidth: 2,
                              ),
                            )
                          : Text(
                              _isVendor ? 'Apply as partner' : 'Create account',
                              style: const TextStyle(
                                fontSize: 15.5,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                    ),
                  ),
                  const SizedBox(height: 16),

                  if (!AppVariant.isPartner) ...[
                    // Multi-Provider Firebase Auth (Google, Phone OTP, Apple, GitHub, Microsoft)
                    AuthProviderButtons(
                      isBusy: _isLoading,
                      onBusyChanged: (val) => setState(() => _isLoading = val),
                    ),
                    const SizedBox(height: 24),
                  ] else
                    const SizedBox(height: 12),

                  TextButton(
                    onPressed: () => context.go('/login'),
                    child: const Text(
                      'Already have an account? Sign In',
                      style: TextStyle(color: AppColors.textSecondary),
                    ),
                  ),
                  const SizedBox(height: 40),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  IconData _getIconForCategory(String name) {
    final n = name.toLowerCase();
    if (n.contains('venue')) return Icons.location_city;
    if (n.contains('cater')) return Icons.restaurant;
    if (n.contains('photo') || n.contains('video')) return Icons.camera_alt;
    if (n.contains('decor')) return Icons.celebration;
    if (n.contains('music') || n.contains('dj')) return Icons.music_note;
    if (n.contains('makeup') || n.contains('beauty')) return Icons.brush;
    return Icons.star;
  }

  Widget _buildGlassTextField({
    required TextEditingController controller,
    required String label,
    required String hint,
    bool isPassword = false,
  }) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: const TextStyle(
            color: AppColors.textPrimary,
            fontSize: 14,
            fontWeight: FontWeight.bold,
          ),
        ),
        const SizedBox(height: 12),
        Container(
          decoration: BoxDecoration(
            color: AppColors.textPrimary.withValues(alpha: 0.03),
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: AppColors.glassBorder),
          ),
          child: TextField(
            controller: controller,
            obscureText: isPassword,
            style: const TextStyle(color: AppColors.textPrimary),
            decoration: InputDecoration(
              hintText: hint,
              hintStyle: const TextStyle(color: AppColors.textSecondary),
              border: InputBorder.none,
              contentPadding: const EdgeInsets.all(20),
            ),
          ),
        ),
      ],
    );
  }
}
