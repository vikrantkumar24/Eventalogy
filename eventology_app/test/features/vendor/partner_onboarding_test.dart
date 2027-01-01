import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:eventology_app/features/vendor/onboarding/partner_onboarding_screen.dart';
import 'package:eventology_app/models/partner_models.dart';
import 'package:eventology_app/services/file_pick_service.dart';
import 'package:eventology_app/services/partner_api_service.dart';

class FakePartnerApiService extends PartnerApiService {
  PartnerProfileModel? me;
  List<PartnerCategoryOption> categories = defaultPartnerCategories;
  PartnerDigiLockerStatusModel digiLocker =
      PartnerDigiLockerStatusModel.notConfigured();
  PartnerDigiLockerStatusModel? startResult;
  bool failSubmit = false;

  final List<Map<String, dynamic>> registerPayloads = [];
  final List<Map<String, dynamic>> submitPayloads = [];
  final List<String> uploadedTypes = [];
  final List<String> uploadedFileNames = [];
  int digiLockerFetchCalls = 0;
  int digiLockerStartCalls = 0;

  FakePartnerApiService({this.me});

  PartnerProfileModel _fromPayload(
    Map<String, dynamic> payload, {
    String status = 'draft',
    String partnerId = 'prt_test',
    bool verified = false,
    bool listed = false,
  }) {
    return PartnerProfileModel.fromMap({
      ...payload,
      'partnerId': partnerId,
      'status': status,
      'verified': verified,
      'listed': listed,
      'digiLocker': {
        'configured': digiLocker.configured,
        'verified': digiLocker.verified,
        'status': digiLocker.status,
        'message': digiLocker.statusMessage,
      },
    });
  }

  @override
  Future<List<PartnerCategoryOption>> fetchCategories() async => categories;

  @override
  Future<PartnerProfileModel?> fetchMyPartner() async => me;

  @override
  Future<PartnerProfileModel> registerPartner(PartnerProfileModel profile) async {
    registerPayloads.add(profile.toRegisterPayload());
    final saved = _fromPayload(
      profile.toRegisterPayload(),
      status: profile.status == 'draft' ? 'draft' : profile.status,
      partnerId: me?.partnerId.isNotEmpty == true ? me!.partnerId : 'prt_test',
    );
    me = saved;
    return saved;
  }

  @override
  Future<PartnerProfileModel> submitApplication(PartnerProfileModel profile) async {
    submitPayloads.add(profile.toRegisterPayload());
    if (failSubmit) throw Exception('Submission service unavailable');
    final submitted = _fromPayload(
      profile.toRegisterPayload(),
      status: 'submitted',
      partnerId: 'prt_test',
    );
    me = submitted;
    return submitted;
  }

  @override
  Future<PartnerDigiLockerStatusModel> fetchDigiLockerStatus() async {
    digiLockerFetchCalls++;
    return digiLocker;
  }

  @override
  Future<PartnerDigiLockerStatusModel> startDigiLocker() async {
    digiLockerStartCalls++;
    final result = startResult ?? digiLocker;
    digiLocker = result;
    return result;
  }

  @override
  Future<PartnerDocumentModel> uploadDocument({
    required String type,
    required PickedUploadFile file,
    String? label,
    String? categoryId,
  }) async {
    uploadedTypes.add(type);
    uploadedFileNames.add(file.name);
    return PartnerDocumentModel(
      documentId: 'doc_$type',
      type: type,
      label: label ?? type,
      fileName: file.name,
      url: 'https://files.test/${file.name}',
      status: 'uploaded',
      uploadedAt: DateTime(2026, 12, 31),
    );
  }
}

