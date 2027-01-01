import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'package:eventology_app/models/partner_inventory_model.dart';
import 'package:eventology_app/models/partner_models.dart';
import 'package:eventology_app/models/work_order_model.dart';
import 'package:eventology_app/services/admin_partner_api_service.dart';
import 'package:eventology_app/services/file_pick_service.dart';
import 'package:eventology_app/services/partner_api_service.dart';
import 'package:eventology_app/services/work_order_api_service.dart';

PickedUploadFile _file({
  String name = 'sheet.csv',
  String content = 'itemName,unit\nLight,pcs',
  String mime = 'text/csv',
}) {
  return PickedUploadFile(
    name: name,
    bytes: Uint8List.fromList(utf8.encode(content)),
    mimeType: mime,
  );
}

PartnerProfileModel _sampleProfile() {
  return const PartnerProfileModel(
    partnerType: 'vendor',
    fullName: 'Asha Rao',
    email: 'asha@example.com',
    entityType: 'company',
    cin: 'U74999MH2020PTC123456',
    pan: 'ABCDE1234F',
    gstin: '22AAAAA0000A1Z5',
    primaryPhone: '9876543210',
    secondaryPhone: '9876543211',
    backupPhone: '9876543212',
    whatsapp: '9876543210',
    businessName: 'Royal Catering',
    address: '12 MG Road',
    city: 'Raipur',
    state: 'Chhattisgarh',
    pincode: '492001',
    website: 'https://royal.example.com',
    yearsExperience: 6,
    serviceCities: ['Raipur', 'Bhilai'],
    eventTypes: ['Wedding'],
    bookingTerms: '50% advance',
    cancellationPolicy: '50% refund 14 days before',
    socialLinks: {'instagram': 'https://instagram.com/royal'},
    primaryCategoryId: 'cat_catering',
    primaryCategoryName: 'Catering',
    secondaryCategoryIds: ['cat_decor'],
    services: ['Veg Catering'],
    keywords: ['Veg Catering'],
  );
}

