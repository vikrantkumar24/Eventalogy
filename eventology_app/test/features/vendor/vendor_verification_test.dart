import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'package:eventology_app/features/vendor/rfq/vendor_rfq_inbox_view.dart';
import 'package:eventology_app/features/vendor/verification/vendor_verification_panel.dart';
import 'package:eventology_app/models/vendor_verification_model.dart';
import 'package:eventology_app/services/rfq_api_service.dart';
import 'package:eventology_app/services/vendor_verification_api_service.dart';

VendorVerificationRequestModel _makeRequest({
  String requestId = 'vver_1',
  String vendorId = 'vnd_1',
  String status = 'pending',
  String? category = 'Audio',
  String? vendorName = 'SoundCraft Audio',
  DateTime? requestedAt,
  DateTime? expiresAt,
  DateTime? decidedAt,
  String? decisionNote,
  String? denyReason,
  List<BackupVendorRecommendationModel> backups = const [],
  bool swapTriggered = false,
  bool preferredByUser = false,
  String? eventId,
  String? workflowId,
}) {
  return VendorVerificationRequestModel(
    requestId: requestId,
    vendorId: vendorId,
    vendorName: vendorName,
    category: category,
    eventId: eventId,
    workflowId: workflowId,
    requestedBy: 'host_1',
    requestedByRole: 'user',
    preferredByUser: preferredByUser,
    requestedAt: requestedAt ?? DateTime.utc(2026, 12, 31, 9),
    expiresAt: expiresAt ?? DateTime.utc(2026, 12, 31, 12, 30, 5),
    status: status,
    decidedAt: decidedAt,
    decidedBy: decidedAt != null ? 'vendor_u1' : null,
    decisionNote: decisionNote,
    denyReason: denyReason,
    backupRecommendations: backups,
    swapTriggered: swapTriggered,
    updatedAt: decidedAt ?? DateTime.utc(2026, 12, 31, 9),
  );
}

class FakeVendorVerificationApiService extends VendorVerificationApiService {
  List<VendorVerificationRequestModel> requests;
  final List<Map<String, dynamic>> calls = [];

  FakeVendorVerificationApiService({required this.requests});

  @override
  Future<List<VendorVerificationRequestModel>> fetchVendorVerifications(
    String vendorId,
  ) async {
    calls.add({'action': 'fetch', 'vendorId': vendorId});
    return List.of(requests);
  }

  @override
  Future<VendorVerificationRequestModel> verifyRequest(
    String requestId, {
    String? note,
  }) async {
    calls.add({'action': 'verify', 'requestId': requestId, 'note': note});
    final existing = requests.firstWhere((r) => r.requestId == requestId);
    final updated = _makeRequest(
      requestId: existing.requestId,
      vendorId: existing.vendorId,
      category: existing.category,
      vendorName: existing.vendorName,
      requestedAt: existing.requestedAt,
      expiresAt: existing.expiresAt,
      status: 'verified',
      decidedAt: DateTime.utc(2026, 12, 31, 10, 30),
      decisionNote: note == null || note.isEmpty ? 'Confirmed' : note,
    );
    requests = [updated];
    return updated;
  }

  @override
  Future<VendorVerificationRequestModel> denyRequest(
    String requestId, {
    String? reason,
  }) async {
    calls.add({'action': 'deny', 'requestId': requestId, 'reason': reason});
    final existing = requests.firstWhere((r) => r.requestId == requestId);
    final updated = _makeRequest(
      requestId: existing.requestId,
      vendorId: existing.vendorId,
      category: existing.category,
      vendorName: existing.vendorName,
      requestedAt: existing.requestedAt,
      expiresAt: existing.expiresAt,
      status: 'denied',
      decidedAt: DateTime.utc(2026, 12, 31, 10, 45),
      denyReason: reason,
      swapTriggered: true,
      backups: const [
        BackupVendorRecommendationModel(
          vendorId: 'vnd_backup',
          name: 'Backup AV',
          rating: 4.7,
          category: 'Audio',
        ),
      ],
    );
    requests = [updated];
    return updated;
  }
}

