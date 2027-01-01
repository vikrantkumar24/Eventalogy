import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:eventology_app/features/admin/admin_partner_approvals_tab.dart';
import 'package:eventology_app/features/admin/admin_partner_leads_tab.dart';
import 'package:eventology_app/models/partner_admin_models.dart';
import 'package:eventology_app/models/partner_models.dart';
import 'package:eventology_app/services/admin_partner_api_service.dart';

class FakeAdminPartnerApiService extends AdminPartnerApiService {
  List<PartnerApplicationAdminModel> partners;
  List<PartnerLeadModel> leads;
  final List<String> calls = [];
  final List<Map<String, dynamic>> leadUpdates = [];

  FakeAdminPartnerApiService({
    List<PartnerApplicationAdminModel>? partners,
    List<PartnerLeadModel>? leads,
  }) : partners = partners ?? [],
       leads = leads ?? [];

  @override
  Future<List<PartnerApplicationAdminModel>> listPartners({
    String? status,
  }) async {
    calls.add('listPartners:${status ?? 'all'}');
    if (status == null) return List.of(partners);
    return partners.where((p) => p.profile.status == status).toList();
  }

  @override
  Future<PartnerApplicationAdminModel> getPartner(String partnerId) async {
    calls.add('getPartner:$partnerId');
    return partners.firstWhere((p) => p.id == partnerId);
  }

  @override
  Future<void> approvePartner(String partnerId, {String? note}) async {
    calls.add('approve:$partnerId');
    partners.removeWhere((p) => p.id == partnerId);
  }

  @override
  Future<void> rejectPartner(String partnerId, {required String reason}) async {
    calls.add('reject:$partnerId:$reason');
    if (reason.trim().isEmpty) throw ArgumentError('reason required');
    partners.removeWhere((p) => p.id == partnerId);
  }

  @override
  Future<List<PartnerLeadModel>> listLeads({String? status}) async {
    calls.add('listLeads:${status ?? 'all'}');
    if (status == null) return List.of(leads);
    return leads.where((l) => l.status == status).toList();
  }

  @override
  Future<PartnerLeadModel?> updateLead(
    String leadId, {
    required String status,
    String? note,
  }) async {
    calls.add('updateLead:$leadId:$status');
    leadUpdates.add({'leadId': leadId, 'status': status, 'note': note});
    leads = leads.map((l) {
      if (l.leadId != leadId) return l;
      return PartnerLeadModel(
        leadId: l.leadId,
        businessName: l.businessName,
        contactName: l.contactName,
        phone: l.phone,
        email: l.email,
        city: l.city,
        partnerType: l.partnerType,
        status: status,
        note: note ?? l.note,
        source: l.source,
        categories: l.categories,
        createdAt: l.createdAt,
        updatedAt: DateTime(2026, 12, 31, 12),
      );
    }).toList();
    return leads.firstWhere((l) => l.leadId == leadId);
  }
}

PartnerApplicationAdminModel _partnerApplication({
  String id = 'prt_1',
  String status = 'submitted',
  String businessName = 'Grand Hall',
}) {
  return PartnerApplicationAdminModel.fromMap({
    'partner': {
      'partnerId': id,
      'partnerType': 'venue',
      'status': status,
      'fullName': 'Vikram Rao',
      'businessName': businessName,
      'email': 'grand@example.com',
      'primaryPhone': '9876543210',
      'secondaryPhone': '9876543211',
      'backupPhone': '9876543212',
      'pan': 'ABCDE1234F',
      'city': 'Raipur',
      'state': 'Chhattisgarh',
      'primaryCategoryId': 'cat_venue',
      'primaryCategoryName': 'Venues & Banquet Halls',
      'digiLocker': {'configured': false, 'verified': false},
    },
    'documents': [
      {
        'documentId': 'doc_gst',
        'type': 'gst_certificate',
        'label': 'GST certificate',
        'fileName': 'gst.pdf',
        'url': 'https://files.test/gst.pdf',
        'status': 'uploaded',
      },
    ],
    'inventory': [
      {
        'itemId': 'inv_hall',
        'categoryId': 'cat_venue',
        'itemName': 'Main Banquet Hall',
        'unit': 'day',
        'quantity': 1,
        'rateType': 'rental',
        'rentalRate': 50000,
        'photoUrl': 'https://img.test/hall.jpg',
      },
    ],
    'digiLocker': {'configured': false, 'verified': false},
  });
}

