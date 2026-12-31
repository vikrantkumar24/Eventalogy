import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:eventology_app/features/vendor/settlements/vendor_settlements_ledger_view.dart';
import 'package:eventology_app/models/settlements_model.dart';
import 'package:eventology_app/services/settlement_api_service.dart';

class MockSettlementApiService extends SettlementApiService {
  final Future<VendorSettlementHistoryResponseModel> Function({String? status, int? limit})? onFetchHistory;

  MockSettlementApiService({this.onFetchHistory});

  @override
  Future<VendorSettlementHistoryResponseModel> fetchVendorSettlementHistory({
    String? status,
    int? limit,
  }) async {
    if (onFetchHistory != null) {
      return await onFetchHistory!(status: status, limit: limit);
    }
    throw UnimplementedError();
  }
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

  final sampleSummary = VendorSettlementSummaryModel(
    totalGrossPaise: 350000,
    pendingApprovalGrossPaise: 100000,
    approvedReservedNetPaise: 180000,
    reconciledPaidNetPaise: 45000,
    rejectedGrossPaise: 30000,
    totalPlatformFeePaise: 25000,
    totalWithholdingTaxPaise: 0,
    totalDeductionsPaise: 25000,
    netDisbursablePaise: 180000,
    disbursementConfigured: false,
    systemLimitationNotice:
        'Automated payouts are currently unconfigured. Reconciled entries reflect verified internal accounting records and are not proof of external bank transfers.',
  );

  final sampleSettlements = [
    VendorSettlementItemModel(
      settlementId: 'stl_pending_01',
      proposalReference: 'PROP_PEND_01',
      eventId: 'evt_wedding_01',
      eventTitle: 'Royal Mumbai Wedding',
      bookingId: 'bk_catering_01',
      vendorId: 'vnd_royal_catering',
      allocationId: 'alloc_catering_01',
      serviceId: 'srv_banquet_dinner',
      currency: 'INR',
      grossAmountPaise: 100000,
      deductionsPaise: 10000,
      netAmountPaise: 90000,
      status: 'pending_approval',
      calculationBreakdown: const VendorSettlementCalculationBreakdownModel(
        grossAmountPaise: 100000,
        platformFeeBps: 1000,
        platformFeePaise: 10000,
        withholdingTaxBps: 0,
        withholdingTaxPaise: 0,
        netAmountPaise: 90000,
        currency: 'INR',
        isAvailable: true,
      ),
      proposedAt: DateTime(2026, 10, 20, 10, 30),
      disbursementStatus: 'payout_not_configured',
    ),
    VendorSettlementItemModel(
      settlementId: 'stl_approved_02',
      proposalReference: 'PROP_APPR_02',
      eventId: 'evt_wedding_01',
      eventTitle: 'Royal Mumbai Wedding',
      bookingId: 'bk_catering_01',
      vendorId: 'vnd_royal_catering',
      allocationId: 'alloc_catering_01',
      serviceId: 'srv_banquet_dinner',
      currency: 'INR',
      grossAmountPaise: 200000,
      deductionsPaise: 20000,
      netAmountPaise: 180000,
      status: 'approved',
      calculationBreakdown: const VendorSettlementCalculationBreakdownModel(
        grossAmountPaise: 200000,
        platformFeeBps: 1000,
        platformFeePaise: 20000,
        withholdingTaxBps: 0,
        withholdingTaxPaise: 0,
        netAmountPaise: 180000,
        currency: 'INR',
        isAvailable: true,
      ),
      proposedAt: DateTime(2026, 10, 21, 11, 0),
      approvedAt: DateTime(2026, 10, 21, 14, 30),
      disbursementStatus: 'payout_not_configured',
    ),
    VendorSettlementItemModel(
      settlementId: 'stl_paid_03',
      proposalReference: 'PROP_PAID_03',
      eventId: 'evt_wedding_01',
      eventTitle: 'Royal Mumbai Wedding',
      bookingId: 'bk_catering_01',
      vendorId: 'vnd_royal_catering',
      allocationId: 'alloc_catering_01',
      serviceId: 'srv_banquet_dinner',
      currency: 'INR',
      grossAmountPaise: 50000,
      deductionsPaise: 5000,
      netAmountPaise: 45000,
      status: 'paid',
      calculationBreakdown: const VendorSettlementCalculationBreakdownModel(
        grossAmountPaise: 50000,
        platformFeeBps: 1000,
        platformFeePaise: 5000,
        withholdingTaxBps: 0,
        withholdingTaxPaise: 0,
        netAmountPaise: 45000,
        currency: 'INR',
        isAvailable: true,
      ),
      proposedAt: DateTime(2026, 10, 22, 9, 0),
      approvedAt: DateTime(2026, 10, 22, 12, 0),
      reconciledAt: DateTime(2026, 10, 22, 16, 0),
      reconciliationType: 'manual_ledger',
      payoutReference: 'UTR_MANUAL_REC_9988',
      reconciliationEvidence: 'Bank branch physical voucher deposit receipt',
      disbursementStatus: 'executed',
    ),
    VendorSettlementItemModel(
      settlementId: 'stl_rejected_04',
      proposalReference: 'PROP_REJ_04',
      eventId: 'evt_wedding_01',
      eventTitle: 'Royal Mumbai Wedding',
      bookingId: 'bk_catering_01',
      vendorId: 'vnd_royal_catering',
      allocationId: 'alloc_catering_01',
      serviceId: 'srv_banquet_dinner',
      currency: 'INR',
      grossAmountPaise: 30000,
      deductionsPaise: 0,
      netAmountPaise: 30000,
      status: 'rejected',
      rejectionReason: 'Tax invoice line item discrepancy required correction',
      proposedAt: DateTime(2026, 10, 23, 15, 0),
      rejectedAt: DateTime(2026, 10, 23, 17, 30),
      disbursementStatus: 'payout_not_configured',
    ),
  ];

