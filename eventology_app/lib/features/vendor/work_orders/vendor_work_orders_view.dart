import 'dart:async';

import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../../../core/theme/app_colors.dart';
import '../../../models/work_order_model.dart';
import '../../../services/work_order_api_service.dart';

class VendorWorkOrdersView extends StatefulWidget {
  final WorkOrderApiService? api;
  final Duration pollInterval;
  final DateTime Function()? now;

  const VendorWorkOrdersView({
    super.key,
    this.api,
    this.pollInterval = const Duration(seconds: 30),
    this.now,
  });

  @override
  State<VendorWorkOrdersView> createState() => _VendorWorkOrdersViewState();
}

class _VendorWorkOrdersViewState extends State<VendorWorkOrdersView> {
  late final WorkOrderApiService _api;
  late final DateTime Function() _now;

  List<WorkOrderModel> _orders = [];
  WorkOrderModel? _selected;
  bool _loading = true;
  bool _refreshing = false;
  String? _error;
  String? _actionError;
  bool _submitting = false;
  Timer? _pollTimer;

  final List<_QuoteDraftItem> _quoteDrafts = [];
  final _quoteNotesCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    _api = widget.api ?? WorkOrderApiService();
    _now = widget.now ?? DateTime.now;
    _load();
    _pollTimer = Timer.periodic(widget.pollInterval, (_) => _poll());
  }

  @override
  void dispose() {
    _pollTimer?.cancel();
    _quoteNotesCtrl.dispose();
    for (final d in _quoteDrafts) {
      d.dispose();
    }
    super.dispose();
  }

  Future<void> _load({bool silent = false}) async {
    if (!silent) {
      setState(() {
        _loading = true;
        _error = null;
      });
    }
    try {
      final orders = await _api.listWorkOrders();
      if (!mounted) return;
      setState(() {
        _orders = orders;
        _loading = false;
        _error = null;
        if (_selected != null) {
          for (final o in orders) {
            if (o.workOrderId == _selected!.workOrderId) {
              _selected = o;
              break;
            }
          }
        }
      });
    } catch (e) {
      if (!mounted) return;
      if (!silent) {
        setState(() {
          _loading = false;
          _error = e.toString().replaceFirst('Exception: ', '');
        });
      }
    }
  }

  Future<void> _poll() async {
    if (_refreshing || _loading || _submitting || !mounted) return;
    _refreshing = true;
    try {
      final selectedId = _selected?.workOrderId;
      if (selectedId != null) {
        final updated = await _api.getWorkOrder(selectedId);
        if (!mounted) return;
        if (updated.workOrderId.isNotEmpty) {
          setState(() {
            _selected = updated;
            _orders = _orders
                .map((o) => o.workOrderId == selectedId ? updated : o)
                .toList();
          });
        }
      }
      final orders = await _api.listWorkOrders();
      if (!mounted) return;
      setState(() {
        _orders = orders;
        if (_selected != null) {
          for (final o in orders) {
            if (o.workOrderId == _selected!.workOrderId) {
              _selected = o;
              break;
            }
          }
        }
      });
    } catch (_) {
      // Polling is best-effort; keep showing the last loaded data.
    } finally {
      _refreshing = false;
    }
  }

  void _showMessage(String message, {bool isError = false}) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(message),
        backgroundColor: isError ? AppColors.error : AppColors.surfaceLighter,
      ),
    );
  }

  Future<void> _openDetail(WorkOrderModel order) async {
    _setSelected(order);
    try {
      final fresh = await _api.getWorkOrder(order.workOrderId);
      if (!mounted) return;
      if (fresh.workOrderId.isNotEmpty) {
        _setSelected(fresh);
      }
    } catch (e) {
      _showMessage(
        e.toString().replaceFirst('Exception: ', ''),
        isError: true,
      );
    }
  }

  void _closeDetail() {
    for (final d in _quoteDrafts) {
      d.dispose();
    }
    _quoteDrafts.clear();
    setState(() {
      _selected = null;
      _actionError = null;
    });
    _load(silent: true);
  }

  void _setSelected(WorkOrderModel order, {bool resetDrafts = true}) {
    if (resetDrafts) {
      for (final d in _quoteDrafts) {
        d.dispose();
      }
      _quoteDrafts.clear();
      final items = order.quoteItems.isNotEmpty
          ? order.quoteItems
          : const <WorkOrderQuoteItemModel>[];
      if (items.isEmpty) {
        _quoteDrafts.add(_QuoteDraftItem());
      } else {
        for (final item in items) {
          _quoteDrafts.add(_QuoteDraftItem.fromItem(item));
        }
      }
      _quoteNotesCtrl.text = order.quoteNotes ?? '';
    }
    setState(() {
      _selected = order;
      _actionError = null;
    });
  }

  Future<void> _refreshSelected() async {
    final selected = _selected;
    if (selected == null) return;
    try {
      final fresh = await _api.getWorkOrder(selected.workOrderId);
      if (!mounted) return;
      if (fresh.workOrderId.isNotEmpty) {
        _setSelected(fresh, resetDrafts: true);
      } else {
        await _load(silent: true);
      }
    } catch (e) {
      if (!mounted) return;
      setState(() => _actionError = e.toString().replaceFirst('Exception: ', ''));
    }
  }

  Future<void> _applyAction(Future<WorkOrderModel> Function() action) async {
    if (_submitting) return;
    setState(() {
      _submitting = true;
      _actionError = null;
    });
    try {
      final updated = await action();
      if (!mounted) return;
      setState(() => _submitting = false);
      if (updated.workOrderId.isNotEmpty && updated.status != 'sent' &&
          (updated.title.isNotEmpty ||
              updated.eventTitle.isNotEmpty ||
              updated.quoteItems.isNotEmpty ||
              updated.accepted ||
              updated.declined ||
              updated.scopeItems.isNotEmpty)) {
        _setSelected(updated, resetDrafts: true);
      }
      await _refreshSelected();
      await _load(silent: true);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _actionError = e.toString().replaceFirst('Exception: ', '');
      });
      _showMessage(
        e.toString().replaceFirst('Exception: ', ''),
        isError: true,
      );
    }
  }

  List<WorkOrderQuoteItemModel> _collectQuoteItems() {
    return _quoteDrafts
        .map((d) => d.toItem())
        .where((item) => item.description.trim().isNotEmpty || item.amount > 0)
        .toList();
  }

  Future<void> _submitQuote({required bool acceptAfter}) async {
    final order = _selected;
    if (order == null || _submitting) return;
    final items = _collectQuoteItems();
    if (items.isEmpty) {
      setState(() => _actionError = 'Add at least one quotation line item.');
      return;
    }
    final invalid = items.any((i) => i.quantity <= 0 || i.unitRate < 0);
    if (invalid) {
      setState(() => _actionError = 'Quantity must be greater than 0.');
      return;
    }
    final notes = _quoteNotesCtrl.text.trim();
    await _applyAction(() async {
      final quoteResult = await _api.submitQuote(
        order.workOrderId,
        items: items,
        notes: notes.isEmpty ? null : notes,
      );
      if (acceptAfter) {
        return _api.acceptWorkOrder(order.workOrderId);
      }
      return quoteResult;
    });
  }

  Future<void> _acceptOrder() async {
    final order = _selected;
    if (order == null) return;
    await _applyAction(() => _api.acceptWorkOrder(order.workOrderId));
  }

  Future<void> _declineOrder() async {
    final order = _selected;
    if (order == null || _submitting) return;
    final reason = await showDialog<String>(
      context: context,
      builder: (_) => const _DeclineReasonDialog(),
    );
    if (reason == null || reason.isEmpty) return;
    await _applyAction(
      () => _api.declineWorkOrder(order.workOrderId, reason: reason),
    );
  }

  Future<void> _reviseChange(WorkOrderChangeRequestModel change) async {
    final order = _selected;
    if (order == null || _submitting) return;
    final initial = change.revisedItems.isNotEmpty
        ? change.revisedItems
        : order.quoteItems;
    final result = await showDialog<_QuoteDraftResult>(
      context: context,
      barrierDismissible: false,
      builder: (_) => _ReviseQuoteDialog(
        title: 'Revised quotation',
        initialItems: initial,
        initialNotes: change.notes ?? '',
      ),
    );
    if (result == null) return;
    if (result.items.isEmpty) {
      _showMessage('Add at least one revised quotation line.', isError: true);
      return;
    }
    await _applyAction(
      () => _api.reviseChangeRequest(
        order.workOrderId,
        change.changeId,
        items: result.items,
        total: result.total,
        notes: result.notes,
      ),
    );
  }

  Future<void> _acceptRevisedChange(WorkOrderChangeRequestModel change) async {
    final order = _selected;
    if (order == null || _submitting) return;
    await _applyAction(
      () => _api.acceptRevisedChange(order.workOrderId, change.changeId),
    );
  }

  @override
  Widget build(BuildContext context) {
    final selected = _selected;
    if (selected != null) {
      return _buildDetailScaffold(selected);
    }
    return _buildListScaffold();
  }

  Widget _buildListScaffold() {
    final now = _now();
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        backgroundColor: AppColors.background,
        title: const Text('Work Orders'),
        actions: [
          IconButton(
            key: const Key('work_orders_refresh_button'),
            tooltip: 'Refresh work orders',
            icon: const Icon(Icons.refresh_rounded, color: AppColors.primary),
            onPressed: _loading ? null : () => _load(),
          ),
        ],
      ),
      body: RefreshIndicator(
        color: AppColors.primary,
        backgroundColor: AppColors.surface,
        onRefresh: () => _load(silent: true),
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 100),
          children: [
            const Text(
              'WORK ORDERS FOR YOU',
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                letterSpacing: 1.1,
                color: AppColors.textSecondary,
              ),
            ),
            const SizedBox(height: 4),
            const Text(
              'Review scope, submit an itemised quote and accept or decline with a reason. New work orders get a 24h response window for onboarded partners and 36h for external contacts.',
              style: TextStyle(
                fontSize: 12,
                color: AppColors.textSecondary,
                height: 1.4,
              ),
            ),
            const SizedBox(height: 14),
            if (_loading)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 40),
                child: Center(child: CircularProgressIndicator()),
              )
            else if (_error != null)
              _buildListError(_error!)
            else if (_orders.isEmpty)
              _buildEmptyList()
            else
              ..._orders.map((order) => _buildOrderCard(order, now)),
          ],
        ),
      ),
    );
  }

  Widget _buildListError(String message) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.error.withValues(alpha: 0.4)),
      ),
      child: Column(
        children: [
          const Icon(Icons.cloud_off_rounded, color: AppColors.error, size: 28),
          const SizedBox(height: 8),
          const Text(
            "Couldn't load work orders",
            style: TextStyle(
              color: AppColors.textPrimary,
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            message,
            textAlign: TextAlign.center,
            style: const TextStyle(color: AppColors.textSecondary, fontSize: 12.5),
          ),
          const SizedBox(height: 10),
          OutlinedButton(
            key: const Key('work_orders_retry_button'),
            onPressed: () => _load(),
            child: const Text('Retry'),
          ),
        ],
      ),
    );
  }

  Widget _buildEmptyList() {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 32, horizontal: 16),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.glassBorder),
      ),
      child: const Column(
        children: [
          Icon(Icons.assignment_outlined, color: AppColors.textSecondary, size: 38),
          SizedBox(height: 10),
          Text(
            'No work orders yet',
            style: TextStyle(
              color: AppColors.textPrimary,
              fontWeight: FontWeight.w600,
              fontSize: 14,
            ),
          ),
          SizedBox(height: 4),
          Text(
            'Work orders issued by Eventalogy owners/admins will appear here.',
            textAlign: TextAlign.center,
            style: TextStyle(color: AppColors.textSecondary, fontSize: 12),
          ),
        ],
      ),
    );
  }

  Widget _buildOrderCard(WorkOrderModel order, DateTime now) {
    final statusColor = _statusColor(order);
    final remaining = order.remainingAt(now);
    final expired = order.isExpiredAt(now);
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.glassBorder),
      ),
      child: Material(
        color: Colors.transparent,
        borderRadius: BorderRadius.circular(14),
        child: InkWell(
          key: Key('work_order_card_${order.workOrderId}'),
          borderRadius: BorderRadius.circular(14),
          onTap: () => _openDetail(order),
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Text(
                        order.eventTitle.isNotEmpty
                            ? order.eventTitle
                            : (order.title.isNotEmpty
                                  ? order.title
                                  : 'Work order ${order.workOrderId}'),
                        style: const TextStyle(
                          color: AppColors.textPrimary,
                          fontSize: 14.5,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    _statusPill(order.statusLabel, statusColor),
                  ],
                ),
                const SizedBox(height: 6),
                Text(
                  [
                    if (order.partnerType.isNotEmpty)
                      order.partnerType == 'venue' ? 'Venue' : 'Vendor',
                    if (order.vendorName.isNotEmpty) order.vendorName,
                    if (order.venueName.isNotEmpty) order.venueName,
                    'ID: ${order.workOrderId}',
                  ].join(' · '),
                  style: const TextStyle(
                    color: AppColors.textSecondary,
                    fontSize: 12,
                  ),
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  runSpacing: 6,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    if (order.canRespond)
                      _statusPill(
                        expired
                            ? 'Response window expired'
                            : order.formatRemaining(remaining),
                        expired ? AppColors.error : AppColors.warning,
                      ),
                    _statusPill(order.deadlineWindowLabel, AppColors.textSecondary),
                    if (order.changeRequests.isNotEmpty)
                      _statusPill(
                        '${order.changeRequests.length} change request${order.changeRequests.length == 1 ? '' : 's'}',
                        AppColors.info,
                      ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Color _statusColor(WorkOrderModel order) {
    if (order.accepted) return AppColors.success;
    if (order.declined) return AppColors.error;
    if (order.isWaitingOnOwnerAdmin) return AppColors.warning;
    return AppColors.primary;
  }

  Widget _statusPill(String label, Color color) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: color.withValues(alpha: 0.4)),
      ),
      child: Text(
        label,
        style: TextStyle(color: color, fontSize: 11, fontWeight: FontWeight.w600),
      ),
    );
  }

  // ── Detail ──────────────────────────────────────────────────────────────

  Widget _buildDetailScaffold(WorkOrderModel order) {
    final now = _now();
    final remaining = order.remainingAt(now);
    final expired = order.isExpiredAt(now);
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        backgroundColor: AppColors.background,
        leading: IconButton(
          key: const Key('work_order_back_button'),
          tooltip: 'Back to work orders',
          icon: const Icon(Icons.arrow_back_rounded),
          onPressed: _closeDetail,
        ),
        title: const Text('Work order details'),
        actions: [
          IconButton(
            key: const Key('work_order_detail_refresh_button'),
            tooltip: 'Refresh',
            icon: const Icon(Icons.refresh_rounded, color: AppColors.primary),
            onPressed: _submitting ? null : _refreshSelected,
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 100),
        children: [
          _buildDetailHeader(order, remaining, expired),
          if (_actionError != null) ...[
            const SizedBox(height: 10),
            Container(
              key: const Key('work_order_action_error'),
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: AppColors.error.withValues(alpha: 0.12),
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: AppColors.error.withValues(alpha: 0.4)),
              ),
              child: Text(
                _actionError!,
                style: const TextStyle(color: AppColors.error, fontSize: 12.5),
              ),
            ),
          ],
          const SizedBox(height: 12),
          _buildVendorSection(order),
          const SizedBox(height: 12),
          _buildVenueSection(order),
          const SizedBox(height: 12),
          _buildScheduleSection(order),
          const SizedBox(height: 12),
          _buildPaymentSection(order),
          const SizedBox(height: 12),
          if (order.accepted)
            _banner('Accepted — this work order is confirmed.', AppColors.success)
          else if (order.declined)
            _banner(
              'Declined${order.declineReason != null && order.declineReason!.isNotEmpty ? ': ${order.declineReason}' : '.'}',
              AppColors.error,
            )
          else if (order.isWaitingOnOwnerAdmin)
            _banner(
              'Pending owner/admin approval — your quotation has been sent. You will see the decision here.',
              AppColors.warning,
              key: const Key('work_order_pending_banner'),
            ),
          if (order.changeRequests.isNotEmpty) ...[
            const SizedBox(height: 12),
            _buildChangeRequestsSection(order),
          ],
          if (order.canRespond) ...[
            const SizedBox(height: 12),
            _buildQuoteSection(order),
          ] else if (order.quoteItems.isNotEmpty) ...[
            const SizedBox(height: 12),
            _buildSubmittedQuoteCard(order),
          ],
        ],
      ),
    );
  }

  Widget _banner(String message, Color color, {Key? key}) {
    return Container(
      key: key,
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: color.withValues(alpha: 0.45)),
      ),
      child: Text(
        message,
        style: TextStyle(color: color, fontSize: 12.5, height: 1.4),
      ),
    );
  }

  Widget _buildDetailHeader(
    WorkOrderModel order,
    Duration remaining,
    bool expired,
  ) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.glassBorder),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      order.eventTitle.isNotEmpty
                          ? order.eventTitle
                          : (order.title.isNotEmpty
                                ? order.title
                                : 'Work order ${order.workOrderId}'),
                      style: const TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textPrimary,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      [
                        order.partnerType == 'venue' ? 'Venue' : 'Vendor',
                        if (order.vendorName.isNotEmpty) order.vendorName,
                        if (order.venueName.isNotEmpty) order.venueName,
                        'ID: ${order.workOrderId}',
                      ].join(' · '),
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              _statusPill(order.statusLabel, _statusColor(order)),
            ],
          ),
          const SizedBox(height: 10),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: AppColors.surfaceLighter,
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: AppColors.glassBorder),
            ),
            child: Row(
              children: [
                Icon(
                  expired ? Icons.timer_off_outlined : Icons.timer_outlined,
                  size: 18,
                  color: expired
                      ? AppColors.error
                      : (order.canRespond ? AppColors.primary : AppColors.success),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        order.deadlineWindowLabel,
                        style: const TextStyle(
                          fontSize: 11.5,
                          color: AppColors.textSecondary,
                        ),
                      ),
                      Text(
                        !order.canRespond
                            ? 'Response recorded'
                            : expired
                            ? 'Response window expired'
                            : order.formatRemaining(remaining),
                        key: const Key('work_order_countdown_text'),
                        style: TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                          color: expired
                              ? AppColors.error
                              : AppColors.textPrimary,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _sectionCard({
    required String title,
    required IconData icon,
    required Widget child,
  }) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.glassBorder),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(icon, size: 18, color: AppColors.primary),
              const SizedBox(width: 8),
              Text(
                title,
                style: const TextStyle(
                  fontSize: 13.5,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textPrimary,
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          child,
        ],
      ),
    );
  }

  Widget _bullets(List<String> items, String emptyText) {
    if (items.isEmpty) {
      return Text(
        emptyText,
        style: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
      );
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: items
          .map(
            (item) => Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Padding(
                    padding: EdgeInsets.only(top: 5),
                    child: Icon(Icons.circle, size: 5, color: AppColors.primary),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      item,
                      style: const TextStyle(
                        fontSize: 12.5,
                        color: AppColors.textPrimary,
                        height: 1.4,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          )
          .toList(),
    );
  }

  Widget _buildVendorSection(WorkOrderModel order) {
    return _sectionCard(
      title: 'Vendor scope & deliverables',
      icon: Icons.handyman_outlined,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Scope items',
            style: TextStyle(
              fontSize: 11.5,
              fontWeight: FontWeight.w600,
              color: AppColors.textSecondary,
            ),
          ),
          const SizedBox(height: 6),
          _bullets(order.scopeItems, 'No vendor scope items listed.'),
          if (order.vendorRequirements.isNotEmpty) ...[
            const SizedBox(height: 10),
            const Text(
              'Vendor requirements',
              style: TextStyle(
                fontSize: 11.5,
                fontWeight: FontWeight.w600,
                color: AppColors.textSecondary,
              ),
            ),
            const SizedBox(height: 6),
            _bullets(order.vendorRequirements, ''),
          ],
        ],
      ),
    );
  }

  Widget _buildVenueSection(WorkOrderModel order) {
    final entries = order.venueDetails.entries.toList();
    return _sectionCard(
      title: 'Venue details & requirements',
      icon: Icons.apartment_outlined,
      child: entries.isEmpty
          ? const Text(
              'No venue details listed for this work order.',
              style: TextStyle(fontSize: 12, color: AppColors.textSecondary),
            )
          : Column(
              children: entries
                  .map(
                    (entry) => Padding(
                      padding: const EdgeInsets.only(bottom: 6),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          SizedBox(
                            width: 120,
                            child: Text(
                              _humanize(entry.key),
                              style: const TextStyle(
                                fontSize: 12,
                                color: AppColors.textSecondary,
                              ),
                            ),
                          ),
                          Expanded(
                            child: Text(
                              entry.value,
                              style: const TextStyle(
                                fontSize: 12.5,
                                fontWeight: FontWeight.w600,
                                color: AppColors.textPrimary,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  )
                  .toList(),
            ),
    );
  }

  String _humanize(String raw) {
    final cleaned = raw.replaceAll(RegExp(r'[_-]+'), ' ').trim();
    if (cleaned.isEmpty) return raw;
    return cleaned
        .split(' ')
        .where((p) => p.isNotEmpty)
        .map((p) => '${p[0].toUpperCase()}${p.substring(1)}')
        .join(' ');
  }

  Widget _scheduleRow(String label, String value) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 72,
            child: Text(
              label,
              style: const TextStyle(
                fontSize: 12,
                color: AppColors.textSecondary,
              ),
            ),
          ),
          Expanded(
            child: Text(
              value.trim().isEmpty ? '—' : value,
              style: const TextStyle(
                fontSize: 12.5,
                fontWeight: FontWeight.w600,
                color: AppColors.textPrimary,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildScheduleSection(WorkOrderModel order) {
    return _sectionCard(
      title: 'Schedule',
      icon: Icons.schedule_rounded,
      child: Column(
        children: [
          _scheduleRow('Load-in', order.loadIn),
          _scheduleRow('Setup', order.setup),
          _scheduleRow('Show', order.show),
          _scheduleRow('Strike', order.strike),
        ],
      ),
    );
  }

  Widget _buildPaymentSection(WorkOrderModel order) {
    return _sectionCard(
      title: 'Payment terms',
      icon: Icons.payments_outlined,
      child: Text(
        order.paymentTerms.trim().isEmpty
            ? 'No payment terms listed.'
            : order.paymentTerms,
        style: const TextStyle(
          fontSize: 12.5,
          color: AppColors.textPrimary,
          height: 1.45,
        ),
      ),
    );
  }

  Widget _buildChangeRequestsSection(WorkOrderModel order) {
    return _sectionCard(
      title: 'Change requests',
      icon: Icons.change_circle_outlined,
      child: Column(
        children: order.changeRequests.map((change) {
          final statusColor = switch (change.status) {
            'accepted' => AppColors.success,
            'rejected' => AppColors.error,
            'awaiting_acceptance' || 'revised_by_owner' => AppColors.info,
            _ => AppColors.warning,
          };
          return Container(
            margin: const EdgeInsets.only(bottom: 10),
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: AppColors.surfaceLighter,
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: AppColors.glassBorder),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Text(
                        change.title,
                        style: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                          color: AppColors.textPrimary,
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    _statusPill(change.statusLabel, statusColor),
                  ],
                ),
                if (change.description.trim().isNotEmpty) ...[
                  const SizedBox(height: 6),
                  Text(
                    change.description,
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.textSecondary,
                      height: 1.4,
                    ),
                  ),
                ],
                if (change.createdAt != null) ...[
                  const SizedBox(height: 4),
                  Text(
                    'Requested ${DateFormat('dd MMM yyyy, hh:mm a').format(change.createdAt!)}',
                    style: const TextStyle(
                      fontSize: 11,
                      color: AppColors.textSecondary,
                    ),
                  ),
                ],
                if (change.revisedItems.isNotEmpty) ...[
                  const SizedBox(height: 8),
                  ...change.revisedItems.map(
                    (item) => Padding(
                      padding: const EdgeInsets.only(bottom: 2),
                      child: Row(
                        children: [
                          Expanded(
                            child: Text(
                              '${item.description} (${_fmtQty(item.quantity)} ${item.unit})',
                              style: const TextStyle(
                                fontSize: 12,
                                color: AppColors.textPrimary,
                              ),
                            ),
                          ),
                          Text(
                            '₹${item.amount.toStringAsFixed(0)}',
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                              color: AppColors.textPrimary,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'Revised total: ₹${(change.revisedTotal ?? change.revisedItems.fold<double>(0, (s, i) => s + i.amount)).toStringAsFixed(0)}',
                    style: const TextStyle(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w700,
                      color: AppColors.primary,
                    ),
                  ),
                ],
                if (change.awaitingPartnerAcceptance && order.canRespond) ...[
                  const SizedBox(height: 10),
                  SizedBox(
                    width: double.infinity,
                    child: ElevatedButton(
                      key: Key('accept_change_${change.changeId}'),
                      onPressed: _submitting
                          ? null
                          : () => _acceptRevisedChange(change),
                      child: const Text('Accept revised quotation'),
                    ),
                  ),
                ] else if (change.isPendingPartnerAction &&
                    !change.awaitingPartnerAcceptance &&
                    order.canRespond) ...[
                  const SizedBox(height: 10),
                  SizedBox(
                    width: double.infinity,
                    child: OutlinedButton.icon(
                      key: Key('revise_change_${change.changeId}'),
                      onPressed: _submitting
                          ? null
                          : () => _reviseChange(change),
                      icon: const Icon(Icons.edit_rounded, size: 16),
                      label: const Text('Submit revised quotation'),
                    ),
                  ),
                ],
              ],
            ),
          );
        }).toList(),
      ),
    );
  }

  Widget _quoteItemsTable(List<WorkOrderQuoteItemModel> items, double? total) {
    final computed = total ?? items.fold<double>(0, (s, i) => s + i.amount);
    return Column(
      children: [
        ...items.map(
          (item) => Padding(
            padding: const EdgeInsets.only(bottom: 4),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    '${item.description} (${_fmtQty(item.quantity)} ${item.unit} × ₹${item.unitRate.toStringAsFixed(0)})',
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.textPrimary,
                    ),
                  ),
                ),
                Text(
                  '₹${item.amount.toStringAsFixed(0)}',
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: AppColors.textPrimary,
                  ),
                ),
              ],
            ),
          ),
        ),
        const Divider(color: AppColors.glassBorder, height: 16),
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            const Text(
              'Quotation total',
              style: TextStyle(
                fontSize: 12.5,
                fontWeight: FontWeight.w600,
                color: AppColors.textSecondary,
              ),
            ),
            Text(
              '₹${computed.toStringAsFixed(0)}',
              style: const TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.w700,
                color: AppColors.primary,
              ),
            ),
          ],
        ),
      ],
    );
  }

  Widget _buildSubmittedQuoteCard(WorkOrderModel order) {
    return _sectionCard(
      title: 'Submitted quotation',
      icon: Icons.receipt_long_outlined,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _quoteItemsTable(order.quoteItems, order.quoteTotal),
          if (order.quoteNotes != null && order.quoteNotes!.trim().isNotEmpty) ...[
            const SizedBox(height: 6),
            Text(
              'Notes: ${order.quoteNotes}',
              style: const TextStyle(
                fontSize: 12,
                color: AppColors.textSecondary,
              ),
            ),
          ],
        ],
      ),
    );
  }

  String _fmtQty(double qty) {
    return qty == qty.roundToDouble()
        ? qty.toStringAsFixed(0)
        : qty.toString();
  }

  Widget _buildQuoteSection(WorkOrderModel order) {
    final total = _quoteDrafts.fold<double>(0, (sum, d) => sum + d.amount);
    return _sectionCard(
      title: 'Your quotation',
      icon: Icons.request_quote_outlined,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (order.quoteItems.isNotEmpty) ...[
            const Text(
              'Current quote on file',
              style: TextStyle(
                fontSize: 11.5,
                fontWeight: FontWeight.w600,
                color: AppColors.textSecondary,
              ),
            ),
            const SizedBox(height: 6),
            _quoteItemsTable(order.quoteItems, order.quoteTotal),
            const Divider(color: AppColors.glassBorder, height: 20),
          ],
          const Text(
            'Itemised quotation',
            style: TextStyle(
              fontSize: 11.5,
              fontWeight: FontWeight.w600,
              color: AppColors.textSecondary,
            ),
          ),
          const SizedBox(height: 8),
          ...List.generate(_quoteDrafts.length, (index) {
            final draft = _quoteDrafts[index];
            return Container(
              key: Key('quote_item_$index'),
              margin: const EdgeInsets.only(bottom: 10),
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: AppColors.surfaceLighter,
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: AppColors.glassBorder),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          'Item ${index + 1}',
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: AppColors.textSecondary,
                          ),
                        ),
                      ),
                      Text(
                        '₹${draft.amount.toStringAsFixed(0)}',
                        style: const TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w700,
                          color: AppColors.primary,
                        ),
                      ),
                      if (_quoteDrafts.length > 1)
                        IconButton(
                          key: Key('quote_remove_$index'),
                          tooltip: 'Remove item',
                          visualDensity: VisualDensity.compact,
                          icon: const Icon(
                            Icons.close_rounded,
                            size: 18,
                            color: AppColors.textSecondary,
                          ),
                          onPressed: _submitting
                              ? null
                              : () => setState(() {
                                  _quoteDrafts.removeAt(index).dispose();
                                }),
                        ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  TextField(
                    key: Key('quote_desc_$index'),
                    controller: draft.descriptionCtrl,
                    onChanged: (_) => setState(() {}),
                    style: const TextStyle(
                      color: AppColors.textPrimary,
                      fontSize: 13,
                    ),
                    decoration: const InputDecoration(
                      labelText: 'Description',
                      hintText: 'e.g. Stage lighting package',
                      isDense: true,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Expanded(
                        flex: 2,
                        child: TextField(
                          key: Key('quote_qty_$index'),
                          controller: draft.quantityCtrl,
                          onChanged: (_) => setState(() {}),
                          keyboardType: const TextInputType.numberWithOptions(
                            decimal: true,
                          ),
                          style: const TextStyle(
                            color: AppColors.textPrimary,
                            fontSize: 13,
                          ),
                          decoration: const InputDecoration(
                            labelText: 'Qty',
                            isDense: true,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        flex: 2,
                        child: TextField(
                          key: Key('quote_unit_$index'),
                          controller: draft.unitCtrl,
                          onChanged: (_) => setState(() {}),
                          style: const TextStyle(
                            color: AppColors.textPrimary,
                            fontSize: 13,
                          ),
                          decoration: const InputDecoration(
                            labelText: 'Unit',
                            isDense: true,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        flex: 3,
                        child: TextField(
                          key: Key('quote_rate_$index'),
                          controller: draft.rateCtrl,
                          onChanged: (_) => setState(() {}),
                          keyboardType: const TextInputType.numberWithOptions(
                            decimal: true,
                          ),
                          style: const TextStyle(
                            color: AppColors.textPrimary,
                            fontSize: 13,
                          ),
                          decoration: const InputDecoration(
                            labelText: 'Rate (₹)',
                            isDense: true,
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            );
          }),
          OutlinedButton.icon(
            key: const Key('quote_add_item_button'),
            onPressed: _submitting
                ? null
                : () => setState(() => _quoteDrafts.add(_QuoteDraftItem())),
            icon: const Icon(Icons.add_rounded, size: 16),
            label: const Text('Add line item'),
          ),
          const SizedBox(height: 10),
          TextField(
            key: const Key('quote_notes_field'),
            controller: _quoteNotesCtrl,
            maxLines: 2,
            style: const TextStyle(color: AppColors.textPrimary, fontSize: 13),
            decoration: const InputDecoration(
              labelText: 'Notes (optional)',
              hintText: 'Inclusions, exclusions or assumptions',
            ),
          ),
          const SizedBox(height: 10),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text(
                'Quotation total',
                style: TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                  color: AppColors.textSecondary,
                ),
              ),
              Text(
                '₹${total.toStringAsFixed(0)}',
                key: const Key('quote_total_text'),
                style: const TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w700,
                  color: AppColors.primary,
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          SizedBox(
            width: double.infinity,
            child: OutlinedButton.icon(
              key: const Key('submit_quote_button'),
              onPressed: _submitting
                  ? null
                  : () => _submitQuote(acceptAfter: false),
              icon: const Icon(Icons.send_rounded, size: 16),
              label: const Text('Submit quotation'),
            ),
          ),
          const SizedBox(height: 8),
          SizedBox(
            width: double.infinity,
            child: ElevatedButton.icon(
              key: const Key('accept_work_order_button'),
              onPressed: _submitting
                  ? null
                  : () => _submitQuote(acceptAfter: true),
              icon: const Icon(Icons.check_circle_outline_rounded, size: 18),
              label: const Text('Submit quotation & accept'),
            ),
          ),
          if (order.quoteItems.isNotEmpty) ...[
            const SizedBox(height: 8),
            SizedBox(
              width: double.infinity,
              child: TextButton(
                key: const Key('accept_existing_quote_button'),
                onPressed: _submitting ? null : _acceptOrder,
                child: const Text('Accept existing quotation'),
              ),
            ),
          ],
          const SizedBox(height: 8),
          SizedBox(
            width: double.infinity,
            child: TextButton.icon(
              key: const Key('decline_work_order_button'),
              onPressed: _submitting ? null : _declineOrder,
              icon: const Icon(Icons.close_rounded, size: 16),
              label: const Text('Decline work order'),
              style: TextButton.styleFrom(foregroundColor: AppColors.error),
            ),
          ),
        ],
      ),
    );
  }
}

class _DeclineReasonDialog extends StatefulWidget {
  const _DeclineReasonDialog();

  @override
  State<_DeclineReasonDialog> createState() => _DeclineReasonDialogState();
}

class _DeclineReasonDialogState extends State<_DeclineReasonDialog> {
  final _reasonCtrl = TextEditingController();
  String? _errorText;

  @override
  void dispose() {
    _reasonCtrl.dispose();
    super.dispose();
  }

  void _submit() {
    final reason = _reasonCtrl.text.trim();
    if (reason.isEmpty) {
      setState(() => _errorText = 'Please enter a reason to decline.');
      return;
    }
    Navigator.of(context).pop(reason);
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Decline work order'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Tell Eventalogy why you cannot take this work order.',
            style: TextStyle(color: AppColors.textSecondary, fontSize: 13),
          ),
          const SizedBox(height: 10),
          TextField(
            key: const Key('decline_reason_field'),
            controller: _reasonCtrl,
            maxLines: 3,
            style: const TextStyle(color: AppColors.textPrimary),
            decoration: InputDecoration(
              hintText: 'Reason for declining',
              errorText: _errorText,
            ),
          ),
        ],
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(context).pop(null),
          child: const Text('Cancel'),
        ),
        ElevatedButton(
          key: const Key('confirm_decline_button'),
          style: ElevatedButton.styleFrom(
            backgroundColor: AppColors.error,
            foregroundColor: Colors.black,
          ),
          onPressed: _submit,
          child: const Text('Decline'),
        ),
      ],
    );
  }
}