void main() {
  void configureViewport(WidgetTester tester) {
    tester.view.physicalSize = const Size(1200, 2400);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(() {
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });
  }

  Future<void> tapKey(WidgetTester tester, String key) async {
    final finder = find.byKey(Key(key));
    await tester.ensureVisible(finder);
    await tester.pumpAndSettle();
    await tester.tap(finder);
    await tester.pumpAndSettle();
  }

  Future<void> enterKey(WidgetTester tester, String key, String value) async {
    final finder = find.byKey(Key(key));
    await tester.ensureVisible(finder);
    await tester.pumpAndSettle();
    await tester.enterText(finder, value);
    await tester.pump();
  }

  group('AdminPartnerApprovalsTab', () {
    testWidgets('lists submitted partners and opens detail with docs, inventory and DigiLocker status', (tester) async {
      configureViewport(tester);
      final api = FakeAdminPartnerApiService(
        partners: [_partnerApplication()],
      );
      await tester.pumpWidget(
        MaterialApp(
          theme: ThemeData.dark(),
          home: Scaffold(body: AdminPartnerApprovalsTab(api: api)),
        ),
      );
      await tester.pumpAndSettle();

      expect(api.calls.first, 'listPartners:submitted');
      expect(find.text('Grand Hall'), findsOneWidget);
      expect(find.textContaining('Venue'), findsWidgets);
      expect(find.text('1 docs'), findsOneWidget);
      expect(find.text('1 inventory'), findsOneWidget);

      await tapKey(tester, 'partner_approval_card_prt_1');
      expect(api.calls, contains('getPartner:prt_1'));
      expect(find.text('Applicant profile'), findsOneWidget);
      expect(find.text('Vikram Rao'), findsWidgets);
      expect(find.text('ABCDE1234F'), findsOneWidget);
      expect(find.text('DigiLocker status'), findsOneWidget);
      expect(find.text(digiLockerNotConfiguredMessage), findsOneWidget);
      expect(find.byKey(const Key('admin_digilocker_status')), findsOneWidget);
      expect(find.textContaining('Uploaded documents (1)'), findsOneWidget);
      expect(find.textContaining('gst.pdf'), findsWidgets);
      expect(find.textContaining('Inventory (1)'), findsOneWidget);
      expect(find.text('Main Banquet Hall'), findsOneWidget);
      expect(find.byKey(const Key('admin_approve_partner_button')), findsOneWidget);
      expect(find.byKey(const Key('admin_reject_partner_button')), findsOneWidget);
    });

    testWidgets('approve posts approval and refreshes list', (tester) async {
      configureViewport(tester);
      final api = FakeAdminPartnerApiService(
        partners: [_partnerApplication()],
      );
      await tester.pumpWidget(
        MaterialApp(
          theme: ThemeData.dark(),
          home: Scaffold(body: AdminPartnerApprovalsTab(api: api)),
        ),
      );
      await tester.pumpAndSettle();
      await tapKey(tester, 'partner_approval_card_prt_1');
      await tapKey(tester, 'admin_approve_partner_button');

      expect(api.calls, contains('approve:prt_1'));
      expect(find.text('Partner approved.'), findsOneWidget);
      expect(find.text('No partner applications match this filter.'), findsOneWidget);
    });

    testWidgets('reject requires a reason and posts it', (tester) async {
      configureViewport(tester);
      final api = FakeAdminPartnerApiService(
        partners: [_partnerApplication()],
      );
      await tester.pumpWidget(
        MaterialApp(
          theme: ThemeData.dark(),
          home: Scaffold(body: AdminPartnerApprovalsTab(api: api)),
        ),
      );
      await tester.pumpAndSettle();
      await tapKey(tester, 'partner_approval_card_prt_1');
      await tapKey(tester, 'admin_reject_partner_button');
      expect(find.text('Reject partner application'), findsOneWidget);

      await tapKey(tester, 'confirm_reject_partner_button');
      expect(find.text('Rejection reason is required'), findsOneWidget);
      expect(api.calls.where((c) => c.startsWith('reject:')), isEmpty);

      await enterKey(tester, 'admin_reject_reason_field', 'GST certificate unreadable');
      await tapKey(tester, 'confirm_reject_partner_button');
      expect(
        api.calls,
        contains('reject:prt_1:GST certificate unreadable'),
      );
      expect(find.text('Partner application rejected.'), findsOneWidget);
      expect(find.text('No partner applications match this filter.'), findsOneWidget);
    });

    testWidgets('filter chips query different statuses', (tester) async {
      configureViewport(tester);
      final api = FakeAdminPartnerApiService(
        partners: [
          _partnerApplication(id: 'prt_1', status: 'submitted'),
          _partnerApplication(id: 'prt_2', status: 'approved', businessName: 'Approved Hall'),
        ],
      );
      await tester.pumpWidget(
        MaterialApp(
          theme: ThemeData.dark(),
          home: Scaffold(body: AdminPartnerApprovalsTab(api: api)),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Grand Hall'), findsOneWidget);
      expect(find.text('Approved Hall'), findsNothing);

      await tapKey(tester, 'partner_filter_approved');
      expect(api.calls.last, 'listPartners:approved');
      expect(find.text('Approved Hall'), findsOneWidget);
      expect(find.text('Grand Hall'), findsNothing);
    });
  });

  group('AdminPartnerLeadsTab', () {
    final sampleLeads = [
      const PartnerLeadModel(
        leadId: 'lead_1',
        businessName: 'Sharma Decor',
        contactName: 'Ravi Sharma',
        phone: '9999999999',
        city: 'Raipur',
        partnerType: 'vendor',
        status: 'new',
        note: 'Met at wedding expo',
      ),
      const PartnerLeadModel(
        leadId: 'lead_2',
        businessName: 'Lakeview Resort',
        contactName: 'Neha',
        phone: '8888888888',
        city: 'Bhilai',
        partnerType: 'venue',
        status: 'contacted',
      ),
    ];

    testWidgets('lists leads and filters by status', (tester) async {
      configureViewport(tester);
      final api = FakeAdminPartnerApiService(leads: List.of(sampleLeads));
      await tester.pumpWidget(
        MaterialApp(
          theme: ThemeData.dark(),
          home: Scaffold(body: AdminPartnerLeadsTab(api: api)),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Sharma Decor'), findsOneWidget);
      expect(find.text('Lakeview Resort'), findsOneWidget);
      expect(find.text('Met at wedding expo'), findsOneWidget);

      await tapKey(tester, 'lead_filter_contacted');
      expect(api.calls.last, 'listLeads:contacted');
      expect(find.text('Lakeview Resort'), findsOneWidget);
      expect(find.text('Sharma Decor'), findsNothing);
    });

    testWidgets('updates lead status + note via PATCH-backed service', (tester) async {
      configureViewport(tester);
      final api = FakeAdminPartnerApiService(leads: List.of(sampleLeads));
      await tester.pumpWidget(
        MaterialApp(
          theme: ThemeData.dark(),
          home: Scaffold(body: AdminPartnerLeadsTab(api: api)),
        ),
      );
      await tester.pumpAndSettle();

      await tapKey(tester, 'partner_lead_card_lead_1');
      expect(find.text('Sharma Decor'), findsWidgets);
      await expectLater(find.byKey(const Key('lead_status_dropdown')), findsOneWidget);

      await tapKey(tester, 'lead_status_dropdown');
      await tester.tap(find.text('Interested').last);
      await tester.pumpAndSettle();
      await enterKey(tester, 'lead_note_field', 'Wants onboarding call on Friday');
      await tapKey(tester, 'lead_save_button');

      expect(api.leadUpdates, hasLength(1));
      expect(api.leadUpdates.first['leadId'], 'lead_1');
      expect(api.leadUpdates.first['status'], 'interested');
      expect(api.leadUpdates.first['note'], 'Wants onboarding call on Friday');
      expect(find.text('Lead updated.'), findsOneWidget);
      expect(find.textContaining('Interested'), findsWidgets);
    });

    testWidgets('shows error state and retries when loading leads fails', (tester) async {
      configureViewport(tester);
      final failingApi = _FailingLeadsApiService();
      await tester.pumpWidget(
        MaterialApp(
          theme: ThemeData.dark(),
          home: Scaffold(body: AdminPartnerLeadsTab(api: failingApi)),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text("Couldn't load partner leads"), findsOneWidget);
      expect(find.textContaining('leads service down'), findsOneWidget);

      failingApi.fail = false;
      await tapKey(tester, 'partner_leads_retry_button');
      expect(find.text('Retry Lead'), findsOneWidget);
    });
  });

  test('all required partner lead statuses are supported', () {
    expect(partnerLeadStatuses, [
      'new',
      'contacted',
      'interested',
      'onboarding',
      'onboarded',
      'not_interested',
    ]);
  });
}

class _FailingLeadsApiService extends AdminPartnerApiService {
  bool fail = true;

  @override
  Future<List<PartnerLeadModel>> listLeads({String? status}) async {
    if (fail) throw Exception('leads service down');
    return const [
      PartnerLeadModel(leadId: 'lead_ok', businessName: 'Retry Lead'),
    ];
  }
}
