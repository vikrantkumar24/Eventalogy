import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:eventology_app/features/vendor/work_orders/vendor_work_orders_view.dart';
import 'package:eventology_app/models/work_order_model.dart';
import 'package:eventology_app/services/work_order_api_service.dart';

WorkOrderModel _copyOrder(
  WorkOrderModel o, {
  String? status,
  String? pendingWith,
  bool? accepted,
  bool? declined,
  String? declineReason,
  List<WorkOrderQuoteItemModel>? quoteItems,
  double? quoteTotal,
  String? quoteNotes,
  List<WorkOrderChangeRequestModel>? changeRequests,
}) {
  return WorkOrderModel(
    workOrderId: o.workOrderId,
    eventId: o.eventId,
    eventTitle: o.eventTitle,
    vendorId: o.vendorId,
    vendorName: o.vendorName,
    venueId: o.venueId,
    venueName: o.venueName,
    partnerType: o.partnerType,
    status: status ?? o.status,
    title: o.title,
    scopeItems: o.scopeItems,
    vendorRequirements: o.vendorRequirements,
    venueDetails: o.venueDetails,
    paymentTerms: o.paymentTerms,
    loadIn: o.loadIn,
    setup: o.setup,
    show: o.show,
    strike: o.strike,
    isOnboardedPartner: o.isOnboardedPartner,
    sentAt: o.sentAt,
    deadlineAt: o.deadlineAt,
    createdAt: o.createdAt,
    quoteItems: quoteItems ?? o.quoteItems,
    quoteTotal: quoteTotal ?? o.quoteTotal,
    quoteNotes: quoteNotes ?? o.quoteNotes,
    accepted: accepted ?? o.accepted,
    declined: declined ?? o.declined,
    declineReason: declineReason ?? o.declineReason,
    pendingWith: pendingWith ?? o.pendingWith,
    changeRequests: changeRequests ?? o.changeRequests,
  );
}

class FakeWorkOrderApiService extends WorkOrderApiService {
  List<WorkOrderModel> orders;
  final Map<String, WorkOrderModel> details = {};
  final List<String> calls = [];
  final List<Map<String, dynamic>> quoteCalls = [];
  final List<Map<String, dynamic>> declineCalls = [];
  final List<Map<String, dynamic>> reviseCalls = [];
  int listCalls = 0;
  int getCalls = 0;

  FakeWorkOrderApiService({required this.orders}) {
    for (final o in orders) {
      details[o.workOrderId] = o;
    }
  }

  @override
  Future<List<WorkOrderModel>> listWorkOrders({String? status}) async {
    listCalls++;
    return List.of(orders);
  }

  @override
  Future<WorkOrderModel> getWorkOrder(String workOrderId) async {
    getCalls++;
    calls.add('get:$workOrderId');
    final order = details[workOrderId];
    if (order == null) throw Exception('Work order not found');
    return order;
  }

  void _store(WorkOrderModel updated) {
    details[updated.workOrderId] = updated;
    orders = orders
        .map((o) => o.workOrderId == updated.workOrderId ? updated : o)
        .toList();
  }

  @override
  Future<WorkOrderModel> submitQuote(
    String workOrderId, {
    required List<WorkOrderQuoteItemModel> items,
    double? total,
    String? notes,
  }) async {
    calls.add('quote:$workOrderId');
    final computed =
        total ?? items.fold<double>(0, (sum, item) => sum + item.amount);
    quoteCalls.add({
      'workOrderId': workOrderId,
      'items': items.map((e) => e.toMap()).toList(),
      'total': computed,
      'notes': notes,
    });
    final updated = _copyOrder(
      details[workOrderId]!,
      status: 'quoted',
      pendingWith: 'owner/admin',
      quoteItems: items,
      quoteTotal: computed,
      quoteNotes: notes,
    );
    _store(updated);
    return updated;
  }

  @override
  Future<WorkOrderModel> acceptWorkOrder(String workOrderId) async {
    calls.add('accept:$workOrderId');
    final current = details[workOrderId]!;
    final updated = _copyOrder(
      current,
      status: 'accepted',
      pendingWith: 'owner/admin',
      accepted: true,
      declined: false,
    );
    _store(updated);
    return updated;
  }

  @override
  Future<WorkOrderModel> declineWorkOrder(
    String workOrderId, {
    required String reason,
  }) async {
    calls.add('decline:$workOrderId');
    declineCalls.add({'workOrderId': workOrderId, 'reason': reason});
    final updated = _copyOrder(
      details[workOrderId]!,
      status: 'declined',
      declined: true,
      accepted: false,
      declineReason: reason,
    );
    _store(updated);
    return updated;
  }