  Widget buildTestWidget({required SettlementApiService apiService}) {
    return MaterialApp(
      home: VendorSettlementsLedgerView(apiService: apiService),
    );
  }

  group('VendorSettlementsLedgerView - UI & Functional Invariant Tests', () {
    testWidgets('1. Displays loading indicator while fetching vendor settlement history', (tester) async {
      configureViewport(tester);

      final completer = Completer<VendorSettlementHistoryResponseModel>();
      final mockApi = MockSettlementApiService(
        onFetchHistory: ({status, limit}) => completer.future,
      );

      await tester.pumpWidget(buildTestWidget(apiService: mockApi));
      await tester.pump();

      expect(find.text('Loading settlement ledger...'), findsOneWidget);
      expect(find.byType(CircularProgressIndicator), findsOneWidget);

      completer.complete(
        VendorSettlementHistoryResponseModel(
          vendorId: 'vnd_royal_catering',
          settlements: [],
          summary: sampleSummary,
        ),
      );
      await tester.pumpAndSettle();
    });

    testWidgets('2. Renders error state and allows retry on network failure', (tester) async {
      configureViewport(tester);

      bool retried = false;
      final mockApi = MockSettlementApiService(
        onFetchHistory: ({status, limit}) async {
          if (!retried) {
            throw Exception('Connection to settlement service timed out.');
          }
          return VendorSettlementHistoryResponseModel(
            vendorId: 'vnd_royal_catering',
            settlements: sampleSettlements,
            summary: sampleSummary,
          );
        },
      );

      await tester.pumpWidget(buildTestWidget(apiService: mockApi));
      await tester.pumpAndSettle();

      expect(find.text('Failed to load settlement statement'), findsOneWidget);
      expect(find.text('Connection to settlement service timed out.'), findsOneWidget);
      expect(find.byKey(const Key('vendor_settlements_retry_button')), findsOneWidget);

      retried = true;
      await tester.tap(find.byKey(const Key('vendor_settlements_retry_button')));
      await tester.pumpAndSettle();

      expect(find.text('Settlement Statement Ledger'), findsOneWidget);
      expect(find.text('Failed to load settlement statement'), findsNothing);
    });

    testWidgets('3. Renders empty state when vendor has no settlement proposals', (tester) async {
      configureViewport(tester);

      final emptySummary = VendorSettlementSummaryModel(
        totalGrossPaise: 0,
        pendingApprovalGrossPaise: 0,
        approvedReservedNetPaise: 0,
        reconciledPaidNetPaise: 0,
        rejectedGrossPaise: 0,
        totalPlatformFeePaise: 0,
        totalWithholdingTaxPaise: 0,
        totalDeductionsPaise: 0,
        netDisbursablePaise: 0,
        disbursementConfigured: false,
        systemLimitationNotice: sampleSummary.systemLimitationNotice,
      );

      final mockApi = MockSettlementApiService(
        onFetchHistory: ({status, limit}) async {
          return VendorSettlementHistoryResponseModel(
            vendorId: 'vnd_empty',
            settlements: [],
            summary: emptySummary,
          );
        },
      );

      await tester.pumpWidget(buildTestWidget(apiService: mockApi));
      await tester.pumpAndSettle();

      expect(find.text('No Settlement Statements Found'), findsOneWidget);
      expect(find.textContaining('Settlement proposals created for completed services will appear in this ledger.'), findsOneWidget);
    });

    testWidgets('4. Renders statement balances by status, clearly distinguishing pending, approved, paid, and rejected amounts', (tester) async {
      configureViewport(tester);

      final mockApi = MockSettlementApiService(
        onFetchHistory: ({status, limit}) async {
          return VendorSettlementHistoryResponseModel(
            vendorId: 'vnd_royal_catering',
            settlements: sampleSettlements,
            summary: sampleSummary,
          );
        },
      );

      await tester.pumpWidget(buildTestWidget(apiService: mockApi));
      await tester.pumpAndSettle();

      // Heading
      expect(find.text('STATEMENT BALANCES BY STATUS'), findsOneWidget);

      // Pending Review Card
      expect(find.text('Pending Review'), findsOneWidget);
      expect(find.text(sampleSummary.formattedPendingApproval), findsWidgets); // ₹1,000.00
      expect(find.text('Under admin review'), findsOneWidget);

      // Approved Reserved Card
      expect(find.text('Approved Reserved'), findsOneWidget);
      expect(find.text(sampleSummary.formattedApprovedReserved), findsWidgets); // ₹1,800.00
      expect(find.text('Internal ledger reserved'), findsOneWidget);

      // Reconciled Paid Card
      expect(find.text('Reconciled Paid'), findsOneWidget);
      expect(find.text(sampleSummary.formattedReconciledPaid), findsWidgets); // ₹450.00
      expect(find.text('Manual ledger recorded'), findsOneWidget);

      // Adjusted / Rejected Card
      expect(find.text('Adjusted / Rejected'), findsOneWidget);
      expect(find.text(sampleSummary.formattedRejected), findsWidgets); // ₹300.00
      expect(find.text('Requires resubmission'), findsOneWidget);
    });

    testWidgets('5. Renders disbursement gateway boundary disclaimer (automated payouts unconfigured / manual reconciliation not a bank transfer proof)', (tester) async {
      configureViewport(tester);

      final mockApi = MockSettlementApiService(
        onFetchHistory: ({status, limit}) async {
          return VendorSettlementHistoryResponseModel(
            vendorId: 'vnd_royal_catering',
            settlements: sampleSettlements,
            summary: sampleSummary,
          );
        },
      );

      await tester.pumpWidget(buildTestWidget(apiService: mockApi));
      await tester.pumpAndSettle();

      expect(find.text('Disbursement Gateway Boundary'), findsOneWidget);
      expect(find.textContaining('Automated payouts are currently unconfigured'), findsOneWidget);
      expect(find.textContaining('not proof of external bank transfers'), findsOneWidget);
    });

    testWidgets('6. Renders vendor payout transparency with 100% payout and planning fee billed to client separately', (tester) async {
      configureViewport(tester);

      final mockApi = MockSettlementApiService(
        onFetchHistory: ({status, limit}) async {
          return VendorSettlementHistoryResponseModel(
            vendorId: 'vnd_royal_catering',
            settlements: sampleSettlements,
            summary: sampleSummary,
          );
        },
      );

      await tester.pumpWidget(buildTestWidget(apiService: mockApi));
      await tester.pumpAndSettle();

      expect(find.text('Vendor Payout Transparency'), findsOneWidget);
      expect(find.text('Total Accepted Quote Value'), findsOneWidget);
      expect(find.text(sampleSummary.formattedTotalGross), findsWidgets); // ₹3,500.00
      expect(find.text('Vendor Payout (100%)'), findsWidgets);
      expect(find.text(sampleSummary.formattedVendorPayout), findsWidgets);
      expect(find.text('Eventalogy Planning Fee'), findsOneWidget);
      expect(find.text('Billed to client separately'), findsOneWidget);
      expect(find.text('Net Vendor Payout'), findsOneWidget);
      expect(find.text('Platform Service Fee'), findsNothing);
      expect(find.textContaining('Total Recorded Deductions'), findsNothing);
      expect(find.textContaining('Legacy margin/deduction fields'), findsOneWidget);
    });

    testWidgets('7. Filters settlements when filter chip is tapped', (tester) async {
      configureViewport(tester);

      String? requestedStatus;
      final mockApi = MockSettlementApiService(
        onFetchHistory: ({status, limit}) async {
          requestedStatus = status;
          final filtered = status == null
              ? sampleSettlements
              : sampleSettlements.where((s) => s.status == status).toList();
          return VendorSettlementHistoryResponseModel(
            vendorId: 'vnd_royal_catering',
            settlements: filtered,
            summary: sampleSummary,
          );
        },
      );

      await tester.pumpWidget(buildTestWidget(apiService: mockApi));
      await tester.pumpAndSettle();

      expect(find.text('PROP_PEND_01'), findsOneWidget);
      expect(find.text('PROP_APPR_02'), findsOneWidget);
      expect(find.text('PROP_PAID_03'), findsOneWidget);
      expect(find.text('PROP_REJ_04'), findsOneWidget);

      // Tap 'Approved' chip
      await tester.tap(find.text('Approved'));
      await tester.pumpAndSettle();

      expect(requestedStatus, 'approved');
      expect(find.text('PROP_APPR_02'), findsOneWidget);
      expect(find.text('PROP_PEND_01'), findsNothing);
    });

    testWidgets('8. Opens statement detail modal showing line-by-line financial breakdown and rejection reason for rejected settlement', (tester) async {
      configureViewport(tester);

      final mockApi = MockSettlementApiService(
        onFetchHistory: ({status, limit}) async {
          return VendorSettlementHistoryResponseModel(
            vendorId: 'vnd_royal_catering',
            settlements: sampleSettlements,
            summary: sampleSummary,
          );
        },
      );

      await tester.pumpWidget(buildTestWidget(apiService: mockApi));
      await tester.pumpAndSettle();

      // Scroll to rejected settlement card and tap
      await tester.ensureVisible(find.text('PROP_REJ_04'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('PROP_REJ_04'));
      await tester.pumpAndSettle();

      // Modal is displayed
      expect(find.text('Statement #PROP_REJ_04'), findsOneWidget);
      expect(find.text('Proposal Rejected / Adjustment Required'), findsOneWidget);
      expect(find.text('Tax invoice line item discrepancy required correction'), findsOneWidget);
      expect(find.text('FINANCIAL STATEMENT BREAKDOWN'), findsOneWidget);
      expect(find.text('PROVENANCE & LEDGER IDENTIFIERS'), findsOneWidget);
    });

    testWidgets('9. Opens statement detail modal showing manual ledger reconciliation evidence when paid', (tester) async {
      configureViewport(tester);

      final mockApi = MockSettlementApiService(
        onFetchHistory: ({status, limit}) async {
          return VendorSettlementHistoryResponseModel(
            vendorId: 'vnd_royal_catering',
            settlements: sampleSettlements,
            summary: sampleSummary,
          );
        },
      );

      await tester.pumpWidget(buildTestWidget(apiService: mockApi));
      await tester.pumpAndSettle();

      // Scroll to paid settlement card and tap
      await tester.ensureVisible(find.text('PROP_PAID_03'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('PROP_PAID_03'));
      await tester.pumpAndSettle();

      expect(find.text('Statement #PROP_PAID_03'), findsOneWidget);
      expect(find.text('Manual Ledger Reconciliation Recorded'), findsWidgets);
      expect(find.text('Accounting Reference: UTR_MANUAL_REC_9988'), findsOneWidget);
      expect(find.text('Evidence: Bank branch physical voucher deposit receipt'), findsOneWidget);
      expect(find.textContaining('This entry confirms internal ledger reconciliation. It does not represent an automated electronic bank transfer.'), findsOneWidget);
    });

    testWidgets('10. Handles legacy record with isAvailable: false safely without crashing', (tester) async {
      configureViewport(tester);

      final legacySettlement = VendorSettlementItemModel(
        settlementId: 'stl_legacy_99',
        proposalReference: 'PROP_LEGACY_99',
        eventId: 'evt_wedding_01',
        eventTitle: 'Royal Mumbai Wedding',
        bookingId: 'bk_catering_01',
        vendorId: 'vnd_royal_catering',
        allocationId: 'alloc_catering_01',
        currency: 'INR',
        grossAmountPaise: 80000,
        deductionsPaise: 0,
        netAmountPaise: 80000,
        status: 'pending_approval',
        calculationBreakdown: const VendorSettlementCalculationBreakdownModel(
          grossAmountPaise: 80000,
          platformFeeBps: 0,
          platformFeePaise: 0,
          withholdingTaxBps: 0,
          withholdingTaxPaise: 0,
          netAmountPaise: 80000,
          currency: 'INR',
          isAvailable: false,
        ),
      );

      final mockApi = MockSettlementApiService(
        onFetchHistory: ({status, limit}) async {
          return VendorSettlementHistoryResponseModel(
            vendorId: 'vnd_royal_catering',
            settlements: [legacySettlement],
            summary: sampleSummary,
          );
        },
      );

      await tester.pumpWidget(buildTestWidget(apiService: mockApi));
      await tester.pumpAndSettle();

      await tester.ensureVisible(find.text('PROP_LEGACY_99'));
      await tester.pumpAndSettle();
      expect(find.text('PROP_LEGACY_99'), findsOneWidget);

      await tester.tap(find.text('PROP_LEGACY_99'));
      await tester.pumpAndSettle();

      expect(find.text('Detailed calculation breakdown unavailable for this record.'), findsOneWidget);
      expect(find.text('Gross Amount'), findsOneWidget);
      expect(find.text('Vendor Payout (100%)'), findsWidgets);
      expect(find.text('Net Statement Amount'), findsNothing);
    });

    test('11. Parses legacy margin fields safely but keeps 100% vendor payout policy', () {
      final response = VendorSettlementHistoryResponseModel.fromMap({
        'vendorId': 'vnd_royal_catering',
        'marginPolicy': {
          'platformFeeBps': 2000,
          'vendorPoolBps': 8000,
          'splitLabel': '80/20',
          'description': '80% vendor pool / 20% Eventalogy margin by default',
        },
        'summary': {
          'currency': 'INR',
          'totalGrossPaise': 350000,
          'pendingApprovalGrossPaise': 100000,
          'approvedReservedNetPaise': 180000,
          'reconciledPaidNetPaise': 45000,
          'rejectedGrossPaise': 30000,
          'totalPlatformFeePaise': 20000,
          'totalVendorPoolPaise': 80000,
          'totalPlatformMarginPaise': 20000,
          'totalWithholdingTaxPaise': 0,
          'totalDeductionsPaise': 20000,
          'netDisbursablePaise': 80000,
          'disbursementConfigured': false,
          'systemLimitationNotice': 'Automated payouts are currently unconfigured.',
        },
        'settlements': [
          {
            'settlementId': 'stl_margin_01',
            'proposalReference': 'PROP_MARGIN_01',
            'eventId': 'evt_1',
            'vendorId': 'vnd_royal_catering',
            'allocationId': 'alloc_1',
            'grossAmountPaise': 100000,
            'deductionsPaise': 20000,
            'netAmountPaise': 80000,
            'status': 'approved',
            'calculationBreakdown': {
              'grossAmountPaise': 100000,
              'platformFeeBps': 2000,
              'platformFeePaise': 20000,
              'withholdingTaxBps': 0,
              'withholdingTaxPaise': 0,
              'netAmountPaise': 80000,
              'currency': 'INR',
              'isAvailable': true,
              'vendorPoolBps': 8000,
              'vendorPoolPaise': 80000,
              'platformMarginPaise': 20000,
              'splitLabel': '80/20',
              'marginGuardDefaultApplied': true,
            },
          },
        ],
      });

      // Legacy fields are parsed for safety but never used as a vendor cut.
      expect(response.marginPolicySplitLabel, '80/20');
      expect(response.marginPolicyPctLabels, '100% vendor payout / 0% Eventalogy margin');
      expect(response.marginPolicyVendorPoolBpsOrDefault, 10000);
      expect(response.marginPolicyPlatformFeeBpsOrDefault, 0);
      final summary = response.summary;
      expect(summary.hasMarginBreakdown, isTrue);
      expect(summary.totalVendorPoolPaise, 80000);
      expect(summary.totalPlatformMarginPaise, 20000);
      expect(summary.formattedVendorPayout, '₹3,500.00');
      expect(summary.formattedVendorPool, '₹3,500.00');
      expect(summary.formattedPlatformMargin, '₹200.00');
      final breakdown = response.settlements.single.calculationBreakdown!;
      expect(breakdown.vendorPoolBps, 8000);
      expect(breakdown.vendorPoolPaise, 80000);
      expect(breakdown.platformMarginPaise, 20000);
      // Effective payout ignores legacy 80/20 split.
      expect(breakdown.effectiveSplitLabel, '100/0');
      expect(breakdown.vendorPoolPctLabel, '100%');
      expect(breakdown.marginPctLabel, '0%');
      expect(breakdown.formattedVendorPool, '₹1,000.00');
      expect(breakdown.formattedVendorPayout, '₹1,000.00');
      expect(breakdown.formattedPlatformMargin, '₹0.00');
      expect(response.vendorPayoutPolicyLabel, contains('100% of the accepted quote'));
    });

    testWidgets('12. Shows 100% vendor payout card and ignores legacy 20% margin split on settlements screen', (tester) async {
      configureViewport(tester);

      final marginSummary = VendorSettlementSummaryModel(
        totalGrossPaise: 100000,
        pendingApprovalGrossPaise: 0,
        approvedReservedNetPaise: 80000,
        reconciledPaidNetPaise: 0,
        rejectedGrossPaise: 0,
        totalPlatformFeePaise: 20000,
        totalVendorPoolPaise: 80000,
        totalPlatformMarginPaise: 20000,
        totalWithholdingTaxPaise: 0,
        totalDeductionsPaise: 20000,
        netDisbursablePaise: 80000,
        disbursementConfigured: false,
        systemLimitationNotice: 'Automated payouts are currently unconfigured.',
      );
      final marginSettlement = VendorSettlementItemModel(
        settlementId: 'stl_margin_01',
        proposalReference: 'PROP_MARGIN_01',
        eventId: 'evt_margin',
        eventTitle: 'Margin Gala',
        vendorId: 'vnd_royal_catering',
        allocationId: 'alloc_margin',
        grossAmountPaise: 100000,
        deductionsPaise: 20000,
        netAmountPaise: 80000,
        status: 'approved',
        calculationBreakdown: const VendorSettlementCalculationBreakdownModel(
          grossAmountPaise: 100000,
          platformFeeBps: 2000,
          platformFeePaise: 20000,
          withholdingTaxBps: 0,
          withholdingTaxPaise: 0,
          netAmountPaise: 80000,
          isAvailable: true,
          vendorPoolBps: 8000,
          vendorPoolPaise: 80000,
          platformMarginPaise: 20000,
          splitLabel: '80/20',
          marginGuardDefaultApplied: true,
        ),
        proposedAt: DateTime(2026, 12, 31, 10),
        approvedAt: DateTime(2026, 12, 31, 11),
        disbursementStatus: 'payout_not_configured',
      );
      final mockApi = MockSettlementApiService(
        onFetchHistory: ({status, limit}) async {
          return VendorSettlementHistoryResponseModel(
            vendorId: 'vnd_royal_catering',
            settlements: [marginSettlement],
            summary: marginSummary,
            marginPolicySplitLabel: '80/20',
            marginPolicyPlatformFeeBps: 2000,
            marginPolicyVendorPoolBps: 8000,
            marginPolicyDescription: '80% vendor pool / 20% Eventalogy margin by default',
          );
        },
      );

      await tester.pumpWidget(buildTestWidget(apiService: mockApi));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('vendor_payout_card')), findsOneWidget);
      expect(find.text('Vendor Payout — 100% of Accepted Quote'), findsOneWidget);
      expect(find.textContaining('No Eventalogy margin or vendor cut'), findsOneWidget);
      expect(find.text('Vendor payout (100%)'), findsWidgets);
      expect(find.text('₹1,000.00'), findsWidgets);
      expect(find.text('Margin Guardian Split'), findsNothing);
      expect(find.text('80% Vendor Pool / 20% Eventalogy Margin'), findsNothing);
      expect(find.text('Eventalogy Margin (20%)'), findsNothing);
      expect(find.text('- ₹200.00'), findsNothing);
      expect(find.textContaining('Margin split 80/20'), findsNothing);
      expect(find.textContaining('Legacy deduction fields on this statement are not applied.'), findsOneWidget);

      await tester.ensureVisible(find.text('PROP_MARGIN_01'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('PROP_MARGIN_01'));
      await tester.pumpAndSettle();
      expect(find.text('Statement #PROP_MARGIN_01'), findsOneWidget);
      expect(find.text('Gross Accepted Quote'), findsOneWidget);
      expect(find.text('Vendor Payout (100%)'), findsWidgets);
      expect(find.text('Net Payable to Vendor (100%)'), findsOneWidget);
      expect(find.text('Eventalogy Planning Fee'), findsWidgets);
      expect(find.text('Billed to client separately'), findsWidgets);
      expect(find.textContaining('Legacy platform fee / margin / TDS fields'), findsOneWidget);
      expect(find.text('Eventalogy Margin (20%)'), findsNothing);
    });

    testWidgets('13. Shows 100% payout policy note when backend lacks margin breakdown fields', (tester) async {
      configureViewport(tester);
      final mockApi = MockSettlementApiService(
        onFetchHistory: ({status, limit}) async {
          return VendorSettlementHistoryResponseModel(
            vendorId: 'vnd_royal_catering',
            settlements: sampleSettlements,
            summary: sampleSummary,
          );
        },
      );

      await tester.pumpWidget(buildTestWidget(apiService: mockApi));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('vendor_payout_card')), findsOneWidget);
      expect(find.text('Vendor Payout — 100% of Accepted Quote'), findsOneWidget);
      expect(find.textContaining('billed to the client separately'), findsWidgets);
      expect(find.textContaining('receives 100% of the accepted quote'), findsWidgets);
      expect(find.text('Margin Guardian Split'), findsNothing);
    });
  });
}
