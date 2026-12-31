import 'dart:convert';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'package:eventology_app/features/user/bookings/screens/booking_checkout_screen.dart';
import 'package:eventology_app/features/user/bookings/screens/customer_bookings_screen.dart';
import 'package:eventology_app/models/bookings_model.dart';
import 'package:eventology_app/models/quotations_model.dart';
import 'package:eventology_app/services/payment_api_service.dart';
import 'package:eventology_app/services/quotation_api_service.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  final sampleBooking = BookingModel(
    bookingId: 'bk_photo_123',
    eventId: 'evt_wedding_456',
    customerId: 'cust_alice_101',
    vendorId: 'vnd_lenscraft',
    serviceId: 'srv_photo_pkg',
    amount: 125000.0,
    amountInPaise: 12500000,
    currency: 'INR',
    quotationId: 'qt_lenscraft_789',
    enquiryId: 'enq_photo_001',
    status: 'confirmed',
    paymentStatus: 'unpaid',
    bookingDate: Timestamp.fromDate(DateTime.parse('2026-11-15T10:00:00.000Z')),
    createdAt: Timestamp.fromDate(DateTime.parse('2026-10-28T10:00:00.000Z')),
  );

  final sampleQuotation = QuotationModel(
    quotationId: 'qt_lenscraft_789',
    enquiryId: 'enq_photo_001',
    vendorId: 'vnd_lenscraft',
    customerId: 'cust_alice_101',
    eventId: 'evt_wedding_456',
    serviceId: 'srv_photo_pkg',
    currency: 'INR',
    lineItems: const [
      QuotationLineItemModel(
        description: 'Full Day Cinematic Wedding Coverage',
        quantity: 1,
        unitPricePaise: 10000000, // ₹1,00,000
        totalPaise: 10000000,
      ),
      QuotationLineItemModel(
        description: 'Premium Leather Album',
        quantity: 1,
        unitPricePaise: 2500000, // ₹25,000
        totalPaise: 2500000,
      ),
    ],
    subtotalPaise: 12500000,
    taxPaise: 0,
    totalAmountPaise: 12500000,
    validUntil: DateTime.parse('2026-11-05T23:59:59.000Z'),
    status: 'accepted',
    bookingId: 'bk_photo_123',
    submittedBy: 'vendor_lenscraft',
    inclusions: const ['Raw high-res footage', 'Color grading included'],
    exclusions: const ['Accommodation for destination shoots'],
    notes: 'Advance booking confirmed via accepted quotation.',
    createdAt: DateTime.parse('2026-10-28T09:00:00.000Z'),
    updatedAt: DateTime.parse('2026-10-28T09:30:00.000Z'),
  );

  Map<String, dynamic> sampleQuotationJson() {
    return {
      'quotationId': sampleQuotation.quotationId,
      'enquiryId': sampleQuotation.enquiryId,
      'eventId': sampleQuotation.eventId,
      'customerId': sampleQuotation.customerId,
      'vendorId': sampleQuotation.vendorId,
      'serviceId': sampleQuotation.serviceId,
      'currency': sampleQuotation.currency,
      'lineItems': sampleQuotation.lineItems.map((e) => e.toMap()).toList(),
      'subtotalPaise': sampleQuotation.subtotalPaise,
      'taxPaise': sampleQuotation.taxPaise,
      'totalAmountPaise': sampleQuotation.totalAmountPaise,
      'validUntil': sampleQuotation.validUntil.toIso8601String(),
      'status': sampleQuotation.status,
      'bookingId': sampleQuotation.bookingId,
      'submittedBy': sampleQuotation.submittedBy,
      'inclusions': sampleQuotation.inclusions,
      'exclusions': sampleQuotation.exclusions,
      'notes': sampleQuotation.notes,
      'createdAt': sampleQuotation.createdAt.toIso8601String(),
      'updatedAt': sampleQuotation.updatedAt.toIso8601String(),
    };
  }

  Widget buildTestWidget({
    required BookingModel booking,
    PaymentApiService? paymentApi,
    QuotationApiService? quotationApi,
  }) {
    return MaterialApp(
      home: Scaffold(
        body: BookingCheckoutScreen(
          bookingId: booking.id,
          initialBooking: booking,
          paymentApiService: paymentApi,
          quotationApiService: quotationApi,
        ),
      ),
    );
  }

  group('BookingCheckoutScreen - UI & Financial Breakdown', () {
    testWidgets(
      '1. Displays agreed quotation breakdown, line items, and amount due',
      (tester) async {
        final mockQuotationClient = MockClient((request) async {
          if (request.url.path.endsWith('/quotations/qt_lenscraft_789')) {
            return http.Response(
              jsonEncode({'quotation': sampleQuotationJson()}),
              200,
            );
          }
          return http.Response(jsonEncode({'error': 'Not found'}), 404);
        });

        final mockPaymentClient = MockClient((request) async {
          return http.Response(jsonEncode({'payments': []}), 200);
        });

        final quotationApi = QuotationApiService(
          client: mockQuotationClient,
          tokenProvider: () async => 'test_token',
        );
        final paymentApi = PaymentApiService(
          client: mockPaymentClient,
          tokenProvider: () async => 'test_token',
        );

        await tester.pumpWidget(
          buildTestWidget(
            booking: sampleBooking,
            paymentApi: paymentApi,
            quotationApi: quotationApi,
          ),
        );

        await tester.pumpAndSettle();

        // Invariant: Header shows booking reference
        expect(find.text('BOOKING CHECKOUT'), findsOneWidget);
        expect(find.text('Booking #BK_PHOTO'), findsOneWidget);
        expect(find.text('PAYMENT DUE'), findsOneWidget);

        // Invariant: Exact itemized line items appear
        expect(
          find.text('Full Day Cinematic Wedding Coverage'),
          findsOneWidget,
        );
        expect(find.text('Premium Leather Album'), findsOneWidget);

        // Invariant: Inclusions rendered
        expect(find.textContaining('Raw high-res footage'), findsOneWidget);

        // Invariant: Agreed total matches quotation; default 30-50-20 due now is 30%
        expect(
          find.text('₹1,25,000.00'),
          findsAtLeast(2),
        ); // Subtotal and Total Agreed Amount
        expect(
          find.byKey(const Key('due_now_amount')),
          findsOneWidget,
        );
        expect(
          tester.widget<Text>(find.byKey(const Key('due_now_amount'))).data,
          '₹37,500.00',
        );

        // Invariant: Accurate payment & settlement disclosure is displayed
        expect(find.text('Payment & Settlement Disclosure'), findsOneWidget);
        expect(find.textContaining('Verification Status'), findsOneWidget);
        expect(find.textContaining('Test Payment Mode'), findsOneWidget);
        expect(find.textContaining('Payment record'), findsOneWidget);
        expect(find.textContaining('Vendor payouts'), findsAtLeastNWidgets(1));

        // Invariant: Regression check - no unsupported escrow or platform-holding claims
        expect(find.textContaining('Escrow Protection'), findsNothing);
        expect(find.textContaining('held on the Eventalogy'), findsNothing);

        // Invariant: Checkout button is enabled with exact formatted amount
        expect(
          find.byKey(const Key('initiate_checkout_button')),
          findsOneWidget,
        );
        expect(
          find.textContaining('Pay Now via Razorpay (₹37,500.00)'),
          findsOneWidget,
        );
      },
    );

    testWidgets(
      '2. Displays PAID state when booking is already confirmed and paid',
      (tester) async {
        final paidBooking = sampleBooking.copyWith(paymentStatus: 'paid');

        final mockQuotationClient = MockClient((request) async {
          return http.Response(
            jsonEncode({'quotation': sampleQuotationJson()}),
            200,
          );
        });

        final mockPaymentClient = MockClient((request) async {
          return http.Response(
            jsonEncode({
              'transactionId': 'pay_sim_success_999',
              'paymentId': 'pay_sim_success_999',
              'status': 'paid',
              'amount': 125000,
              'paymentMethod': 'razorpay',
            }),
            200,
          );
        });

        final quotationApi = QuotationApiService(
          client: mockQuotationClient,
          tokenProvider: () async => 'test_token',
        );
        final paymentApi = PaymentApiService(
          client: mockPaymentClient,
          tokenProvider: () async => 'test_token',
        );

        await tester.pumpWidget(
          buildTestWidget(
            booking: paidBooking,
            paymentApi: paymentApi,
            quotationApi: quotationApi,
          ),
        );

        await tester.pumpAndSettle();

        expect(find.text('PAID'), findsOneWidget);
        expect(find.textContaining('PAYMENT CONFIRMED'), findsOneWidget);
        expect(find.text('Payment verified and recorded'), findsOneWidget);
        expect(
          find.textContaining('Transaction ID: pay_sim_success_999'),
          findsOneWidget,
        );
        expect(find.byKey(const Key('initiate_checkout_button')), findsNothing);
      },
    );

    testWidgets(
      '2b. Defaults to 30-50-20 with due-now and remaining rupee breakdown for all 4 models',
      (tester) async {
        final mockQuotationClient = MockClient((request) async {
          return http.Response(
            jsonEncode({'quotation': sampleQuotationJson()}),
            200,
          );
        });
        final mockPaymentClient = MockClient((request) async {
          final path = request.url.path;
          if (path.endsWith('/api/payments/models')) {
            return http.Response(
              jsonEncode({
                'success': true,
                'defaultPaymentModel': '30_50_20',
                'isTestMode': true,
              }),
              200,
            );
          }
          if (path.endsWith('/api/public/packages')) {
            return http.Response(
              jsonEncode({'success': true, 'packages': []}),
              200,
            );
          }
          return http.Response(jsonEncode({}), 200);
        });
        final quotationApi = QuotationApiService(
          client: mockQuotationClient,
          tokenProvider: () async => 'test_token',
        );
        final paymentApi = PaymentApiService(
          client: mockPaymentClient,
          tokenProvider: () async => 'test_token',
        );

        await tester.pumpWidget(
          buildTestWidget(
            booking: sampleBooking,
            paymentApi: paymentApi,
            quotationApi: quotationApi,
          ),
        );
        await tester.pumpAndSettle();

        ChoiceChip chipFor(String id) =>
            tester.widget<ChoiceChip>(find.byKey(Key('payment_model_$id')));

        expect(chipFor('30_50_20').selected, isTrue);
        expect(chipFor('80_20').selected, isFalse);
        expect(chipFor('50_50').selected, isFalse);
        expect(chipFor('full_100').selected, isFalse);

        expect(
          find.textContaining('TEST MODE'),
          findsOneWidget,
        );
        expect(
          tester.widget<Text>(find.byKey(const Key('due_now_amount'))).data,
          '₹37,500.00',
        );
        expect(
          tester
              .widget<Text>(find.byKey(const Key('payment_tranche_booking_30_amount')))
              .data,
          '₹37,500.00',
        );
        expect(
          tester
              .widget<Text>(find.byKey(const Key('payment_tranche_production_50_amount')))
              .data,
          '₹62,500.00',
        );
        expect(
          tester
              .widget<Text>(find.byKey(const Key('payment_tranche_final_20_amount')))
              .data,
          '₹25,000.00',
        );

        // 80-20: 80% due now, 20% remaining
        final chip8020 = find.byKey(const Key('payment_model_80_20'));
        await tester.ensureVisible(chip8020);
        await tester.tap(chip8020);
        await tester.pumpAndSettle();
        expect(chipFor('80_20').selected, isTrue);
        expect(
          tester.widget<Text>(find.byKey(const Key('due_now_amount'))).data,
          '₹1,00,000.00',
        );
        expect(
          tester
              .widget<Text>(find.byKey(const Key('payment_tranche_final_20_amount')))
              .data,
          '₹25,000.00',
        );

        // 50-50: 50% due now, 50% remaining
        final chip5050 = find.byKey(const Key('payment_model_50_50'));
        await tester.ensureVisible(chip5050);
        await tester.tap(chip5050);
        await tester.pumpAndSettle();
        expect(chipFor('50_50').selected, isTrue);
        expect(
          tester.widget<Text>(find.byKey(const Key('due_now_amount'))).data,
          '₹62,500.00',
        );
        expect(
          tester
              .widget<Text>(find.byKey(const Key('payment_tranche_booking_50_amount')))
              .data,
          '₹62,500.00',
        );
        expect(
          tester
              .widget<Text>(find.byKey(const Key('payment_tranche_final_50_amount')))
              .data,
          '₹62,500.00',
        );

        // 100% at once: full amount due now
        final chipFull = find.byKey(const Key('payment_model_full_100'));
        await tester.ensureVisible(chipFull);
        await tester.tap(chipFull);
        await tester.pumpAndSettle();
        expect(chipFor('full_100').selected, isTrue);
        expect(
          tester.widget<Text>(find.byKey(const Key('due_now_amount'))).data,
          '₹1,25,000.00',
        );
        expect(
          tester.widget<Text>(find.byKey(const Key('payment_tranche_full_amount'))).data,
          '₹1,25,000.00',
        );
        expect(
          find.byKey(const Key('payment_tranche_production_50_amount')),
          findsNothing,
        );
      },
    );

    testWidgets(
      '2c. Shows package summary and sends packageId, model and tranche to server',
      (tester) async {
        final packageBooking = sampleBooking.copyWith(
          packageId: 'pkg_wedding_photo',
        );
        Map<String, dynamic>? capturedOrderBody;

        final mockQuotationClient = MockClient((request) async {
          return http.Response(
            jsonEncode({'quotation': sampleQuotationJson()}),
            200,
          );
        });
        final mockPaymentClient = MockClient((request) async {
          final path = request.url.path;
          if (path.endsWith('/api/payments/models')) {
            return http.Response(
              jsonEncode({
                'success': true,
                'defaultPaymentModel': '30_50_20',
                'isTestMode': true,
              }),
              200,
            );
          }
          if (path.endsWith('/api/public/packages/pkg_wedding_photo')) {
            return http.Response(
              jsonEncode({
                'success': true,
                'package': {
                  'packageId': 'pkg_wedding_photo',
                  'name': 'Wedding Photo Essential',
                  'description': 'Full-day photography and album',
                  'price': 150000,
                  'discount': 10000,
                  'effectivePrice': 140000,
                  'serviceIds': ['srv_photo_pkg'],
                  'servicesCount': 1,
                  'inclusions': ['Full-day coverage', 'Premium album'],
                  'active': true,
                },
              }),
              200,
            );
          }
          if (path.endsWith('/create-order')) {
            capturedOrderBody = jsonDecode(request.body) as Map<String, dynamic>;
            return http.Response(
              jsonEncode({
                'orderId': 'order_pkg_mock',
                'paymentId': 'pay_pkg_doc',
                'amount': 7000000,
                'currency': 'INR',
                'isTestMode': true,
              }),
              200,
            );
          }
          return http.Response(jsonEncode({}), 200);
        });
        final quotationApi = QuotationApiService(
          client: mockQuotationClient,
          tokenProvider: () async => 'test_token',
        );
        final paymentApi = PaymentApiService(
          client: mockPaymentClient,
          tokenProvider: () async => 'test_token',
        );

        await tester.pumpWidget(
          buildTestWidget(
            booking: packageBooking,
            paymentApi: paymentApi,
            quotationApi: quotationApi,
          ),
        );
        await tester.pumpAndSettle();

        expect(find.byKey(const Key('package_summary_card')), findsOneWidget);
        expect(find.text('Wedding Photo Essential'), findsOneWidget);
        expect(
          find.descendant(
            of: find.byKey(const Key('package_summary_card')),
            matching: find.text('₹1,40,000.00'),
          ),
          findsOneWidget,
        );
        // Default 30-50-20 due now is 30% of package effective price 1,40,000
        expect(
          tester.widget<Text>(find.byKey(const Key('due_now_amount'))).data,
          '₹42,000.00',
        );
        expect(find.byKey(const Key('test_mode_notice')), findsOneWidget);

        final chip5050 = find.byKey(const Key('payment_model_50_50'));
        await tester.ensureVisible(chip5050);
        await tester.tap(chip5050);
        await tester.pumpAndSettle();
        expect(
          tester.widget<Text>(find.byKey(const Key('due_now_amount'))).data,
          '₹70,000.00',
        );

        await tester.tap(find.byKey(const Key('initiate_checkout_button')));
        await tester.pumpAndSettle();

        expect(capturedOrderBody, isNotNull);
        expect(capturedOrderBody!['bookingId'], 'bk_photo_123');
        expect(capturedOrderBody!['paymentModel'], '50_50');
        expect(capturedOrderBody!['milestoneTranche'], 'booking_50');
        expect(capturedOrderBody!['packageId'], 'pkg_wedding_photo');

        // Close modal cleanly
        final cancelBtn = find.byKey(const Key('cancel_checkout_btn'));
        if (cancelBtn.evaluate().isNotEmpty) {
          await tester.tap(cancelBtn);
          await tester.pumpAndSettle();
        }
      },
    );

    testWidgets(
      '2d. Shows partially paid booking with the next due tranche',
      (tester) async {
        final partialBooking = sampleBooking.copyWith(
          paymentStatus: 'partial',
          paymentModel: '30_50_20',
          paidMilestones: const ['booking_30'],
        );
        final mockQuotationClient = MockClient((request) async {
          return http.Response(
            jsonEncode({'quotation': sampleQuotationJson()}),
            200,
          );
        });
        final mockPaymentClient = MockClient((request) async {
          return http.Response(jsonEncode({}), 200);
        });
        final quotationApi = QuotationApiService(
          client: mockQuotationClient,
          tokenProvider: () async => 'test_token',
        );
        final paymentApi = PaymentApiService(
          client: mockPaymentClient,
          tokenProvider: () async => 'test_token',
        );

        await tester.pumpWidget(
          buildTestWidget(
            booking: partialBooking,
            paymentApi: paymentApi,
            quotationApi: quotationApi,
          ),
        );
        await tester.pumpAndSettle();

        expect(find.text('PARTIALLY PAID'), findsOneWidget);
        expect(
          tester.widget<Text>(find.byKey(const Key('due_now_amount'))).data,
          '₹62,500.00',
        );
        expect(
          find.textContaining('production_50'),
          findsNothing,
        );
        expect(find.textContaining('50% Production (Due now)'), findsOneWidget);
        expect(
          find.textContaining('Pay Now via Razorpay (₹62,500.00)'),
          findsOneWidget,
        );
      },
    );

    testWidgets(
      '2e. Allows selecting a package when booking has none',
      (tester) async {
        final mockQuotationClient = MockClient((request) async {
          return http.Response(
            jsonEncode({'quotation': sampleQuotationJson()}),
            200,
          );
        });
        final mockPaymentClient = MockClient((request) async {
          final path = request.url.path;
          if (path.endsWith('/api/public/packages')) {
            return http.Response(
              jsonEncode({
                'success': true,
                'packages': [
                  {
                    'packageId': 'pkg_celebration',
                    'name': 'Celebration Package',
                    'description': 'Decor and lighting',
                    'price': 80000,
                    'discount': 0,
                    'effectivePrice': 80000,
                    'serviceIds': ['srv_decor'],
                    'servicesCount': 1,
                    'inclusions': ['Decor'],
                    'active': true,
                  },
                ],
              }),
              200,
            );
          }
          return http.Response(jsonEncode({}), 200);
        });
        final quotationApi = QuotationApiService(
          client: mockQuotationClient,
          tokenProvider: () async => 'test_token',
        );
        final paymentApi = PaymentApiService(
          client: mockPaymentClient,
          tokenProvider: () async => 'test_token',
        );

        await tester.pumpWidget(
          buildTestWidget(
            booking: sampleBooking,
            paymentApi: paymentApi,
            quotationApi: quotationApi,
          ),
        );
        await tester.pumpAndSettle();

        expect(find.byKey(const Key('package_selection_card')), findsOneWidget);
        final pkgChip = find.byKey(const Key('checkout_package_pkg_celebration'));
        await tester.ensureVisible(pkgChip);
        await tester.tap(pkgChip);
        await tester.pumpAndSettle();

        // 30% of 80,000 = 24,000 due now
        expect(
          tester.widget<Text>(find.byKey(const Key('due_now_amount'))).data,
          '₹24,000.00',
        );
      },
    );
  });

  group('BookingCheckoutScreen - Official Plans', () {
    testWidgets(
      '2f. Renders official plan tier, budget range, benefits and server price',
      (tester) async {
        final officialBooking = sampleBooking.copyWith(
          packageId: 'plan-celebration',
        );
        final mockQuotationClient = MockClient((request) async {
          return http.Response(
            jsonEncode({'quotation': sampleQuotationJson()}),
            200,
          );
        });
        final mockPaymentClient = MockClient((request) async {
          final path = request.url.path;
          if (path.endsWith('/api/payments/models')) {
            return http.Response(
              jsonEncode({
                'success': true,
                'defaultPaymentModel': '30_50_20',
                'isTestMode': true,
              }),
              200,
            );
          }
          if (path.endsWith('/api/public/packages/plan-celebration')) {
            return http.Response(
              jsonEncode({
                'success': true,
                'package': {
                  'packageId': 'plan-celebration',
                  'name': 'Celebration',
                  'description':
                      'Complete stage, decor, sound, and hospitality coordination built for Indian celebrations.',
                  'price': 149000,
                  'priceLabel': 'From ₹1,49,000',
                  'discount': 0,
                  'effectivePrice': 149000,
                  'tier': 'celebration',
                  'tierLabel': 'Weddings, Sangeet & Fests • 150–350 Guests',
                  'budgetTier': 'tier_2',
                  'budgetRangeLabel': '₹2L–₹5L',
                  'inclusions': [
                    'Curated venue matching with power & curfew checks',
                    'Stage, mandap or thematic decor architecture',
                  ],
                  'benefits': [
                    'Curated venue matching with power & curfew checks',
                    'Stage, mandap or thematic decor architecture',
                  ],
                  'serviceIds': ['srv_wedding_planning'],
                  'servicesCount': 1,
                  'official': true,
                  'active': true,
                },
              }),
              200,
              headers: {'content-type': 'application/json; charset=utf-8'},
            );
          }
          return http.Response(jsonEncode({}), 200);
        });
        final quotationApi = QuotationApiService(
          client: mockQuotationClient,
          tokenProvider: () async => 'test_token',
        );
        final paymentApi = PaymentApiService(
          client: mockPaymentClient,
          tokenProvider: () async => 'test_token',
        );

        await tester.pumpWidget(
          buildTestWidget(
            booking: officialBooking,
            paymentApi: paymentApi,
            quotationApi: quotationApi,
          ),
        );
        await tester.pumpAndSettle();

        expect(find.byKey(const Key('package_summary_card')), findsOneWidget);
        expect(find.text('OFFICIAL PLAN'), findsOneWidget);
        expect(find.text('Celebration'), findsOneWidget);
        expect(
          tester.widget<Text>(find.byKey(const Key('package_tier_line'))).data,
          'Weddings, Sangeet & Fests • 150–350 Guests • ₹2L–₹5L',
        );
        expect(find.textContaining('Curated venue matching'), findsOneWidget);
        // Default 30-50-20 due now = 30% of 1,49,000 = 44,700
        expect(
          tester.widget<Text>(find.byKey(const Key('due_now_amount'))).data,
          '₹44,700.00',
        );
      },
    );
  });

  group('BookingCheckoutScreen - Interactive Payment Flow', () {
    testWidgets(
      '3. Simulates successful sandbox payment and transitions to paid state',
      (tester) async {
        final mockQuotationClient = MockClient((request) async {
          return http.Response(
            jsonEncode({'quotation': sampleQuotationJson()}),
            200,
          );
        });

        var verifyCalled = false;

        final mockPaymentClient = MockClient((request) async {
          final path = request.url.path;

          if (path.endsWith('/create-order')) {
            return http.Response(
              jsonEncode({
                'orderId': 'order_rzp_mock_123',
                'paymentId': 'pay_doc_456',
                'amount': 12500000,
                'currency': 'INR',
                'isTestMode': true,
              }),
              200,
            );
          } else if (path.endsWith('/sandbox-simulate-payment')) {
            return http.Response(
              jsonEncode({
                'razorpay_order_id': 'order_rzp_mock_123',
                'razorpay_payment_id': 'pay_sim_999888',
                'razorpay_signature': 'valid_mock_signature_hash',
              }),
              200,
            );
          } else if (path.endsWith('/verify')) {
            verifyCalled = true;
            final body = jsonDecode(request.body);
            expect(body['razorpay_order_id'], 'order_rzp_mock_123');
            expect(body['razorpay_payment_id'], 'pay_sim_999888');
            expect(body['razorpay_signature'], 'valid_mock_signature_hash');
            return http.Response(
              jsonEncode({
                'success': true,
                'message': 'Payment verified successfully.',
              }),
              200,
            );
          } else if (path.contains('/booking/')) {
            return http.Response(
              jsonEncode({
                'transactionId': 'pay_sim_999888',
                'status': 'paid',
                'amount': 125000,
                'paymentMethod': 'razorpay',
              }),
              200,
            );
          }

          return http.Response(
            jsonEncode({'error': 'Unhandled path: $path'}),
            404,
          );
        });

        final quotationApi = QuotationApiService(
          client: mockQuotationClient,
          tokenProvider: () async => 'test_token',
        );
        final paymentApi = PaymentApiService(
          client: mockPaymentClient,
          tokenProvider: () async => 'test_token',
        );

        await tester.pumpWidget(
          buildTestWidget(
            booking: sampleBooking,
            paymentApi: paymentApi,
            quotationApi: quotationApi,
          ),
        );

        await tester.pumpAndSettle();

        // Select 100% at once for a single-shot paid checkout
        final fullModelChip = find.byKey(const Key('payment_model_full_100'));
        await tester.ensureVisible(fullModelChip);
        await tester.tap(fullModelChip);
        await tester.pumpAndSettle();

        // Tap Initiate Checkout
        final payBtn = find.byKey(const Key('initiate_checkout_button'));
        expect(payBtn, findsOneWidget);
        await tester.tap(payBtn);
        await tester.pumpAndSettle();

        // Sandbox Test Double Modal is open
        expect(find.text('Razorpay Secure Checkout'), findsOneWidget);
        expect(
          find.text('Order Reference: order_rzp_mock_123'),
          findsOneWidget,
        );

        // Tap "Complete Payment (₹1,25,000.00)"
        final successBtn = find.byKey(
          const Key('simulate_checkout_success_btn'),
        );
        expect(successBtn, findsOneWidget);
        await tester.tap(successBtn);
        await tester.pumpAndSettle();

        // Assert verify endpoint was invoked
        expect(verifyCalled, isTrue);

        // Assert UI transitioned to paid banner and synchronized state
        expect(find.text('PAID'), findsOneWidget);
        expect(
          find.text('Payment verified. This booking is now marked paid.'),
          findsOneWidget,
        );
      },
    );

    testWidgets(
      '4. Simulates declined sandbox payment and maintains unpaid state with error message',
      (tester) async {
        final mockQuotationClient = MockClient((request) async {
          return http.Response(
            jsonEncode({'quotation': sampleQuotationJson()}),
            200,
          );
        });

        var failureSimulated = false;

        final mockPaymentClient = MockClient((request) async {
          final path = request.url.path;

          if (path.endsWith('/create-order')) {
            return http.Response(
              jsonEncode({
                'orderId': 'order_rzp_mock_fail',
                'paymentId': 'pay_doc_fail',
                'amount': 12500000,
                'currency': 'INR',
                'isTestMode': true,
              }),
              200,
            );
          } else if (path.endsWith('/sandbox-simulate-failure')) {
            failureSimulated = true;
            return http.Response(
              jsonEncode({
                'success': true,
                'status': 'failed',
                'message': 'Recorded payment failure.',
              }),
              200,
            );
          } else if (path.contains('/booking/')) {
            return http.Response(jsonEncode({'payments': []}), 200);
          }

          return http.Response(
            jsonEncode({'error': 'Unhandled path: $path'}),
            404,
          );
        });

        final quotationApi = QuotationApiService(
          client: mockQuotationClient,
          tokenProvider: () async => 'test_token',
        );
        final paymentApi = PaymentApiService(
          client: mockPaymentClient,
          tokenProvider: () async => 'test_token',
        );

        await tester.pumpWidget(
          buildTestWidget(
            booking: sampleBooking,
            paymentApi: paymentApi,
            quotationApi: quotationApi,
          ),
        );

        await tester.pumpAndSettle();

        // Tap Initiate Checkout
        await tester.tap(find.byKey(const Key('initiate_checkout_button')));
        await tester.pumpAndSettle();

        // Tap "Simulate Decline"
        final declineBtn = find.byKey(
          const Key('simulate_checkout_decline_btn'),
        );
        expect(declineBtn, findsOneWidget);
        await tester.tap(declineBtn);
        await tester.pumpAndSettle();

        expect(failureSimulated, isTrue);

        // Invariant: Error banner is shown and booking remains unpaid
        expect(find.textContaining('Payment declined'), findsOneWidget);
        expect(find.text('PAYMENT DUE'), findsOneWidget);
        expect(
          find.byKey(const Key('initiate_checkout_button')),
          findsOneWidget,
        );
      },
    );

    testWidgets(
      '5. Cancelling checkout leaves booking unpaid without false success',
      (tester) async {
        final mockQuotationClient = MockClient((request) async {
          return http.Response(
            jsonEncode({'quotation': sampleQuotationJson()}),
            200,
          );
        });

        final mockPaymentClient = MockClient((request) async {
          final path = request.url.path;
          if (path.endsWith('/create-order')) {
            return http.Response(
              jsonEncode({
                'orderId': 'order_rzp_mock_cancel',
                'paymentId': 'pay_doc_cancel',
                'amount': 12500000,
                'currency': 'INR',
                'isTestMode': true,
              }),
              200,
            );
          } else if (path.contains('/booking/')) {
            return http.Response(jsonEncode({'payments': []}), 200);
          }
          return http.Response(
            jsonEncode({'error': 'Unhandled path: $path'}),
            404,
          );
        });

        final quotationApi = QuotationApiService(
          client: mockQuotationClient,
          tokenProvider: () async => 'test_token',
        );
        final paymentApi = PaymentApiService(
          client: mockPaymentClient,
          tokenProvider: () async => 'test_token',
        );

        await tester.pumpWidget(
          buildTestWidget(
            booking: sampleBooking,
            paymentApi: paymentApi,
            quotationApi: quotationApi,
          ),
        );

        await tester.pumpAndSettle();

        // Open modal
        await tester.tap(find.byKey(const Key('initiate_checkout_button')));
        await tester.pumpAndSettle();

        // Tap Cancel button in dialog
        final cancelBtn = find.byKey(const Key('cancel_checkout_btn'));
        expect(cancelBtn, findsOneWidget);
        await tester.tap(cancelBtn);
        await tester.pumpAndSettle();

        // Modal closed, cancellation banner shown
        expect(
          find.byKey(const Key('simulate_checkout_success_btn')),
          findsNothing,
        );
        expect(
          find.textContaining('Checkout was cancelled by user'),
          findsOneWidget,
        );
        expect(find.text('PAYMENT DUE'), findsOneWidget);
        expect(
          find.byKey(const Key('initiate_checkout_button')),
          findsOneWidget,
        );
      },
    );
  });

  group('CustomerBookingsScreen - Filtering & Management', () {
    testWidgets('6. Renders My Bookings tabs and displays customer bookings', (
      tester,
    ) async {
      final unpaid = sampleBooking;
      final paid = sampleBooking.copyWith(
        bookingId: 'bk_decor_456',
        vendorId: 'vnd_floralmagic',
        amount: 80000.0,
        amountInPaise: 8000000,
        paymentStatus: 'paid',
      );

      final stream = Stream.value([unpaid, paid]);

      await tester.pumpWidget(
        MaterialApp(
          home: CustomerBookingsScreen(
            bookingStream: stream,
            testCustomerId: 'cust_alice_101',
          ),
        ),
      );

      await tester.pumpAndSettle();

      expect(find.text('MY BOOKINGS'), findsOneWidget);
      expect(find.text('All'), findsOneWidget);
      expect(find.text('Payment Due'), findsOneWidget);
      expect(find.text('Paid'), findsOneWidget);

      // Both bookings visible on All tab
      expect(find.text('Booking #BK_PHOTO'), findsOneWidget);
      expect(find.text('Booking #BK_DECOR'), findsOneWidget);
      expect(find.textContaining('Checkout & Pay'), findsOneWidget);
      expect(find.text('View Invoice & Receipt'), findsOneWidget);

      // Switch to Payment Due tab
      await tester.tap(find.text('Payment Due'));
      await tester.pumpAndSettle();

      expect(find.text('Booking #BK_PHOTO'), findsOneWidget);
      expect(find.text('Booking #BK_DECOR'), findsNothing);

      // Switch to Paid tab
      await tester.tap(find.text('Paid'));
      await tester.pumpAndSettle();

      expect(find.text('Booking #BK_PHOTO'), findsNothing);
      expect(find.text('Booking #BK_DECOR'), findsOneWidget);
    });

    testWidgets(
      '7. Displays empty state when no bookings exist for the selected tab',
      (tester) async {
        final stream = Stream.value(<BookingModel>[]);

        await tester.pumpWidget(
          MaterialApp(
            home: CustomerBookingsScreen(
              bookingStream: stream,
              testCustomerId: 'cust_alice_101',
            ),
          ),
        );

        await tester.pumpAndSettle();

        expect(find.text('No Bookings Yet'), findsOneWidget);
      },
    );
  });
}