void main() {
  void configureViewport(WidgetTester tester) {
    tester.view.physicalSize = const Size(1200, 2200);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(() {
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });
  }

  Widget buildApp({
    required PartnerApiService api,
    UploadFilePicker? picker,
  }) {
    return MaterialApp(
      theme: ThemeData.dark(),
      home: PartnerOnboardingScreen(
        api: api,
        filePicker: picker,
        categoriesLoader: () => api.fetchCategories(),
      ),
    );
  }

  Future<void> reveal(WidgetTester tester, Finder finder) async {
    final context = tester.element(finder);
    if (Scrollable.maybeOf(context) != null) {
      await Scrollable.ensureVisible(
        context,
        alignment: 0.5,
        duration: Duration.zero,
      );
      await tester.pumpAndSettle();
    } else {
      await tester.ensureVisible(finder);
      await tester.pumpAndSettle();
    }
  }

  Future<void> enter(WidgetTester tester, String key, String text) async {
    final finder = find.byKey(Key(key));
    await reveal(tester, finder);
    await tester.enterText(finder, text);
    await tester.pump();
  }

  Future<void> tapKey(WidgetTester tester, String key) async {
    final finder = find.byKey(Key(key));
    await reveal(tester, finder);
    await tester.tap(finder);
    await tester.pumpAndSettle();
  }

  Future<void> fillStep1(
    WidgetTester tester, {
    bool company = false,
    String name = 'Asha Rao',
    String gstin = '22AAAAA0000A1Z5',
    String website = '',
  }) async {
    await tapKey(
      tester,
      company ? 'entity_type_company' : 'entity_type_individual',
    );
    await enter(tester, 'field_full_name', name);
    await enter(tester, 'field_email', 'asha@example.com');
    if (company) {
      await enter(tester, 'field_cin', 'U74999MH2020PTC123456');
    }
    await enter(tester, 'field_pan', 'ABCDE1234F');
    if (gstin.isNotEmpty) {
      await enter(tester, 'field_gstin', gstin);
    }
    await enter(tester, 'field_primary_phone', '9876543210');
    await enter(tester, 'field_secondary_phone', '9876543211');
    await enter(tester, 'field_backup_phone', '9876543212');
    await enter(tester, 'field_whatsapp', '9876543210');
    await enter(tester, 'field_business_name', 'Royal Catering');
    await enter(tester, 'field_address', '12 MG Road');
    await enter(tester, 'field_city', 'Raipur');
    await enter(tester, 'field_state', 'Chhattisgarh');
    await enter(tester, 'field_pincode', '492001');
    await enter(tester, 'field_years_experience', '6');
    await enter(tester, 'service_city_input', 'Raipur');
    await tapKey(tester, 'add_service_city_button');
    await tapKey(tester, 'event_type_wedding');
    await enter(tester, 'field_booking_terms', '50% advance, balance before event');
    await enter(
      tester,
      'field_cancellation_policy',
      '50% refund if cancelled 14 days before',
    );
    await enter(tester, 'field_instagram', 'https://instagram.com/royal');
    if (website.isNotEmpty) {
      await enter(tester, 'field_website', website);
    }
  }

  Future<void> goToStep2(
    WidgetTester tester, {
    bool company = false,
    String gstin = '22AAAAA0000A1Z5',
    String website = '',
  }) async {
    await fillStep1(
      tester,
      company: company,
      gstin: gstin,
      website: website,
    );
    await tapKey(tester, 'partner_onboarding_continue_button');
  }

  Future<void> selectCategory(
    WidgetTester tester, {
    String primary = 'cat_catering',
    String? secondary,
  }) async {
    await tapKey(tester, 'category_card_$primary');
    if (secondary != null) {
      await tapKey(tester, 'secondary_toggle_$secondary');
    }
  }

  group('PartnerOnboardingScreen — 3-step flow', () {
    testWidgets('Step 1 validates required profile fields, three phones, PAN, GSTIN and CIN for company', (tester) async {
      configureViewport(tester);
      final api = FakePartnerApiService();
      await tester.pumpWidget(buildApp(api: api));
      await tester.pumpAndSettle();

      await tapKey(tester, 'partner_onboarding_continue_button');
      expect(find.text('Full name is required'), findsOneWidget);
      expect(find.text('Email is required'), findsOneWidget);
      expect(find.text('PAN is required'), findsOneWidget);
      expect(find.text('Primary phone is required'), findsOneWidget);
      expect(find.text('Secondary phone is required'), findsOneWidget);
      expect(find.text('Backup phone is required'), findsOneWidget);
      expect(find.text('Business name is required'), findsOneWidget);
      expect(api.registerPayloads, isEmpty);

      // Company mode reveals CIN and requires it.
      await tapKey(tester, 'entity_type_company');
      expect(find.byKey(const Key('field_cin')), findsOneWidget);
      await tapKey(tester, 'partner_onboarding_continue_button');
      expect(find.text('CIN is required for companies'), findsOneWidget);

      // Invalid PAN, GSTIN and short phone show friendly errors.
      await enter(tester, 'field_pan', 'BAD');
      await enter(tester, 'field_gstin', '12345');
      await enter(tester, 'field_primary_phone', '12345');
      await tapKey(tester, 'partner_onboarding_continue_button');
      expect(
        find.text('Enter a valid 10-character PAN (e.g. ABCDE1234F)'),
        findsOneWidget,
      );
      expect(
        find.text('Enter a valid 15-character GSTIN (e.g. 22AAAAA0000A1Z5)'),
        findsOneWidget,
      );
      expect(find.text('Enter a valid primary phone'), findsOneWidget);
    });

    testWidgets('Completing profile + category saves draft via register API with all contract fields', (tester) async {
      configureViewport(tester);
      final api = FakePartnerApiService();
      await tester.pumpWidget(buildApp(api: api));
      await tester.pumpAndSettle();

      await goToStep2(tester, company: true);
      expect(api.registerPayloads, hasLength(1));
      final payload = api.registerPayloads.first;
      expect(payload['partnerType'], 'vendor');
      expect(payload['entityType'], 'company');
      expect(payload['cin'], 'U74999MH2020PTC123456');
      expect(payload['pan'], 'ABCDE1234F');
      expect(payload['gstin'], '22AAAAA0000A1Z5');
      expect(payload['fullName'], 'Asha Rao');
      expect(payload['contactPerson'], 'Asha Rao');
      expect(payload['ownerName'], 'Asha Rao');
      expect(payload['primaryPhone'], '9876543210');
      expect(payload['phonePrimary'], '9876543210');
      expect(payload['secondaryPhone'], '9876543211');
      expect(payload['phoneSecondary'], '9876543211');
      expect(payload['backupPhone'], '9876543212');
      expect(payload['phoneBackup'], '9876543212');
      expect(payload['whatsapp'], '9876543210');
      expect(payload['serviceCities'], ['Raipur']);
      expect(payload['eventTypes'], ['Wedding']);
      expect(payload['bookingTerms'], contains('50% advance'));
      expect(payload['cancellationPolicy'], contains('50% refund'));
      expect(payload['socialLinks'], {'instagram': 'https://instagram.com/royal'});

      // Step 2: vendor vs venue mode
      expect(find.text('Step 2 of 3 — Category'), findsOneWidget);
      await tapKey(tester, 'partner_type_venue');
      expect(find.text('Step 2 of 3 — Category'), findsOneWidget);
      await tapKey(tester, 'partner_type_vendor');

      // Search filters category cards.
      await enter(tester, 'category_search_field', 'cater');
      expect(find.byKey(const Key('category_card_cat_catering')), findsOneWidget);
      expect(find.byKey(const Key('category_card_cat_venue')), findsNothing);
      await enter(tester, 'category_search_field', '');
      expect(find.byKey(const Key('category_card_cat_venue')), findsOneWidget);

      // Primary required check.
      await tapKey(tester, 'partner_onboarding_continue_button');
      expect(find.text('Select a primary category to continue.'), findsOneWidget);
      expect(api.registerPayloads, hasLength(1));

      await selectCategory(tester, primary: 'cat_catering', secondary: 'cat_decor');
      await tapKey(tester, 'keyword_chip_live_counters');
      await enter(tester, 'keyword_input', 'Jain Food');
      await tapKey(tester, 'add_keyword_button');

      await tapKey(tester, 'partner_onboarding_continue_button');
      expect(find.text('Step 3 of 3 — Verification'), findsOneWidget);
      expect(api.registerPayloads, hasLength(2));
      final categoryPayload = api.registerPayloads.last;
      expect(categoryPayload['primaryCategoryId'], 'cat_catering');
      expect(categoryPayload['secondaryCategoryIds'], ['cat_decor']);
      expect(categoryPayload['keywords'], containsAll(['Live Counters', 'Jain Food']));
      expect(categoryPayload['services'], contains('Live Counters'));
    });

    testWidgets('GSTIN is optional when blank and website is sent top-level plus socialLinks', (tester) async {
      configureViewport(tester);
      final api = FakePartnerApiService();
      await tester.pumpWidget(buildApp(api: api));
      await tester.pumpAndSettle();

      await goToStep2(
        tester,
        gstin: '',
        website: 'https://royal.example.com',
      );
      expect(find.text('Step 2 of 3 — Category'), findsOneWidget);
      final payload = api.registerPayloads.single;
      expect(payload['gstin'], '');
      expect(payload['website'], 'https://royal.example.com');
      expect(
        (payload['socialLinks'] as Map)['website'],
        'https://royal.example.com',
      );

      // Lowercase GSTIN is normalised before saving.
      final api2 = FakePartnerApiService();
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pump();
      await tester.pumpWidget(buildApp(api: api2));
      await tester.pumpAndSettle();
      await goToStep2(tester, gstin: '22aaaaa0000a1z5');
      expect(api2.registerPayloads.single['gstin'], '22AAAAA0000A1Z5');
    });

    testWidgets('Step 3 shows DigiLocker COMING SOON card, uploads manual docs using canonical types, requires terms and submits', (tester) async {
      configureViewport(tester);
      final api = FakePartnerApiService();
      final picked = <PickedUploadFile?>[];
      const fileNames = [
        'id_proof.pdf',
        'gst_certificate.pdf',
        'trade_licence.pdf',
        'company_registration.pdf',
        'portfolio.pdf',
      ];
      Future<PickedUploadFile?> picker({
        List<String>? allowedExtensions,
        int? maxBytes,
      }) async {
        final index = picked.length < fileNames.length
            ? picked.length
            : fileNames.length - 1;
        final file = PickedUploadFile(
          name: fileNames[index],
          bytes: Uint8List.fromList([1, 2, 3]),
          mimeType: 'application/pdf',
        );
        picked.add(file);
        return file;
      }

      await tester.pumpWidget(buildApp(api: api, picker: picker));
      await tester.pumpAndSettle();
      await goToStep2(tester, company: true);
      await selectCategory(tester, primary: 'cat_catering', secondary: 'cat_venue');
      await tapKey(tester, 'partner_onboarding_continue_button');
      await tester.pumpAndSettle();

      // DigiLocker is static COMING SOON — no API calls, no fake verification.
      expect(find.byKey(const Key('digilocker_coming_soon_card')), findsOneWidget);
      expect(find.text(digiLockerComingSoonTitle), findsOneWidget);
      expect(find.text(digiLockerComingSoonMessage), findsOneWidget);
      expect(find.text('Verified via DigiLocker'), findsNothing);
      final connectButton = tester.widget<ElevatedButton>(
        find.byKey(const Key('digilocker_start_button')),
      );
      expect(connectButton.onPressed, isNull);
      expect(api.digiLockerFetchCalls, 0);
      expect(api.digiLockerStartCalls, 0);

      // Canonical manual document checklist for catering + company + venue.
      expect(find.byKey(const Key('upload_doc_id_proof')), findsOneWidget);
      expect(find.byKey(const Key('upload_doc_gst_certificate')), findsOneWidget);
      expect(find.byKey(const Key('upload_doc_trade_licence')), findsOneWidget);
      expect(find.byKey(const Key('upload_doc_other')), findsOneWidget);
      expect(find.byKey(const Key('upload_doc_fssai')), findsOneWidget);
      expect(find.byKey(const Key('upload_doc_fire_permission')), findsOneWidget);
      expect(find.byKey(const Key('upload_doc_psara')), findsNothing);
      expect(find.byKey(const Key('upload_doc_gst')), findsNothing);
      expect(find.byKey(const Key('upload_doc_trade_license')), findsNothing);

      await tapKey(tester, 'upload_doc_id_proof');
      expect(api.uploadedTypes, contains('id_proof'));
      expect(api.uploadedFileNames, contains('id_proof.pdf'));
      expect(find.textContaining('id_proof.pdf'), findsWidgets);

      await tapKey(tester, 'upload_doc_gst_certificate');
      expect(api.uploadedTypes, contains('gst_certificate'));
      expect(api.uploadedFileNames, contains('gst_certificate.pdf'));
      expect(find.textContaining('gst_certificate.pdf'), findsWidgets);

      await tapKey(tester, 'upload_doc_trade_licence');
      expect(api.uploadedTypes, contains('trade_licence'));
      expect(api.uploadedFileNames, contains('trade_licence.pdf'));
      expect(find.textContaining('trade_licence.pdf'), findsWidgets);

      await tapKey(tester, 'upload_doc_other');
      expect(api.uploadedTypes, contains('other'));
      expect(api.uploadedFileNames, contains('company_registration.pdf'));
      expect(find.textContaining('company_registration.pdf'), findsWidgets);

      // Portfolio upload (PDF/PPT up to 15 MB indicator).
      expect(find.textContaining('PDF, PPT or PPTX · max 15 MB'), findsOneWidget);
      await tapKey(tester, 'upload_portfolio_button');
      expect(api.uploadedTypes, contains('portfolio'));
      expect(api.uploadedFileNames, contains('portfolio.pdf'));
      expect(find.text('portfolio.pdf'), findsOneWidget);
      expect(picked, hasLength(5));

      // Terms acceptance required.
      await tapKey(tester, 'partner_onboarding_submit_button');
      expect(
        find.text('Please accept the Terms & Conditions and Privacy Policy.'),
        findsOneWidget,
      );
      expect(api.submitPayloads, isEmpty);

      await tapKey(tester, 'onboarding_terms_checkbox');
      await tapKey(tester, 'onboarding_payment_terms_checkbox');
      await tapKey(tester, 'partner_onboarding_submit_button');
      expect(api.submitPayloads, hasLength(1));
      expect(api.submitPayloads.single['gstin'], '22AAAAA0000A1Z5');
      expect(find.text('STATUS: SUBMITTED'), findsOneWidget);
      expect(find.byKey(const Key('partner_verified_badge')), findsNothing);
      expect(
        find.textContaining('Only approved admin-verified partners get the verified badge'),
        findsOneWidget,
      );
      expect(
        find.text('DigiLocker: Coming soon — manual verification via admin'),
        findsOneWidget,
      );
      expect(api.digiLockerFetchCalls, 0);
      expect(api.digiLockerStartCalls, 0);
    });

    testWidgets('GST certificate can be marked not applicable instead of uploading', (tester) async {
      configureViewport(tester);
      final api = FakePartnerApiService();
      await tester.pumpWidget(buildApp(api: api));
      await tester.pumpAndSettle();
      await goToStep2(tester);
      await selectCategory(tester, primary: 'cat_catering', secondary: 'cat_venue');
      await tapKey(tester, 'partner_onboarding_continue_button');
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('gst_not_applicable_button')), findsOneWidget);
      await tapKey(tester, 'gst_not_applicable_button');
      expect(find.text('Marked not applicable — GST not registered'), findsOneWidget);
      expect(api.uploadedTypes, isEmpty);

      await tapKey(tester, 'gst_not_applicable_button');
      expect(find.text('Marked not applicable — GST not registered'), findsNothing);
    });

    testWidgets('Conditional category licences appear for security, drone, transport and venue categories', (tester) async {
      configureViewport(tester);
      final api = FakePartnerApiService(
        me: const PartnerProfileModel(
          partnerId: 'prt_draft',
          status: 'draft',
          partnerType: 'vendor',
          fullName: 'Asha Rao',
          email: 'asha@example.com',
          entityType: 'individual',
          pan: 'ABCDE1234F',
          primaryPhone: '9876543210',
          secondaryPhone: '9876543211',
          backupPhone: '9876543212',
          businessName: 'Royal Catering',
          address: '12 MG Road',
          city: 'Raipur',
          state: 'Chhattisgarh',
          pincode: '492001',
          serviceCities: ['Raipur'],
          eventTypes: ['Wedding'],
          bookingTerms: '50% advance',
          cancellationPolicy: '50% refund',
          primaryCategoryId: 'cat_catering',
          primaryCategoryName: 'Catering',
          secondaryCategoryIds: ['cat_security', 'cat_transport', 'cat_venue'],
          keywords: ['Drone'],
        ),
      );
      await tester.pumpWidget(buildApp(api: api));
      await tester.pumpAndSettle();

      // Draft prefilled, continue through steps.
      await tapKey(tester, 'partner_onboarding_continue_button');
      expect(find.text('Step 2 of 3 — Category'), findsOneWidget);
      await tapKey(tester, 'partner_onboarding_continue_button');
      expect(find.text('Step 3 of 3 — Verification'), findsOneWidget);

      for (final type in [
        'id_proof',
        'gst_certificate',
        'trade_licence',
        'fssai',
        'psara',
        'dgca',
        'vehicle_rc',
        'fire_permission',
      ]) {
        expect(
          find.byKey(Key('upload_doc_$type')),
          findsOneWidget,
          reason: 'expected document type $type',
        );
      }
      expect(find.byKey(const Key('upload_doc_other')), findsNothing);
    });

    testWidgets('Rejected status shows rejection reason and allows edit & resubmit prefilled', (tester) async {
      configureViewport(tester);
      final api = FakePartnerApiService(
        me: const PartnerProfileModel(
          partnerId: 'prt_rej',
          status: 'rejected',
          partnerType: 'vendor',
          fullName: 'Asha Rao',
          email: 'asha@example.com',
          pan: 'ABCDE1234F',
          gstin: '22AAAAA0000A1Z5',
          primaryPhone: '9876543210',
          secondaryPhone: '9876543211',
          backupPhone: '9876543212',
          businessName: 'Royal Catering',
          bookingTerms: '50% advance',
          cancellationPolicy: '50% refund',
          primaryCategoryId: 'cat_catering',
          primaryCategoryName: 'Catering',
          rejectionReason: 'PAN name does not match GST certificate',
        ),
      );
      await tester.pumpWidget(buildApp(api: api));
      await tester.pumpAndSettle();

      expect(find.text('STATUS: REJECTED'), findsOneWidget);
      expect(find.text('PAN name does not match GST certificate'), findsOneWidget);
      expect(find.byKey(const Key('partner_verified_badge')), findsNothing);
      expect(
        find.text('DigiLocker: Coming soon — manual verification via admin'),
        findsOneWidget,
      );

      await tapKey(tester, 'partner_resubmit_button');
      expect(find.text('Step 1 of 3 — Profile'), findsOneWidget);
      final nameField = tester.widget<TextFormField>(
        find.byKey(const Key('field_full_name')),
      );
      expect(nameField.controller!.text, 'Asha Rao');
      final businessField = tester.widget<TextFormField>(
        find.byKey(const Key('field_business_name')),
      );
      expect(businessField.controller!.text, 'Royal Catering');
      final gstinField = tester.widget<TextFormField>(
        find.byKey(const Key('field_gstin')),
      );
      expect(gstinField.controller!.text, '22AAAAA0000A1Z5');
      expect(api.digiLockerFetchCalls, 0);
      expect(api.digiLockerStartCalls, 0);
    });

    testWidgets('Approved profiles show verified badge only when admin-verified and listed', (tester) async {
      configureViewport(tester);
      final verifiedApi = FakePartnerApiService(
        me: const PartnerProfileModel(
          partnerId: 'prt_ok',
          status: 'approved',
          partnerType: 'venue',
          fullName: 'Vikram Halls',
          businessName: 'Grand Hall',
          primaryPhone: '9876543210',
          verified: true,
          listed: true,
        ),
      );
      await tester.pumpWidget(buildApp(api: verifiedApi));
      await tester.pumpAndSettle();
      expect(find.text('STATUS: APPROVED'), findsOneWidget);
      expect(find.byKey(const Key('partner_verified_badge')), findsOneWidget);
      expect(find.textContaining('Listed publicly'), findsOneWidget);

      final unverifiedApi = FakePartnerApiService(
        me: const PartnerProfileModel(
          partnerId: 'prt_pending_check',
          status: 'approved',
          partnerType: 'venue',
          fullName: 'Vikram Halls',
          businessName: 'Grand Hall',
          primaryPhone: '9876543210',
          verified: false,
          listed: false,
        ),
      );
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pump();
      await tester.pumpWidget(buildApp(api: unverifiedApi));
      await tester.pumpAndSettle();
      expect(find.text('STATUS: APPROVED'), findsOneWidget);
      expect(find.byKey(const Key('partner_verified_badge')), findsNothing);
      expect(
        find.textContaining('The verified badge and public listing appear only after the admin verification check'),
        findsOneWidget,
      );
    });

    testWidgets('Submission failure keeps user on verification step and shows error', (tester) async {
      configureViewport(tester);
      final api = FakePartnerApiService()
        ..failSubmit = true
        ..me = const PartnerProfileModel(
          partnerId: 'prt_draft',
          status: 'draft',
          partnerType: 'vendor',
          fullName: 'Asha Rao',
          email: 'asha@example.com',
          pan: 'ABCDE1234F',
          primaryPhone: '9876543210',
          secondaryPhone: '9876543211',
          backupPhone: '9876543212',
          businessName: 'Royal Catering',
          address: '12 MG Road',
          city: 'Raipur',
          state: 'Chhattisgarh',
          pincode: '492001',
          bookingTerms: '50% advance',
          cancellationPolicy: '50% refund',
          serviceCities: ['Raipur'],
          eventTypes: ['Wedding'],
          primaryCategoryId: 'cat_catering',
          primaryCategoryName: 'Catering',
        );
      await tester.pumpWidget(buildApp(api: api));
      await tester.pumpAndSettle();
      await tapKey(tester, 'partner_onboarding_continue_button');
      await tapKey(tester, 'partner_onboarding_continue_button');
      expect(find.text('Step 3 of 3 — Verification'), findsOneWidget);
      await tapKey(tester, 'onboarding_terms_checkbox');
      await tapKey(tester, 'onboarding_payment_terms_checkbox');
      await tapKey(tester, 'partner_onboarding_submit_button');
      expect(find.text('Submission service unavailable'), findsOneWidget);
      expect(find.text('Step 3 of 3 — Verification'), findsOneWidget);
    });
  });
}