class _QuoteDraftItem {
  final TextEditingController descriptionCtrl;
  final TextEditingController quantityCtrl;
  final TextEditingController unitCtrl;
  final TextEditingController rateCtrl;

  _QuoteDraftItem({
    String description = '',
    String quantity = '1',
    String unit = 'unit',
    String rate = '',
  }) : descriptionCtrl = TextEditingController(text: description),
       quantityCtrl = TextEditingController(text: quantity),
       unitCtrl = TextEditingController(text: unit),
       rateCtrl = TextEditingController(text: rate);

  factory _QuoteDraftItem.fromItem(WorkOrderQuoteItemModel item) {
    final qty = item.quantity == item.quantity.roundToDouble()
        ? item.quantity.toStringAsFixed(0)
        : item.quantity.toString();
    final rate = item.unitRate == item.unitRate.roundToDouble()
        ? item.unitRate.toStringAsFixed(0)
        : item.unitRate.toString();
    return _QuoteDraftItem(
      description: item.description,
      quantity: qty,
      unit: item.unit,
      rate: rate,
    );
  }

  double get _qty => double.tryParse(quantityCtrl.text.trim()) ?? 0;
  double get _rate => double.tryParse(rateCtrl.text.trim()) ?? 0;
  double get amount => _qty * _rate;