void main() {
  group('PartnerApiService', () {
    test('fetchCategories loads live categories and falls back on failure', () async {
      final liveClient = MockClient((request) async {
        expect(request.url.path, '/api/public/categories');
        return http.Response(
          jsonEncode({
            'categories': [
              {
                'id': 'cat_live',
                'name': 'Live Catering',
                'kind': 'vendor',
                'services': [
                  {'name': 'Live Counter'},
                ],
              },
            ],
          }),
          200,
        );
      });
      final liveApi = PartnerApiService(
        client: liveClient,
        baseUrl: 'http://example.test/api/partner',
        publicBaseUrl: 'http://example.test/api/public',
        tokenProvider: () async => 'tok',
      );
      final live = await liveApi.fetchCategories();
      expect(live, hasLength(1));
      expect(live.first.id, 'cat_live');
      expect(live.first.subCategories, ['Live Counter']);

      final failingClient = MockClient((_) async => http.Response('err', 500));
      final fallbackApi = PartnerApiService(
        client: failingClient,
        baseUrl: 'http://example.test/api/partner',
        publicBaseUrl: 'http://example.test/api/public',
        tokenProvider: () async => 'tok',
      );
      final fallback = await fallbackApi.fetchCategories();
      expect(fallback, isNotEmpty);
      expect(fallback.any((c) => c.kind == 'venue'), isTrue);
    });

    test('registerPartner posts contract payload with auth token and parses response', () async {
      late Map<String, dynamic> captured;
      final client = MockClient((request) async {
        expect(request.method, 'POST');
        expect(request.url.path, '/api/partner/register');
        expect(request.headers['Authorization'], 'Bearer tok');
        captured = jsonDecode(request.body) as Map<String, dynamic>;
        return http.Response(
          jsonEncode({
            'partner': {
              'partnerId': 'prt_1',
              'status': 'draft',
              'uid': 'u1',
            },
          }),
          201,
        );
      });
      final api = PartnerApiService(
        client: client,
        baseUrl: 'http://example.test/api/partner',
        tokenProvider: () async => 'tok',
      );
      final saved = await api.registerPartner(_sampleProfile());
      expect(captured['partnerType'], 'vendor');
      expect(captured['fullName'], 'Asha Rao');
      expect(captured['contactPerson'], 'Asha Rao');
      expect(captured['ownerName'], 'Asha Rao');
      expect(captured['cin'], 'U74999MH2020PTC123456');
      expect(captured['pan'], 'ABCDE1234F');
      expect(captured['gstin'], '22AAAAA0000A1Z5');
      expect(captured['website'], 'https://royal.example.com');
      expect(captured['primaryPhone'], '9876543210');
      expect(captured['phonePrimary'], '9876543210');
      expect(captured['secondaryPhone'], '9876543211');
      expect(captured['phoneSecondary'], '9876543211');
      expect(captured['backupPhone'], '9876543212');
      expect(captured['phoneBackup'], '9876543212');
      expect(captured['primaryCategoryId'], 'cat_catering');
      expect(captured['secondaryCategoryIds'], ['cat_decor']);
      expect(captured['businessName'], 'Royal Catering');
      expect(saved.partnerId, 'prt_1');
      expect(saved.businessName, 'Royal Catering');
      expect(saved.status, 'draft');
    });

    test('fetchMyPartner returns null on 404 and parses profile on 200', () async {
      final notFound = PartnerApiService(
        client: MockClient((_) async => http.Response('{}', 404)),
        baseUrl: 'http://example.test/api/partner',
        tokenProvider: () async => 'tok',
      );
      expect(await notFound.fetchMyPartner(), isNull);

      final api = PartnerApiService(
        client: MockClient((request) async {
          expect(request.url.path, '/api/partner/me');
          return http.Response(
            jsonEncode({
              'partner': {
                'partnerId': 'prt_2',
                'partnerType': 'venue',
                'status': 'under_review',
                'ownerName': 'Vikram Halls',
                'gstin': '22AAAAA0000A1Z5',
                'website': 'https://grandhall.example.com',
                'phonePrimary': '9876543210',
                'phoneSecondary': '9876543211',
                'phoneBackup': '9876543212',
                'documents': [
                  {
                    'documentId': 'doc_1',
                    'type': 'gst_certificate',
                    'fileName': 'gst_certificate.pdf',
                  },
                ],
                'digiLocker': {'configured': false, 'verified': false},
              },
            }),
            200,
          );
        }),
        baseUrl: 'http://example.test/api/partner',
        tokenProvider: () async => 'tok',
      );
      final profile = await api.fetchMyPartner();
      expect(profile, isNotNull);
      expect(profile!.partnerType, 'venue');
      expect(profile.status, 'under_review');
      expect(profile.statusLabel, 'Under Review');
      expect(profile.fullName, 'Vikram Halls');
      expect(profile.gstin, '22AAAAA0000A1Z5');
      expect(profile.website, 'https://grandhall.example.com');
      expect(profile.primaryPhone, '9876543210');
      expect(profile.secondaryPhone, '9876543211');
      expect(profile.backupPhone, '9876543212');
      expect(profile.documents.single.fileName, 'gst_certificate.pdf');
      expect(profile.showVerifiedBadge, isFalse);
    });

    test('submitApplication posts submit endpoint and returns submitted status', () async {
      late Map<String, dynamic> body;
      final api = PartnerApiService(
        client: MockClient((request) async {
          expect(request.method, 'POST');
          expect(request.url.path, '/api/partner/submit');
          body = jsonDecode(request.body) as Map<String, dynamic>;
          return http.Response(
            jsonEncode({'partner': {'partnerId': 'prt_1', 'status': 'submitted'}}),
            200,
          );
        }),
        baseUrl: 'http://example.test/api/partner',
        tokenProvider: () async => 'tok',
      );
      final result = await api.submitApplication(_sampleProfile());
      expect(body['primaryCategoryId'], 'cat_catering');
      expect(result.status, 'submitted');
      expect(result.statusLabel, 'Submitted');
    });

    test('uploadDocument sends multipart file to /documents', () async {
      late http.Request captured;
      final api = PartnerApiService(
        client: MockClient((request) async {
          captured = request;
          return http.Response(
            jsonEncode({
              'document': {
                'documentId': 'doc_9',
                'type': 'gst_certificate',
                'fileName': 'gst_certificate.pdf',
                'url': 'https://files.test/gst_certificate.pdf',
                'status': 'uploaded',
              },
            }),
            201,
          );
        }),
        baseUrl: 'http://example.test/api/partner',
        tokenProvider: () async => 'tok',
      );
      final doc = await api.uploadDocument(
        type: 'gst_certificate',
        file: _file(
          name: 'gst_certificate.pdf',
          content: 'PDF-BYTES',
          mime: 'application/pdf',
        ),
        label: 'GST certificate',
        categoryId: 'cat_catering',
      );
      expect(captured.method, 'POST');
      expect(captured.url.path, '/api/partner/documents');
      expect(captured.headers['content-type'], contains('multipart/form-data'));
      expect(captured.headers['Authorization'], 'Bearer tok');
      expect(captured.body, contains('gst_certificate'));
      expect(captured.body, contains('gst_certificate.pdf'));
      expect(captured.body, contains('PDF-BYTES'));
      expect(captured.body, contains('GST certificate'));
      expect(doc.documentId, 'doc_9');
      expect(doc.type, 'gst_certificate');
      expect(doc.fileName, 'gst_certificate.pdf');
      expect(doc.url, 'https://files.test/gst_certificate.pdf');
    });

    test('DigiLocker status reports not configured without faking verification', () async {
      final notConfigured = PartnerApiService(
        client: MockClient((_) async {
          return http.Response(
            jsonEncode({'configured': false, 'verified': true}),
            200,
          );
        }),
        baseUrl: 'http://example.test/api/partner',
        tokenProvider: () async => 'tok',
      );
      final status = await notConfigured.fetchDigiLockerStatus();
      expect(status.configured, isFalse);
      expect(status.verified, isFalse);
      expect(status.displayMessage, digiLockerNotConfiguredMessage);

      final missingEndpoint = PartnerApiService(
        client: MockClient((_) async => http.Response('not found', 404)),
        baseUrl: 'http://example.test/api/partner',
        tokenProvider: () async => 'tok',
      );
      final status2 = await missingEndpoint.fetchDigiLockerStatus();
      expect(status2.configured, isFalse);
      expect(status2.displayMessage, digiLockerNotConfiguredMessage);

      final configured = PartnerApiService(
        client: MockClient((request) async {
          expect(request.url.path, '/api/partner/digilocker/status');
          return http.Response(
            jsonEncode({'configured': true, 'status': 'verified', 'verified': true}),
            200,
          );
        }),
        baseUrl: 'http://example.test/api/partner',
        tokenProvider: () async => 'tok',
      );
      final status3 = await configured.fetchDigiLockerStatus();
      expect(status3.configured, isTrue);
      expect(status3.verified, isTrue);
    });

    test('startDigiLocker returns start url or not configured message', () async {
      final api = PartnerApiService(
        client: MockClient((request) async {
          expect(request.url.path, '/api/partner/digilocker/start');
          return http.Response(
            jsonEncode({
              'configured': true,
              'status': 'pending',
              'url': 'https://digilocker.example/auth',
            }),
            200,
          );
        }),
        baseUrl: 'http://example.test/api/partner',
        tokenProvider: () async => 'tok',
      );
      final started = await api.startDigiLocker();
      expect(started.configured, isTrue);
      expect(started.startUrl, 'https://digilocker.example/auth');
      expect(started.verified, isFalse);

      final unconfigured = PartnerApiService(
        client: MockClient((_) async => http.Response('{}', 503)),
        baseUrl: 'http://example.test/api/partner',
        tokenProvider: () async => 'tok',
      );
      final none = await unconfigured.startDigiLocker();
      expect(none.configured, isFalse);
      expect(none.displayMessage, digiLockerNotConfiguredMessage);
    });

    test('inventory CRUD endpoints use expected verbs and paths', () async {
      final calls = <String>[];
      final api = PartnerApiService(
        client: MockClient((request) async {
          calls.add('${request.method} ${request.url.path}');
          if (request.method == 'GET') {
            return http.Response(
              jsonEncode({
                'items': [
                  {
                    'itemId': 'inv_1',
                    'categoryId': 'cat_lighting',
                    'itemName': 'LED Par',
                    'unit': 'piece',
                    'quantity': 8,
                    'rateType': 'rental',
                    'rentalRate': 1200,
                    'photoUrl': 'https://img.test/par.jpg',
                  },
                ],
              }),
              200,
            );
          }
          if (request.method == 'POST') {
            final decoded = jsonDecode(request.body) as Map<String, dynamic>;
            expect(decoded['itemName'], 'LED Par');
            expect(decoded['unit'], 'piece');
            expect(decoded['photoUrl'], 'https://img.test/par.jpg');
            return http.Response(
              jsonEncode({'item': {'itemId': 'inv_new', ...decoded}}),
              201,
            );
          }
          if (request.method == 'PUT') {
            expect(request.url.path, '/api/partner/inventory/inv_1');
            return http.Response(jsonEncode({'item': {'itemId': 'inv_1'}}), 200);
          }
          if (request.method == 'DELETE') {
            expect(request.url.path, '/api/partner/inventory/inv_1');
            return http.Response('{}', 200);
          }
          return http.Response('err', 400);
        }),
        baseUrl: 'http://example.test/api/partner',
        tokenProvider: () async => 'tok',
      );

      final list = await api.fetchInventory();
      expect(list.single.itemName, 'LED Par');
      expect(list.single.quantity, 8);
      expect(list.single.rentalRate, 1200);

      const item = PartnerInventoryItemModel(
        categoryId: 'cat_lighting',
        itemName: 'LED Par',
        unit: 'piece',
        quantity: 4,
        rateType: 'rental',
        rentalRate: 1200,
        photoUrl: 'https://img.test/par.jpg',
      );
      final created = await api.createInventoryItem(item);
      expect(created.itemId, 'inv_new');
      final updated = await api.updateInventoryItem('inv_1', item);
      expect(updated.itemId, 'inv_1');
      await api.deleteInventoryItem('inv_1');
      expect(calls, containsAllInOrder([
        'GET /api/partner/inventory',
        'POST /api/partner/inventory',
        'PUT /api/partner/inventory/inv_1',
        'DELETE /api/partner/inventory/inv_1',
      ]));
    });

    test('downloadInventoryTemplate sends categoryId and format query params', () async {
      final api = PartnerApiService(
        client: MockClient((request) async {
          expect(request.url.path, '/api/partner/inventory/template');
          expect(request.url.queryParameters['categoryId'], 'cat_catering');
          expect(request.url.queryParameters['format'], 'xlsx');
          return http.Response.bytes(
            utf8.encode('XLSXBYTES'),
            200,
            headers: {
              'content-type':
                  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
              'content-disposition': 'attachment; filename="catering_template.xlsx"',
            },
          );
        }),
        baseUrl: 'http://example.test/api/partner',
        tokenProvider: () async => 'tok',
      );
      final template = await api.downloadInventoryTemplate(
        categoryId: 'cat_catering',
        format: 'xlsx',
      );
      expect(template.fileName, 'catering_template.xlsx');
      expect(utf8.decode(template.bytes), 'XLSXBYTES');
      expect(template.mimeType, contains('spreadsheetml'));
    });

    test('importInventory previews then commits with multipart payload', () async {
      final calls = <String>[];
      final api = PartnerApiService(
        client: MockClient((request) async {
          calls.add(
            '${request.method} ${request.url.path}?commit=${request.url.queryParameters['commit']}',
          );
          expect(request.headers['content-type'], contains('multipart/form-data'));
          expect(request.body, contains('sheet.csv'));
          expect(request.body, contains('commit'));
          if (request.url.queryParameters['commit'] == 'true') {
            return http.Response(
              jsonEncode({
                'committed': true,
                'importedCount': 1,
                'rows': [
                  {'row': 1, 'itemName': 'Light', 'status': 'ok'},
                ],
                'items': [
                  {
                    'itemId': 'inv_imp_1',
                    'categoryId': 'cat_lighting',
                    'itemName': 'Light',
                    'unit': 'pcs',
                    'quantity': 2,
                    'rateType': 'rental',
                    'rentalRate': 500,
                    'photoUrl': 'https://img.test/l.jpg',
                  },
                ],
              }),
              200,
            );
          }
          return http.Response(
            jsonEncode({
              'preview': true,
              'committed': false,
              'rows': [
                {'row': 1, 'itemName': 'Light', 'status': 'ok'},
                {'row': 2, 'itemName': '', 'status': 'error', 'message': 'Unit is required'},
              ],
              'errors': [
                {'row': 2, 'field': 'unit', 'message': 'Unit is required'},
              ],
              'items': [
                {
                  'categoryId': 'cat_lighting',
                  'itemName': 'Light',
                  'unit': 'pcs',
                  'quantity': 2,
                  'rateType': 'rental',
                  'rentalRate': 500,
                  'photoUrl': 'https://img.test/l.jpg',
                },
              ],
            }),
            200,
          );
        }),
        baseUrl: 'http://example.test/api/partner',
        tokenProvider: () async => 'tok',
      );

      final preview = await api.importInventory(
        file: _file(),
        commit: false,
        categoryId: 'cat_lighting',
      );
      expect(preview.committed, isFalse);
      expect(preview.items, hasLength(1));
      expect(preview.rows, hasLength(2));
      expect(preview.errors.single.field, 'unit');
      expect(preview.hasErrors, isTrue);

      final committed = await api.importInventory(
        file: _file(),
        commit: true,
        categoryId: 'cat_lighting',
      );
      expect(committed.committed, isTrue);
      expect(committed.importedCount, 1);
      expect(committed.items.single.itemName, 'Light');
      expect(calls, [
        'POST /api/partner/inventory/import?commit=null',
        'POST /api/partner/inventory/import?commit=true',
      ]);
    });
  });

  group('WorkOrderApiService', () {
    test('parses work orders with venue/vendor sections and 24h/36h deadlines', () async {
      final api = WorkOrderApiService(
        client: MockClient((request) async {
          expect(request.url.path, '/api/work-orders');
          return http.Response(
            jsonEncode({
              'workOrders': [
                {
                  'id': 'wo_onboarded',
                  'eventId': 'evt_1',
                  'eventTitle': 'Wedding Gala',
                  'partnerType': 'vendor',
                  'status': 'sent',
                  'onboarded': true,
                  'sentAt': '2026-12-31T08:00:00.000Z',
                  'scopeItems': ['Stage lighting', 'Sound system'],
                  'vendorRequirements': ['Crew of 4'],
                  'venueDetails': {'Hall': 'Grand Ballroom', 'Capacity': '800'},
                  'schedule': {
                    'loadIn': '2027-01-05 08:00',
                    'setup': '10:00',
                    'show': '18:00',
                    'strike': '23:00',
                  },
                  'paymentTerms': '50% advance, 50% on completion',
                },
                {
                  'id': 'wo_external',
                  'eventTitle': 'External Event',
                  'status': 'sent',
                  'source': 'external',
                  'createdAt': '2026-12-31T08:00:00.000Z',
                },
              ],
            }),
            200,
          );
        }),
        baseUrl: 'http://example.test/api/work-orders',
        tokenProvider: () async => 'tok',
      );
      final orders = await api.listWorkOrders();
      expect(orders, hasLength(2));
      final first = orders.first;
      expect(first.workOrderId, 'wo_onboarded');
      expect(first.isOnboardedPartner, isTrue);
      expect(first.responseWindow, const Duration(hours: 24));
      expect(first.scopeItems, ['Stage lighting', 'Sound system']);
      expect(first.vendorRequirements, ['Crew of 4']);
      expect(first.venueDetails['Hall'], 'Grand Ballroom');
      expect(first.loadIn, '2027-01-05 08:00');
      expect(first.setup, '10:00');
      expect(first.show, '18:00');
      expect(first.strike, '23:00');
      expect(first.paymentTerms, contains('50% advance'));
      final now = DateTime.utc(2026, 12, 31, 20);
      expect(first.remainingAt(now), const Duration(hours: 12));
      expect(first.formatRemaining(first.remainingAt(now)), '12h 0m left');
      final second = orders[1];
      expect(second.isOnboardedPartner, isFalse);
      expect(second.responseWindow, const Duration(hours: 36));
      expect(second.remainingAt(now), const Duration(hours: 24));
    });

    test('quote, accept, decline and change revise endpoints match contract', () async {
      final calls = <String>[];
      final bodies = <String, Map<String, dynamic>>{};
      final api = WorkOrderApiService(
        client: MockClient((request) async {
          calls.add('${request.method} ${request.url.path}');
          if (request.body.isNotEmpty) {
            bodies[request.url.path] = jsonDecode(request.body) as Map<String, dynamic>;
          }
          return http.Response(
            jsonEncode({
              'workOrder': {
                'id': 'wo_1',
                'eventTitle': 'Gala',
                'status': 'quoted',
                'quoteItems': [
                  {'description': 'Lighting', 'quantity': 1, 'unit': 'day', 'unitRate': 5000},
                ],
              },
            }),
            200,
          );
        }),
        baseUrl: 'http://example.test/api/work-orders',
        tokenProvider: () async => 'tok',
      );

      await api.submitQuote('wo_1', items: const [
        WorkOrderQuoteItemModel(
          description: 'Lighting',
          quantity: 2,
          unit: 'day',
          unitRate: 2500,
        ),
      ], notes: 'Includes crew');
      expect(calls.last, 'POST /api/work-orders/wo_1/quote');
      expect(bodies['/api/work-orders/wo_1/quote']!['total'], 5000);
      expect((bodies['/api/work-orders/wo_1/quote']!['items'] as List), hasLength(1));
      expect(bodies['/api/work-orders/wo_1/quote']!['notes'], 'Includes crew');

      await api.acceptWorkOrder('wo_1');
      expect(calls.last, 'POST /api/work-orders/wo_1/accept');

      await api.declineWorkOrder('wo_1', reason: 'Date unavailable');
      expect(calls.last, 'POST /api/work-orders/wo_1/decline');
      expect(bodies['/api/work-orders/wo_1/decline']!['reason'], 'Date unavailable');

      await api.reviseChangeRequest(
        'wo_1',
        'chg_1',
        items: const [
          WorkOrderQuoteItemModel(description: 'Lighting', quantity: 1, unit: 'day', unitRate: 6000),
        ],
        notes: 'Revised for extra hours',
      );
      expect(calls.last, 'POST /api/work-orders/wo_1/changes/chg_1/revise');
      expect(bodies['/api/work-orders/wo_1/changes/chg_1/revise']!['total'], 6000);
      expect(bodies['/api/work-orders/wo_1/changes/chg_1/revise']!['items'], hasLength(1));

      await api.acceptRevisedChange('wo_1', 'chg_1');
      expect(bodies['/api/work-orders/wo_1/changes/chg_1/revise']!['accept'], true);
    });

    test('decline rejects empty reason and quote rejects empty items', () async {
      final api = WorkOrderApiService(
        client: MockClient((_) async => http.Response('{}', 200)),
        baseUrl: 'http://example.test/api/work-orders',
        tokenProvider: () async => 'tok',
      );
      expect(
        () => api.declineWorkOrder('wo_1', reason: '  '),
        throwsArgumentError,
      );
      expect(
        () => api.submitQuote('wo_1', items: const []),
        throwsArgumentError,
      );
    });
  });

  group('AdminPartnerApiService', () {
    test('lists submitted partners with docs, inventory and DigiLocker status', () async {
      final api = AdminPartnerApiService(
        client: MockClient((request) async {
          expect(request.method, 'GET');
          expect(request.url.path, '/api/admin/partners');
          expect(request.url.queryParameters['status'], 'submitted');
          return http.Response(
            jsonEncode({
              'partners': [
                {
                  'partner': {
                    'partnerId': 'prt_1',
                    'partnerType': 'venue',
                    'status': 'submitted',
                    'fullName': 'Vikram Halls',
                    'businessName': 'Grand Hall',
                    'email': 'grand@example.com',
                    'primaryPhone': '9876543210',
                    'secondaryPhone': '9876543211',
                    'backupPhone': '9876543212',
                    'digiLocker': {'configured': false, 'verified': false},
                  },
                  'documents': [
                    {'documentId': 'd1', 'type': 'gst_certificate', 'fileName': 'gst.pdf'},
                  ],
                  'inventory': [
                    {
                      'itemId': 'inv_1',
                      'categoryId': 'cat_venue',
                      'itemName': 'Main Hall',
                      'unit': 'day',
                      'quantity': 1,
                      'rateType': 'rental',
                      'rentalRate': 50000,
                      'photoUrl': 'https://img.test/hall.jpg',
                    },
                  ],
                  'digiLocker': {'configured': false, 'verified': false},
                },
              ],
            }),
            200,
          );
        }),
        baseUrl: 'http://example.test/api/admin',
        tokenProvider: () async => 'tok',
      );
      final partners = await api.listPartners(status: 'submitted');
      expect(partners, hasLength(1));
      final p = partners.single;
      expect(p.id, 'prt_1');
      expect(p.profile.businessName, 'Grand Hall');
      expect(p.documents.single.fileName, 'gst.pdf');
      expect(p.inventory.single.itemName, 'Main Hall');
      expect(p.digiLocker.configured, isFalse);
      expect(p.digiLocker.displayMessage, digiLockerNotConfiguredMessage);
    });

    test('approve and reject endpoints validate reason', () async {
      final calls = <String>[];
      final bodies = <String, Map<String, dynamic>>{};
      final api = AdminPartnerApiService(
        client: MockClient((request) async {
          calls.add('${request.method} ${request.url.path}');
          if (request.body.isNotEmpty) {
            bodies[request.url.path] = jsonDecode(request.body) as Map<String, dynamic>;
          }
          return http.Response(jsonEncode({'success': true}), 200);
        }),
        baseUrl: 'http://example.test/api/admin',
        tokenProvider: () async => 'tok',
      );
      await api.approvePartner('prt_1');
      expect(calls.last, 'POST /api/admin/partners/prt_1/approve');
      await api.rejectPartner('prt_1', reason: 'GST document unreadable');
      expect(calls.last, 'POST /api/admin/partners/prt_1/reject');
      expect(bodies['/api/admin/partners/prt_1/reject']!['reason'], 'GST document unreadable');
      expect(
        () => api.rejectPartner('prt_1', reason: ''),
        throwsArgumentError,
      );
    });

    test('partner leads list and PATCH status + note', () async {
      final api = AdminPartnerApiService(
        client: MockClient((request) async {
          if (request.method == 'GET') {
            expect(request.url.path, '/api/admin/partner-leads');
            expect(request.url.queryParameters['status'], 'new');
            return http.Response(
              jsonEncode({
                'leads': [
                  {
                    'leadId': 'lead_1',
                    'businessName': 'Sharma Decor',
                    'contactName': 'Ravi Sharma',
                    'phone': '9999999999',
                    'city': 'Raipur',
                    'status': 'new',
                    'note': '',
                  },
                ],
              }),
              200,
            );
          }
          expect(request.method, 'PATCH');
          expect(request.url.path, '/api/admin/partner-leads/lead_1');
          final body = jsonDecode(request.body) as Map<String, dynamic>;
          expect(body['status'], 'contacted');
          expect(body['note'], 'Called on Monday');
          return http.Response(
            jsonEncode({
              'lead': {
                'leadId': 'lead_1',
                'businessName': 'Sharma Decor',
                'status': 'contacted',
                'note': 'Called on Monday',
              },
            }),
            200,
          );
        }),
        baseUrl: 'http://example.test/api/admin',
        tokenProvider: () async => 'tok',
      );
      final leads = await api.listLeads(status: 'new');
      expect(leads.single.businessName, 'Sharma Decor');
      final updated = await api.updateLead(
        'lead_1',
        status: 'contacted',
        note: 'Called on Monday',
      );
      expect(updated!.status, 'contacted');
      expect(updated.note, 'Called on Monday');
      expect(
        () => api.updateLead('lead_1', status: 'bogus'),
        throwsArgumentError,
      );
    });
  });
}