void main() {
  group('VendorVerificationRequestModel parsing', () {
    test('parses request, expiry and backup recommendations', () {
      final request = VendorVerificationRequestModel.fromMap({
        'requestId': 'vver_parse',
        'vendorId': 'vnd_1',
        'vendorName': 'SoundCraft Audio',
        'category': 'Audio',
        'eventId': 'evt_1',
        'workflowId': 'wf_1',
        'city': 'Pune',
        'requestedBy': 'host_1',
        'requestedAt': '2026-12-31T09:00:00.000Z',
        'expiresAt': '2027-01-01T09:00:00.000Z',
        'status': 'pending',
        'preferredByUser': true,
        'backupRecommendations': [
          {
            'vendorId': 'vnd_2',
            'name': 'Alpha AV',
            'rating': 4.9,
            'category': 'Audio',
            'verified': true,
          },
        ],
        'swapTriggered': false,
      });
      expect(request.requestId, 'vver_parse');
      expect(request.vendorId, 'vnd_1');
      expect(request.isPending, isTrue);
      expect(request.preferredByUser, isTrue);
      expect(request.category, 'Audio');
      expect(request.eventId, 'evt_1');
      expect(request.expiresAt, DateTime.utc(2027, 1, 1, 9));
      final now = DateTime.utc(2026, 12, 31, 10);
      expect(request.remainingAt(now), const Duration(hours: 23));
      expect(request.isExpiredAt(now), isFalse);
      expect(request.isExpiredAt(DateTime.utc(2027, 1, 1, 9, 0, 1)), isTrue);
      expect(request.backupRecommendations, hasLength(1));
      expect(request.backupRecommendations.first.name, 'Alpha AV');
      expect(request.backupRecommendations.first.rating, 4.9);
    });

    test('parses denied request with reason and swap flag', () {
      final request = VendorVerificationRequestModel.fromMap({
        'requestId': 'vver_denied',
        'vendorId': 'vnd_1',
        'requestedBy': 'host_1',
        'status': 'denied',
        'denyReason': 'Not available',
        'swapTriggered': true,
        'decidedAt': '2026-12-31T10:15:00.000Z',
        'backupRecommendations': [
          {'vendorId': 'vnd_3', 'name': 'Backup Audio', 'rating': 4.2},
        ],
      });
      expect(request.isDenied, isTrue);
      expect(request.denyReason, 'Not available');
      expect(request.swapTriggered, isTrue);
      expect(request.decidedAt, DateTime.utc(2026, 12, 31, 10, 15));
      expect(request.backupRecommendations.single.name, 'Backup Audio');
    });
  });

  group('VendorVerificationApiService', () {
    test('fetches vendor-scoped verification requests with bearer auth', () async {
      final mockClient = MockClient((request) async {
        expect(request.method, 'GET');
        expect(request.url.path, '/api/rfq/vendor/vnd_1/verifications');
        expect(request.headers['Authorization'], 'Bearer test-token');
        return http.Response(
          jsonEncode({
            'success': true,
            'vendorId': 'vnd_1',
            'requests': [
              {
                'requestId': 'vver_api_1',
                'vendorId': 'vnd_1',
                'category': 'Lighting',
                'requestedBy': 'host_1',
                'requestedAt': '2026-12-31T09:00:00.000Z',
                'expiresAt': '2027-01-01T09:00:00.000Z',
                'status': 'pending',
              },
            ],
          }),
          200,
          headers: {'content-type': 'application/json'},
        );
      });
      final service = VendorVerificationApiService(
        client: mockClient,
        baseUrl: 'http://localhost:3000/api/rfq',
        tokenProvider: () async => 'test-token',
      );
      final requests = await service.fetchVendorVerifications('vnd_1');
      expect(requests, hasLength(1));
      expect(requests.first.requestId, 'vver_api_1');
      expect(requests.first.category, 'Lighting');
      expect(requests.first.isPending, isTrue);
    });

    test('verifies request with optional note', () async {
      final mockClient = MockClient((request) async {
        expect(request.method, 'POST');
        expect(request.url.path, '/api/rfq/verifications/vver_1/verify');
        final body = jsonDecode(request.body) as Map<String, dynamic>;
        expect(body['note'], 'Documents uploaded');
        return http.Response(
          jsonEncode({
            'success': true,
            'request': {
              'requestId': 'vver_1',
              'vendorId': 'vnd_1',
              'requestedBy': 'host_1',
              'status': 'verified',
              'decisionNote': 'Documents uploaded',
              'decidedAt': '2026-12-31T10:30:00.000Z',
              'backupRecommendations': [],
            },
          }),
          200,
        );
      });
      final service = VendorVerificationApiService(
        client: mockClient,
        baseUrl: 'http://localhost:3000/api/rfq',
        tokenProvider: () async => 'test-token',
      );
      final updated = await service.verifyRequest(
        'vver_1',
        note: 'Documents uploaded',
      );
      expect(updated.isVerified, isTrue);
      expect(updated.decisionNote, 'Documents uploaded');
    });

    test('denies request with reason and parses backup recommendations', () async {
      final mockClient = MockClient((request) async {
        expect(request.method, 'POST');
        expect(request.url.path, '/api/rfq/verifications/vver_1/deny');
        final body = jsonDecode(request.body) as Map<String, dynamic>;
        expect(body['reason'], 'Not available on event date');
        return http.Response(
          jsonEncode({
            'success': true,
            'swapTriggered': true,
            'backupRecommendations': [
              {
                'vendorId': 'vnd_backup',
                'name': 'Backup AV',
                'rating': 4.7,
                'category': 'Audio',
              },
            ],
            'request': {
              'requestId': 'vver_1',
              'vendorId': 'vnd_1',
              'requestedBy': 'host_1',
              'status': 'denied',
              'denyReason': 'Not available on event date',
              'backupRecommendations': [],
            },
          }),
          200,
        );
      });
      final service = VendorVerificationApiService(
        client: mockClient,
        baseUrl: 'http://localhost:3000/api/rfq',
        tokenProvider: () async => 'test-token',
      );
      final updated = await service.denyRequest(
        'vver_1',
        reason: 'Not available on event date',
      );
      expect(updated.isDenied, isTrue);
      expect(updated.denyReason, 'Not available on event date');
      expect(updated.swapTriggered, isTrue);
      expect(updated.backupRecommendations, hasLength(1));
      expect(updated.backupRecommendations.first.name, 'Backup AV');
    });
  });

  group('VendorVerificationPanel widgets', () {
    void configureViewport(WidgetTester tester) {
      tester.view.physicalSize = const Size(900, 1800);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(() {
        tester.view.resetPhysicalSize();
        tester.view.resetDevicePixelRatio();
      });
    }

    Widget wrap(Widget child) {
      return MaterialApp(
        theme: ThemeData.dark(),
        home: Scaffold(body: child),
      );
    }

    testWidgets('shows pending request with 24h countdown and verifies with note', (
      tester,
    ) async {
      configureViewport(tester);
      final fixedNow = DateTime.utc(2026, 12, 31, 10);
      final fakeApi = FakeVendorVerificationApiService(
        requests: [_makeRequest()],
      );

      await tester.pumpWidget(
        wrap(
          VendorVerificationPanel(
            vendorId: 'vnd_1',
            apiService: fakeApi,
            clock: () => fixedNow,
            countdownTick: Duration.zero,
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Verification requests'), findsOneWidget);
      expect(find.text('Audio verification request'), findsOneWidget);
      expect(find.text('PENDING'), findsOneWidget);
      expect(find.textContaining('2h 30m 5s left'), findsOneWidget);

      await tester.tap(find.byKey(const Key('verification_verify_vver_1')));
      await tester.pumpAndSettle();
      expect(find.text('Verify request'), findsOneWidget);
      await tester.enterText(
        find.byKey(const Key('verification_verify_note_input')),
        'I can fulfil this event',
      );
      await tester.tap(find.byKey(const Key('verification_verify_confirm_button')));
      await tester.pumpAndSettle();

      final verifyCall = fakeApi.calls.firstWhere((c) => c['action'] == 'verify');
      expect(verifyCall['requestId'], 'vver_1');
      expect(verifyCall['note'], 'I can fulfil this event');
      expect(find.text('VERIFIED'), findsOneWidget);
      expect(find.text('Note: I can fulfil this event'), findsOneWidget);
      expect(find.text('Verify'), findsNothing);
    });

    testWidgets('deny requires a reason then shows backup vendors are being suggested', (
      tester,
    ) async {
      configureViewport(tester);
      final fakeApi = FakeVendorVerificationApiService(
        requests: [_makeRequest()],
      );

      await tester.pumpWidget(
        wrap(
          VendorVerificationPanel(
            vendorId: 'vnd_1',
            apiService: fakeApi,
            clock: () => DateTime.utc(2026, 12, 31, 10),
            countdownTick: Duration.zero,
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.byKey(const Key('verification_deny_vver_1')));
      await tester.pumpAndSettle();
      expect(find.text('Deny request'), findsWidgets);

      // Empty reason is rejected client-side
      await tester.tap(find.byKey(const Key('verification_deny_confirm_button')));
      await tester.pump();
      expect(find.text('Please enter a reason for denying.'), findsOneWidget);

      await tester.enterText(
        find.byKey(const Key('verification_deny_reason_input')),
        'Not available on event date',
      );
      await tester.tap(find.byKey(const Key('verification_deny_confirm_button')));
      await tester.pumpAndSettle();

      final denyCall = fakeApi.calls.firstWhere((c) => c['action'] == 'deny');
      expect(denyCall['reason'], 'Not available on event date');
      expect(find.text('DENIED'), findsOneWidget);
      expect(find.text('Reason: Not available on event date'), findsOneWidget);
      expect(
        find.text('Backup vendors are being suggested to the organizer.'),
        findsOneWidget,
      );
      expect(find.textContaining('Backup AV'), findsOneWidget);
    });

    testWidgets('refresh updates an auto-expired request with swap backups', (
      tester,
    ) async {
      configureViewport(tester);
      final fakeApi = FakeVendorVerificationApiService(
        requests: [_makeRequest()],
      );

      await tester.pumpWidget(
        wrap(
          VendorVerificationPanel(
            vendorId: 'vnd_1',
            apiService: fakeApi,
            clock: () => DateTime.utc(2026, 12, 31, 10),
            countdownTick: Duration.zero,
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('PENDING'), findsOneWidget);

      // Server auto-expires pending requests when listed after 24h
      fakeApi.requests = [
        _makeRequest(
          status: 'expired',
          decidedAt: DateTime.utc(2027, 1, 1, 12, 30, 6),
          decisionNote: 'Verification request expired after 24 hours.',
          swapTriggered: true,
          backups: const [
            BackupVendorRecommendationModel(
              vendorId: 'vnd_backup2',
              name: 'Backup Audio 3',
              rating: 3.9,
            ),
          ],
        ),
      ];

      await tester.tap(find.byKey(const Key('vendor_verification_refresh_button')));
      await tester.pumpAndSettle();

      expect(
        fakeApi.calls.where((c) => c['action'] == 'fetch').length,
        2,
      );
      expect(find.text('EXPIRED'), findsOneWidget);
      expect(
        find.text('Backup vendors are being suggested to the organizer.'),
        findsOneWidget,
      );
      expect(find.textContaining('Backup Audio 3'), findsOneWidget);
    });

    testWidgets('shows empty state when no verification requests exist', (
      tester,
    ) async {
      configureViewport(tester);
      final fakeApi = FakeVendorVerificationApiService(requests: []);

      await tester.pumpWidget(
        wrap(
          VendorVerificationPanel(
            vendorId: 'vnd_1',
            apiService: fakeApi,
            countdownTick: Duration.zero,
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('No verification requests yet'), findsOneWidget);
    });

    testWidgets('Quote requests screen switches to Verification tab', (
      tester,
    ) async {
      configureViewport(tester);
      final fakeVerification = FakeVendorVerificationApiService(
        requests: [
          _makeRequest(
            expiresAt: DateTime.now().add(const Duration(hours: 23)),
          ),
        ],
      );
      final rfqClient = MockClient((request) async {
        return http.Response(
          jsonEncode({'success': true, 'packages': []}),
          200,
          headers: {'content-type': 'application/json'},
        );
      });
      final rfqService = RfqApiService(client: rfqClient);

      await tester.pumpWidget(
        MaterialApp(
          theme: ThemeData.dark(),
          home: VendorRfqInboxView(
            vendorId: 'vnd_1',
            vendorName: 'SoundCraft Audio',
            apiService: rfqService,
            verificationApiService: fakeVerification,
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Quote requests'), findsOneWidget);
      expect(find.textContaining('No quote requests yet'), findsOneWidget);

      await tester.tap(find.byKey(const Key('vendor_rfq_tab_verification')));
      await tester.pumpAndSettle();

      expect(
        fakeVerification.calls.any(
          (c) => c['action'] == 'fetch' && c['vendorId'] == 'vnd_1',
        ),
        isTrue,
      );
      expect(find.text('Verification requests'), findsOneWidget);
      expect(find.text('PENDING'), findsOneWidget);

      // Dispose panel so its countdown timer is cancelled cleanly.
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pump();
    });
  });
}