  WorkOrderQuoteItemModel toItem() {
    return WorkOrderQuoteItemModel(
      description: descriptionCtrl.text.trim(),
      quantity: _qty,
      unit: unitCtrl.text.trim().isEmpty ? 'unit' : unitCtrl.text.trim(),
      unitRate: _rate,
    );
  }

  void dispose() {
    descriptionCtrl.dispose();
    quantityCtrl.dispose();
    unitCtrl.dispose();
    rateCtrl.dispose();
  }
}

class _QuoteDraftResult {
  final List<WorkOrderQuoteItemModel> items;
  final double total;
  final String? notes;

  const _QuoteDraftResult({
    required this.items,
    required this.total,
    this.notes,
  });
}

class _ReviseQuoteDialog extends StatefulWidget {
  final String title;
  final List<WorkOrderQuoteItemModel> initialItems;
  final String initialNotes;

  const _ReviseQuoteDialog({
    required this.title,
    required this.initialItems,
    this.initialNotes = '',
  });

  @override
  State<_ReviseQuoteDialog> createState() => _ReviseQuoteDialogState();
}

class _ReviseQuoteDialogState extends State<_ReviseQuoteDialog> {
  final List<_QuoteDraftItem> _items = [];
  final _notesCtrl = TextEditingController();
  String? _error;