  @override
  Future<WorkOrderModel> reviseChangeRequest(
    String workOrderId,
    String changeId, {
    List<WorkOrderQuoteItemModel> items = const [],
    double? total,
    String? notes,
    bool accept = false,
  }) async {
    calls.add('revise:$workOrderId:$changeId:accept=$accept');
    final computed =
        total ?? items.fold<double>(0, (sum, item) => sum + item.amount);
    reviseCalls.add({
      'workOrderId': workOrderId,
      'changeId': changeId,
      'items': items.map((e) => e.toMap()).toList(),
      'total': computed,
      'notes': notes,
      'accept': accept,
    });
    final current = details[workOrderId]!;
    final updatedChanges = current.changeRequests.map((c) {
      if (c.changeId != changeId) return c;
      return WorkOrderChangeRequestModel(
        changeId: c.changeId,
        title: c.title,
        description: c.description,
        requestedBy: c.requestedBy,
        status: accept ? 'accepted' : 'revised',
        createdAt: c.createdAt,
        revisedItems: items.isNotEmpty ? items : c.revisedItems,
        revisedTotal: computed > 0 ? computed : c.revisedTotal,
        notes: notes ?? c.notes,
      );
    }).toList();
    final updated = _copyOrder(current, changeRequests: updatedChanges);
    _store(updated);
    return updated;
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

  WorkOrderModel sampleOrder({
    String id = 'wo_1',
    bool onboarded = true,
    String status = 'sent',
    String? pendingWith,
    List<WorkOrderChangeRequestModel> changes = const [],
  }) {
    return WorkOrderModel(
      workOrderId: id,
      eventId: 'evt_1',
      eventTitle: 'Royal Mumbai Wedding',
      vendorId: 'vnd_1',
      vendorName: 'SoundCraft AV',
      venueName: 'Grand Ballroom',
      partnerType: 'vendor',
      status: status,
      title: 'AV work order',
      scopeItems: const ['Stage lighting', 'Sound system'],
      vendorRequirements: const ['Crew of 4 by 8 AM'],
      venueDetails: const {
        'Hall': 'Grand Ballroom',
        'Load-in gate': 'Gate 2',
      },
      paymentTerms: '50% advance, 50% on completion',
      loadIn: '2027-01-05 08:00',
      setup: '10:00',
      show: '18:00',
      strike: '23:00',
      isOnboardedPartner: onboarded,
      sentAt: DateTime.utc(2026, 12, 31, 8),
      pendingWith: pendingWith,
      changeRequests: changes,
    );
  }

  Widget buildApp(WorkOrderApiService api, {DateTime Function()? now}) {
    return MaterialApp(
      theme: ThemeData.dark(),
      home: VendorWorkOrdersView(
        api: api,
        pollInterval: const Duration(hours: 1),
        now: now,
      ),
    );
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

  Future<void> disposeTree(WidgetTester tester) async {
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
  }

  group('Work order models', () {
    test('countdown windows are 24h for onboarded partners and 36h for external contacts', () {
      final onboarded = sampleOrder(onboarded: true);
      final external = sampleOrder(id: 'wo_ext', onboarded: false);
      expect(onboarded.responseWindow, const Duration(hours: 24));
      expect(onboarded.deadlineWindowLabel, '24h (onboarded partner)');
      expect(external.responseWindow, const Duration(hours: 36));
      expect(external.deadlineWindowLabel, '36h (external contact)');

      final now = DateTime.utc(2026, 12, 31, 20);
      expect(onboarded.remainingAt(now), const Duration(hours: 12));
      expect(onboarded.formatRemaining(onboarded.remainingAt(now)), '12h 0m left');
      expect(external.remainingAt(now), const Duration(hours: 24));
      expect(onboarded.isExpiredAt(DateTime.utc(2027, 1, 1, 9)), isTrue);
      expect(onboarded.isExpiredAt(now), isFalse);
    });

    test('parses change requests including revised items and awaiting acceptance', () {
      final order = WorkOrderModel.fromMap({
        'id': 'wo_parse',
        'eventTitle': 'Gala',
        'status': 'sent',
        'onboarded': true,
        'changes': [
          {
            'changeId': 'chg_1',
            'title': 'Add LED wall',
            'description': 'Client requested a 20x10 LED wall',
            'status': 'pending',
            'createdAt': '2026-12-31T09:00:00.000Z',
            'revisedItems': [
              {'description': 'LED Wall', 'quantity': 1, 'unit': 'day', 'unitRate': 12000},
            ],
          },
          {
            'changeId': 'chg_2',
            'title': 'Revised schedule',
            'status': 'awaiting_acceptance',
            'revisedTotal': 15000,
          },
        ],
      });
      expect(order.changeRequests, hasLength(2));
      expect(order.changeRequests.first.isPendingPartnerAction, isTrue);
      expect(order.changeRequests.first.revisedItems.single.amount, 12000);
      expect(order.changeRequests.last.awaitingPartnerAcceptance, isTrue);
    });
  });

  group('VendorWorkOrdersView', () {
    testWidgets('lists work orders with 24h/36h countdowns and opens detail with vendor/venue sections', (tester) async {
      configureViewport(tester);
      final now = DateTime.utc(2026, 12, 31, 20);
      final onboarded = sampleOrder(id: 'wo_onboarded', onboarded: true);
      final external = sampleOrder(id: 'wo_external', onboarded: false);
      final api = FakeWorkOrderApiService(orders: [onboarded, external]);

      await tester.pumpWidget(buildApp(api, now: () => now));
      await tester.pumpAndSettle();

      expect(find.text('Work Orders'), findsOneWidget);
      expect(find.text('24h (onboarded partner)'), findsOneWidget);
      expect(find.text('36h (external contact)'), findsOneWidget);
      expect(find.text('12h 0m left'), findsOneWidget);
      expect(find.text('24h 0m left'), findsOneWidget);
      expect(find.byKey(const Key('work_order_card_wo_onboarded')), findsOneWidget);

      await tapKey(tester, 'work_order_card_wo_onboarded');
      expect(find.text('Work order details'), findsOneWidget);
      expect(api.calls, contains('get:wo_onboarded'));
      expect(find.text('Vendor scope & deliverables'), findsOneWidget);
      expect(find.text('Scope items'), findsOneWidget);
      expect(find.text('Stage lighting'), findsOneWidget);
      expect(find.text('Sound system'), findsOneWidget);
      expect(find.text('Vendor requirements'), findsOneWidget);
      expect(find.text('Crew of 4 by 8 AM'), findsOneWidget);
      expect(find.text('Venue details & requirements'), findsOneWidget);
      expect(find.text('Grand Ballroom'), findsOneWidget);
      expect(find.text('Gate 2'), findsOneWidget);
      expect(find.text('Schedule'), findsOneWidget);
      expect(find.text('Load-in'), findsOneWidget);
      expect(find.text('2027-01-05 08:00'), findsOneWidget);
      expect(find.text('Setup'), findsOneWidget);
      expect(find.text('10:00'), findsOneWidget);
      expect(find.text('Show'), findsOneWidget);
      expect(find.text('18:00'), findsOneWidget);
      expect(find.text('Strike'), findsOneWidget);
      expect(find.text('23:00'), findsOneWidget);
      expect(find.text('Payment terms'), findsOneWidget);
      expect(find.text('50% advance, 50% on completion'), findsOneWidget);
      expect(find.byKey(const Key('work_order_countdown_text')), findsOneWidget);
      expect(find.text('12h 0m left'), findsOneWidget);

      await disposeTree(tester);
    });

    testWidgets('itemised quotation updates total, submit & accept calls quote then accept', (tester) async {
      configureViewport(tester);
      final api = FakeWorkOrderApiService(orders: [sampleOrder()]);
      await tester.pumpWidget(buildApp(api));
      await tester.pumpAndSettle();
      await tapKey(tester, 'work_order_card_wo_1');

      await enterKey(tester, 'quote_desc_0', 'Stage lighting package');
      await enterKey(tester, 'quote_qty_0', '2');
      await enterKey(tester, 'quote_unit_0', 'day');
      await enterKey(tester, 'quote_rate_0', '2500');
      await tester.pump();
      expect(find.text('₹5000'), findsWidgets);
      expect(
        tester.widget<Text>(find.byKey(const Key('quote_total_text'))).data,
        '₹5000',
      );

      await tapKey(tester, 'quote_add_item_button');
      await enterKey(tester, 'quote_desc_1', 'Sound system');
      await enterKey(tester, 'quote_qty_1', '1');
      await enterKey(tester, 'quote_unit_1', 'day');
      await enterKey(tester, 'quote_rate_1', '1500');
      await enterKey(tester, 'quote_notes_field', 'Includes crew');
      await tester.pump();
      expect(find.text('₹6500'), findsWidgets);

      await tapKey(tester, 'accept_work_order_button');
      expect(api.quoteCalls, hasLength(1));
      expect(api.quoteCalls.single['total'], 6500);
      expect((api.quoteCalls.single['items'] as List), hasLength(2));
      expect(api.quoteCalls.single['notes'], 'Includes crew');
      expect(api.calls, containsAllInOrder(['quote:wo_1', 'accept:wo_1']));
      expect(find.textContaining('Accepted — this work order is confirmed.'), findsOneWidget);

      await disposeTree(tester);
    });

    testWidgets('submit quotation only shows pending owner/admin status banner', (tester) async {
      configureViewport(tester);
      final api = FakeWorkOrderApiService(orders: [sampleOrder()]);
      await tester.pumpWidget(buildApp(api));
      await tester.pumpAndSettle();
      await tapKey(tester, 'work_order_card_wo_1');

      await enterKey(tester, 'quote_desc_0', 'Lighting');
      await enterKey(tester, 'quote_rate_0', '3000');
      await tapKey(tester, 'submit_quote_button');
      expect(api.calls, contains('quote:wo_1'));
      expect(api.calls, isNot(contains('accept:wo_1')));
      expect(find.byKey(const Key('work_order_pending_banner')), findsOneWidget);
      expect(find.textContaining('Pending owner/admin approval'), findsOneWidget);
      expect(find.text('Quote submitted · Pending owner/admin'), findsWidgets);

      await disposeTree(tester);
    });

    testWidgets('decline with reason and empty reason guarded', (tester) async {
      configureViewport(tester);
      final api = FakeWorkOrderApiService(orders: [sampleOrder()]);
      await tester.pumpWidget(buildApp(api));
      await tester.pumpAndSettle();
      await tapKey(tester, 'work_order_card_wo_1');

      await tapKey(tester, 'decline_work_order_button');
      expect(find.byKey(const Key('decline_reason_field')), findsOneWidget);
      await tapKey(tester, 'confirm_decline_button');
      expect(api.declineCalls, isEmpty);
      expect(find.text('Please enter a reason to decline.'), findsOneWidget);

      await enterKey(tester, 'decline_reason_field', 'Date unavailable');
      await tapKey(tester, 'confirm_decline_button');
      expect(api.declineCalls, hasLength(1));
      expect(api.declineCalls.single['reason'], 'Date unavailable');
      expect(find.textContaining('Declined: Date unavailable'), findsOneWidget);

      await disposeTree(tester);
    });

    testWidgets('change requests show details, revised quote submission and acceptance', (tester) async {
      configureViewport(tester);
      final orderWithChanges = sampleOrder(
        changes: [
          WorkOrderChangeRequestModel(
            changeId: 'chg_1',
            title: 'Add LED wall',
            description: 'Client requested a 20x10 LED wall',
            status: 'pending',
            revisedItems: const [
              WorkOrderQuoteItemModel(
                description: 'LED Wall',
                quantity: 1,
                unit: 'day',
                unitRate: 12000,
              ),
            ],
          ),
          WorkOrderChangeRequestModel(
            changeId: 'chg_2',
            title: 'Shift show timing',
            description: 'Owner proposed revised schedule',
            status: 'awaiting_acceptance',
            revisedTotal: 15000,
            awaitingPartnerAcceptance: true,
          ),
        ],
      );
      final api = FakeWorkOrderApiService(orders: [orderWithChanges]);
      await tester.pumpWidget(buildApp(api));
      await tester.pumpAndSettle();
      await tapKey(tester, 'work_order_card_wo_1');

      expect(find.text('Change requests'), findsOneWidget);
      expect(find.text('Add LED wall'), findsOneWidget);
      expect(find.text('Client requested a 20x10 LED wall'), findsOneWidget);
      expect(find.text('Shift show timing'), findsOneWidget);
      expect(find.byKey(const Key('revise_change_chg_1')), findsOneWidget);
      expect(find.byKey(const Key('accept_change_chg_2')), findsOneWidget);

      await tapKey(tester, 'revise_change_chg_1');
      expect(find.text('Revised quotation'), findsOneWidget);
      await enterKey(tester, 'revise_rate_0', '13500');
      await tapKey(tester, 'submit_revised_quote_button');
      expect(api.reviseCalls, hasLength(1));
      expect(api.reviseCalls.first['changeId'], 'chg_1');
      expect(api.reviseCalls.first['total'], 13500);
      expect(api.reviseCalls.first['accept'], isFalse);
      expect(
        find.textContaining('Revised quote waiting for owner/admin'),
        findsOneWidget,
      );

      await tapKey(tester, 'accept_change_chg_2');
      expect(api.reviseCalls, hasLength(2));
      expect(api.reviseCalls.last['changeId'], 'chg_2');
      expect(api.reviseCalls.last['accept'], isTrue);
      expect(find.text('Accepted'), findsOneWidget);

      await disposeTree(tester);
    });

    testWidgets('polling refresh re-fetches work orders', (tester) async {
      configureViewport(tester);
      final api = FakeWorkOrderApiService(orders: [sampleOrder()]);
      await tester.pumpWidget(
        MaterialApp(
          theme: ThemeData.dark(),
          home: VendorWorkOrdersView(
            api: api,
            pollInterval: const Duration(milliseconds: 100),
          ),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 50));
      final initialListCalls = api.listCalls;
      expect(initialListCalls, greaterThanOrEqualTo(1));

      await tester.pump(const Duration(milliseconds: 150));
      await tester.pump(const Duration(milliseconds: 50));
      expect(api.listCalls, greaterThan(initialListCalls));

      await disposeTree(tester);
    });
  });
}
