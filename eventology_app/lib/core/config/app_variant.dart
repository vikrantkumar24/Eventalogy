/// Build-time app split.
///
/// Web Studio (`main.dart`, default): clients and admins only, hosted at /studio/.
/// Partner build (`main_partner.dart` or `--dart-define=PARTNER_APP=true`):
/// the native Android + iOS app for vendors and venues (onboarding, availability,
/// enquiries, bookings and settlements). Mobile APK/AAB/iOS builds ship the
/// Partner entrypoint only; the legacy customer Android flavor is kept for
/// compatibility but is not part of the mobile release flow.
class AppVariant {
  AppVariant._();

  static const bool partnerCompileFlag = bool.fromEnvironment(
    'PARTNER_APP',
    defaultValue: false,
  );

  static bool _isPartner = partnerCompileFlag;

  static bool get isPartner => _isPartner;

  static void initFromEnvironment() {
    _isPartner = partnerCompileFlag;
  }

  static void forcePartnerForEntrypoint() {
    _isPartner = true;
  }
}