  @override
  void initState() {
    super.initState();
    if (widget.initialItems.isEmpty) {
      _items.add(_QuoteDraftItem());
    } else {
      _items.addAll(
        widget.initialItems.map(_QuoteDraftItem.fromItem),
      );
    }
    _notesCtrl.text = widget.initialNotes;
  }

  @override
  void dispose() {
    for (final item in _items) {
      item.dispose();
    }
    _notesCtrl.dispose();
    super.dispose();
  }

  void _submit() {
    final items = _items
        .map((d) => d.toItem())
        .where((i) => i.description.isNotEmpty || i.amount > 0)
        .toList();
    if (items.isEmpty) {
      setState(() => _error = 'Add at least one revised quotation line.');
      return;
    }
    if (items.any((i) => i.quantity <= 0)) {
      setState(() => _error = 'Quantity must be greater than 0.');
      return;
    }
    final total = items.fold<double>(0, (s, i) => s + i.amount);
    Navigator.of(context).pop(
      _QuoteDraftResult(
        items: items,
        total: total,
        notes: _notesCtrl.text.trim().isEmpty ? null : _notesCtrl.text.trim(),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final total = _items.fold<double>(0, (s, d) => s + d.amount);
    return Dialog(
      backgroundColor: AppColors.surface,
      insetPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 24),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 640, maxHeight: 720),
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 14, 8, 8),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      widget.title,
                      style: const TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textPrimary,
                      ),
                    ),
                  ),
                  IconButton(
                    tooltip: 'Close',
                    icon: const Icon(
                      Icons.close_rounded,
                      color: AppColors.textSecondary,
                    ),
                    onPressed: () => Navigator.of(context).pop(),
                  ),
                ],
              ),
            ),
            const Divider(height: 1, color: AppColors.glassBorder),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  if (_error != null) ...[
                    Container(
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: AppColors.error.withValues(alpha: 0.12),
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(
                          color: AppColors.error.withValues(alpha: 0.4),
                        ),
                      ),
                      child: Text(
                        _error!,
                        style: const TextStyle(
                          color: AppColors.error,
                          fontSize: 12.5,
                        ),
                      ),
                    ),
                    const SizedBox(height: 10),
                  ],
                  ...List.generate(_items.length, (index) {
                    final item = _items[index];
                    return Container(
                      margin: const EdgeInsets.only(bottom: 10),
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: AppColors.surfaceLighter,
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(color: AppColors.glassBorder),
                      ),
                      child: Column(
                        children: [
                          Row(
                            children: [
                              Expanded(
                                child: Text(
                                  'Revised item ${index + 1}',
                                  style: const TextStyle(
                                    fontSize: 12,
                                    fontWeight: FontWeight.w600,
                                    color: AppColors.textSecondary,
                                  ),
                                ),
                              ),
                              Text(
                                '₹${item.amount.toStringAsFixed(0)}',
                                style: const TextStyle(
                                  fontSize: 12.5,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.primary,
                                ),
                              ),
                              if (_items.length > 1)
                                IconButton(
                                  visualDensity: VisualDensity.compact,
                                  icon: const Icon(
                                    Icons.close_rounded,
                                    size: 18,
                                    color: AppColors.textSecondary,
                                  ),
                                  onPressed: () => setState(() {
                                    _items.removeAt(index).dispose();
                                  }),
                                ),
                            ],
                          ),
                          TextField(
                            key: Key('revise_desc_$index'),
                            controller: item.descriptionCtrl,
                            onChanged: (_) => setState(() {}),
                            style: const TextStyle(
                              color: AppColors.textPrimary,
                              fontSize: 13,
                            ),
                            decoration: const InputDecoration(
                              labelText: 'Description',
                              isDense: true,
                            ),
                          ),
                          const SizedBox(height: 8),
                          Row(
                            children: [
                              Expanded(
                                child: TextField(
                                  key: Key('revise_qty_$index'),
                                  controller: item.quantityCtrl,
                                  onChanged: (_) => setState(() {}),
                                  keyboardType:
                                      const TextInputType.numberWithOptions(
                                        decimal: true,
                                      ),
                                  style: const TextStyle(
                                    color: AppColors.textPrimary,
                                    fontSize: 13,
                                  ),
                                  decoration: const InputDecoration(
                                    labelText: 'Qty',
                                    isDense: true,
                                  ),
                                ),
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: TextField(
                                  key: Key('revise_unit_$index'),
                                  controller: item.unitCtrl,
                                  onChanged: (_) => setState(() {}),
                                  style: const TextStyle(
                                    color: AppColors.textPrimary,
                                    fontSize: 13,
                                  ),
                                  decoration: const InputDecoration(
                                    labelText: 'Unit',
                                    isDense: true,
                                  ),
                                ),
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: TextField(
                                  key: Key('revise_rate_$index'),
                                  controller: item.rateCtrl,
                                  onChanged: (_) => setState(() {}),
                                  keyboardType:
                                      const TextInputType.numberWithOptions(
                                        decimal: true,
                                      ),
                                  style: const TextStyle(
                                    color: AppColors.textPrimary,
                                    fontSize: 13,
                                  ),
                                  decoration: const InputDecoration(
                                    labelText: 'Rate (₹)',
                                    isDense: true,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    );
                  }),
                  OutlinedButton.icon(
                    key: const Key('revise_add_item_button'),
                    onPressed: () => setState(() => _items.add(_QuoteDraftItem())),
                    icon: const Icon(Icons.add_rounded, size: 16),
                    label: const Text('Add line item'),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    key: const Key('revise_notes_field'),
                    controller: _notesCtrl,
                    maxLines: 2,
                    style: const TextStyle(
                      color: AppColors.textPrimary,
                      fontSize: 13,
                    ),
                    decoration: const InputDecoration(
                      labelText: 'Notes (optional)',
                    ),
                  ),
                ],
              ),
            ),
            const Divider(height: 1, color: AppColors.glassBorder),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 10, 16, 14),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Text(
                          'Revised total',
                          style: TextStyle(
                            fontSize: 11.5,
                            color: AppColors.textSecondary,
                          ),
                        ),
                        Text(
                          '₹${total.toStringAsFixed(0)}',
                          style: const TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w700,
                            color: AppColors.primary,
                          ),
                        ),
                      ],
                    ),
                  ),
                  OutlinedButton(
                    onPressed: () => Navigator.of(context).pop(),
                    child: const Text('Cancel'),
                  ),
                  const SizedBox(width: 8),
                  ElevatedButton(
                    key: const Key('submit_revised_quote_button'),
                    onPressed: _submit,
                    child: const Text('Send revised quote'),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
