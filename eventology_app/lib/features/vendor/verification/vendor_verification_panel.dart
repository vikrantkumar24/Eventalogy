import 'dart:async';

import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../../../core/theme/app_colors.dart';
import '../../../models/vendor_verification_model.dart';
import '../../../services/vendor_verification_api_service.dart';

/// Vendor-facing 24-hour verification / work-order requests panel.
///
/// Shows pending requests with a live expiry countdown, lets the vendor
/// verify or deny (with note/reason), and shows when backup vendors are being
/// suggested to the organizer after a deny/expiry.
class VendorVerificationPanel extends StatefulWidget {
  final String vendorId;
  final VendorVerificationApiService? apiService;
  final DateTime Function()? clock;
  final Duration countdownTick;

  const VendorVerificationPanel({
    super.key,
    required this.vendorId,
    this.apiService,
    this.clock,
    this.countdownTick = const Duration(seconds: 1),
  });

  @override
  State<VendorVerificationPanel> createState() =>
      VendorVerificationPanelState();
}

class VendorVerificationPanelState extends State<VendorVerificationPanel> {
  late final VendorVerificationApiService _apiService;
  List<VendorVerificationRequestModel> _requests = [];
  bool _isLoading = true;
  String? _errorMessage;
  String? _processingId;
  Timer? _ticker;
  final Set<String> _autoRefreshTriggered = {};

  static final DateFormat _dateTimeFormat = DateFormat('dd MMM yyyy, hh:mm a');

  DateTime _now() => widget.clock?.call() ?? DateTime.now();

  @override
  void initState() {
    super.initState();
    _apiService = widget.apiService ?? VendorVerificationApiService();
    if (widget.countdownTick > Duration.zero) {
      _ticker = Timer.periodic(widget.countdownTick, (_) => _onTick());
    }
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _load();
    });
  }

  @override
  void dispose() {
    _ticker?.cancel();
    super.dispose();
  }

  /// Public refresh hook used by the parent screen refresh button.
  Future<void> refresh() => _load();

  void _onTick() {
    if (!mounted) return;
    setState(() {});
    final now = _now();
    final newlyExpired = _requests.where((request) {
      return request.isExpiredAt(now) &&
          !_autoRefreshTriggered.contains(request.requestId);
    }).toList();
    if (newlyExpired.isEmpty || _isLoading) return;
    for (final request in newlyExpired) {
      _autoRefreshTriggered.add(request.requestId);
    }
    _load(silent: true);
  }

  Future<void> _load({bool silent = false}) async {
    if (widget.vendorId.trim().isEmpty) {
      if (mounted) {
        setState(() {
          _isLoading = false;
          _errorMessage = 'Vendor profile is not linked yet.';
        });
      }
      return;
    }
    if (!silent) {
      setState(() {
        _isLoading = true;
        _errorMessage = null;
      });
    }
    try {
      final requests = await _apiService.fetchVendorVerifications(
        widget.vendorId.trim(),
      );
      if (!mounted) return;
      setState(() {
        _requests = requests;
        _isLoading = false;
        _errorMessage = null;
      });
    } catch (err) {
      if (!mounted) return;
      setState(() {
        _isLoading = false;
        if (_requests.isEmpty || !silent) {
          _errorMessage = err.toString().replaceAll('Exception: ', '');
        }
      });
    }
  }

  void _replaceRequest(VendorVerificationRequestModel updated) {
    final idx = _requests.indexWhere((r) => r.requestId == updated.requestId);
    setState(() {
      if (idx != -1) {
        _requests[idx] = updated;
      } else {
        _requests.insert(0, updated);
      }
    });
  }

  Future<void> _handleVerify(VendorVerificationRequestModel request) async {
    final note = await _showVerifyDialog(request);
    if (note == null || !mounted) return;
    setState(() => _processingId = request.requestId);
    try {
      final updated = await _apiService.verifyRequest(
        request.requestId,
        note: note,
      );
      if (!mounted) return;
      _replaceRequest(updated);
      setState(() => _processingId = null);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          backgroundColor: AppColors.success,
          content: Text('Verification confirmed.'),
        ),
      );
    } catch (err) {
      if (!mounted) return;
      setState(() => _processingId = null);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            err.toString().replaceAll('Exception: ', ''),
          ),
        ),
      );
    }
  }

  Future<void> _handleDeny(VendorVerificationRequestModel request) async {
    final reason = await _showDenyDialog(request);
    if (reason == null || !mounted) return;
    setState(() => _processingId = request.requestId);
    try {
      final updated = await _apiService.denyRequest(
        request.requestId,
        reason: reason,
      );
      if (!mounted) return;
      _replaceRequest(updated);
      setState(() => _processingId = null);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Request denied. Backup vendors are being suggested to the organizer.',
          ),
        ),
      );
    } catch (err) {
      if (!mounted) return;
      setState(() => _processingId = null);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            err.toString().replaceAll('Exception: ', ''),
          ),
        ),
      );
    }
  }

  Future<String?> _showVerifyDialog(
    VendorVerificationRequestModel request,
  ) {
    return showDialog<String>(
      context: context,
      builder: (ctx) => _VerifyNoteDialog(category: request.category),
    );
  }

  Future<String?> _showDenyDialog(
    VendorVerificationRequestModel request,
  ) {
    return showDialog<String>(
      context: context,
      builder: (ctx) => const _DenyReasonDialog(),
    );
  }

  String _formatRemaining(Duration remaining) {
    if (remaining <= Duration.zero) return 'Expired';
    final hours = remaining.inHours;
    final minutes = remaining.inMinutes % 60;
    final seconds = remaining.inSeconds % 60;
    return '${hours}h ${minutes}m ${seconds}s left';
  }

  String _formatDateTime(DateTime? value) {
    if (value == null) return 'Unknown';
    return _dateTimeFormat.format(value.toLocal());
  }

  Color _statusColor(VendorVerificationRequestModel request) {
    if (request.isVerified) return AppColors.success;
    if (request.isDenied) return AppColors.error;
    if (request.isExpired) return AppColors.textSecondary;
    return AppColors.warning;
  }

  @override
  Widget build(BuildContext context) {
    final isDesktop = MediaQuery.of(context).size.width >= 960;
    return RefreshIndicator(
      color: AppColors.primary,
      backgroundColor: AppColors.surface,
      onRefresh: _load,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: EdgeInsets.fromLTRB(
          isDesktop ? 28 : 16,
          isDesktop ? 20 : 16,
          isDesktop ? 28 : 16,
          40,
        ),
        children: [
          _buildHeader(),
          const SizedBox(height: 14),
          if (_isLoading && _requests.isEmpty)
            _buildLoadingState()
          else if (_errorMessage != null && _requests.isEmpty)
            _buildErrorState()
          else if (_requests.isEmpty)
            _buildEmptyState()
          else
            ..._requests.map(_buildRequestCard),
        ],
      ),
    );
  }

  Widget _buildHeader() {
    final pending = _requests.where((r) => r.isPending).length;
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Verification requests',
                style: TextStyle(
                  color: AppColors.textPrimary,
                  fontSize: 15,
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                pending > 0
                    ? '$pending pending request${pending == 1 ? '' : 's'} • respond before the 24-hour expiry'
                    : '24-hour verification and work-order requests addressed to your business.',
                style: const TextStyle(
                  color: AppColors.textSecondary,
                  fontSize: 12.5,
                  height: 1.4,
                ),
              ),
            ],
          ),
        ),
        IconButton(
          key: const Key('vendor_verification_refresh_button'),
          icon: const Icon(Icons.refresh_rounded, color: AppColors.textPrimary),
          tooltip: 'Refresh verification requests',
          onPressed: () => _load(),
        ),
      ],
    );
  }

  Widget _buildLoadingState() {
    return const Padding(
      padding: EdgeInsets.symmetric(vertical: 40),
      child: Center(
        child: CircularProgressIndicator(color: AppColors.primary),
      ),
    );
  }

  Widget _buildErrorState() {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.glassBorder),
      ),
      child: Column(
        children: [
          const Icon(
            Icons.cloud_off_rounded,
            color: AppColors.textSecondary,
            size: 30,
          ),
          const SizedBox(height: 10),
          const Text(
            "Couldn't load verification requests",
            style: TextStyle(
              color: AppColors.textPrimary,
              fontSize: 14,
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            _errorMessage ?? 'Check your connection and try again.',
            textAlign: TextAlign.center,
            style: const TextStyle(
              color: AppColors.textSecondary,
              fontSize: 12.5,
            ),
          ),
          const SizedBox(height: 12),
          ElevatedButton.icon(
            onPressed: () => _load(),
            icon: const Icon(Icons.refresh_rounded, size: 16),
            label: const Text('Try again'),
          ),
        ],
      ),
    );
  }

  Widget _buildEmptyState() {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(vertical: 34, horizontal: 20),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.glassBorder),
      ),
      child: const Column(
        children: [
          Icon(
            Icons.verified_user_outlined,
            color: AppColors.textSecondary,
            size: 32,
          ),
          SizedBox(height: 10),
          Text(
            'No verification requests yet',
            style: TextStyle(
              color: AppColors.textPrimary,
              fontSize: 14,
              fontWeight: FontWeight.w600,
            ),
          ),
          SizedBox(height: 4),
          Text(
            'When an organizer requests verification or sends a work order to your business, it will appear here with a 24-hour countdown.',
            textAlign: TextAlign.center,
            style: TextStyle(
              color: AppColors.textSecondary,
              fontSize: 12.5,
              height: 1.4,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildRequestCard(VendorVerificationRequestModel request) {
    final now = _now();
    final statusColor = _statusColor(request);
    final isPending = request.isPending;
    final effectivelyExpired = request.isExpiredAt(now);
    final isProcessing = _processingId == request.requestId;

    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: isPending
              ? statusColor.withValues(alpha: 0.4)
              : AppColors.glassBorder,
        ),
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
                      request.category?.isNotEmpty == true
                          ? '${request.category} verification request'
                          : 'Vendor verification request',
                      style: const TextStyle(
                        color: AppColors.textPrimary,
                        fontSize: 14.5,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    if (request.vendorName?.isNotEmpty == true) ...[
                      const SizedBox(height: 2),
                      Text(
                        request.vendorName!,
                        style: const TextStyle(
                          color: AppColors.textSecondary,
                          fontSize: 12.5,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              const SizedBox(width: 8),
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 9,
                  vertical: 4,
                ),
                decoration: BoxDecoration(
                  color: statusColor.withValues(alpha: 0.14),
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: statusColor.withValues(alpha: 0.4)),
                ),
                child: Text(
                  effectivelyExpired && isPending
                      ? 'EXPIRING'
                      : request.statusLabel,
                  style: TextStyle(
                    color: statusColor,
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0.4,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            runSpacing: 6,
            children: [
              if (request.preferredByUser)
                _buildMetaChip(Icons.star_outline_rounded, 'Preferred by organizer'),
              if (request.city?.isNotEmpty == true)
                _buildMetaChip(Icons.location_on_outlined, request.city!),
              if (request.eventId?.isNotEmpty == true)
                _buildMetaChip(Icons.event_outlined, 'Event ${request.eventId}'),
              if (request.workflowId?.isNotEmpty == true)
                _buildMetaChip(
                  Icons.account_tree_outlined,
                  'Workflow ${request.workflowId}',
                ),
              if (request.packageId?.isNotEmpty == true)
                _buildMetaChip(
                  Icons.inventory_2_outlined,
                  'Package ${request.packageId}',
                ),
            ],
          ),
          if (isPending) ...[
            const SizedBox(height: 12),
            Container(
              key: ValueKey('verification_expiry_${request.requestId}'),
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
              decoration: BoxDecoration(
                color: (effectivelyExpired ? AppColors.error : AppColors.warning)
                    .withValues(alpha: 0.1),
                borderRadius: BorderRadius.circular(9),
              ),
              child: Row(
                children: [
                  Icon(
                    effectivelyExpired
                        ? Icons.timer_off_outlined
                        : Icons.timer_outlined,
                    size: 16,
                    color: effectivelyExpired
                        ? AppColors.error
                        : AppColors.warning,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      effectivelyExpired
                          ? '24-hour window ended${request.expiresAt != null ? ' (${_formatDateTime(request.expiresAt)})' : ''}. Refresh to update status.'
                          : 'Expires ${_formatDateTime(request.expiresAt)} • ${_formatRemaining(request.remainingAt(now))}',
                      style: TextStyle(
                        color: effectivelyExpired
                            ? AppColors.error
                            : AppColors.warning,
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: ElevatedButton.icon(
                    key: Key('verification_verify_${request.requestId}'),
                    onPressed: isProcessing
                        ? null
                        : () => _handleVerify(request),
                    icon: isProcessing
                        ? const SizedBox(
                            width: 14,
                            height: 14,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              color: Colors.black,
                            ),
                          )
                        : const Icon(Icons.check_circle_outline, size: 17),
                    label: const Text('Verify'),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.success,
                      foregroundColor: Colors.black,
                      minimumSize: const Size(0, 42),
                    ),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: OutlinedButton.icon(
                    key: Key('verification_deny_${request.requestId}'),
                    onPressed: isProcessing
                        ? null
                        : () => _handleDeny(request),
                    icon: const Icon(Icons.block_outlined, size: 17),
                    label: const Text('Deny'),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppColors.error,
                      side: BorderSide(
                        color: AppColors.error.withValues(alpha: 0.5),
                      ),
                      minimumSize: const Size(0, 42),
                    ),
                  ),
                ),
              ],
            ),
          ] else ...[
            const SizedBox(height: 12),
            Text(
              request.decidedAt != null
                  ? '${request.statusLabel} on ${_formatDateTime(request.decidedAt)}'
                  : request.statusLabel,
              style: TextStyle(
                color: statusColor,
                fontSize: 12.5,
                fontWeight: FontWeight.w700,
              ),
            ),
            if (request.decisionNote?.isNotEmpty == true) ...[
              const SizedBox(height: 4),
              Text(
                'Note: ${request.decisionNote}',
                style: const TextStyle(
                  color: AppColors.textPrimary,
                  fontSize: 12.5,
                ),
              ),
            ],
            if (request.denyReason?.isNotEmpty == true) ...[
              const SizedBox(height: 4),
              Text(
                'Reason: ${request.denyReason}',
                style: const TextStyle(
                  color: AppColors.error,
                  fontSize: 12.5,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
          ],
          if (request.isDenied || request.isExpired) ...[
            const SizedBox(height: 12),
            _buildBackupNotice(request),
          ],
        ],
      ),
    );
  }

  Widget _buildMetaChip(IconData icon, String label) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: AppColors.surfaceLighter,
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: AppColors.glassBorder),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 13, color: AppColors.textSecondary),
          const SizedBox(width: 5),
          Text(
            label,
            style: const TextStyle(
              color: AppColors.textSecondary,
              fontSize: 11.5,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildBackupNotice(VendorVerificationRequestModel request) {
    // Dialog widgets own their text controllers so pop animations stay safe.
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(11),
      decoration: BoxDecoration(
        color: AppColors.primary.withValues(alpha: 0.08),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: AppColors.primary.withValues(alpha: 0.3)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Row(
            children: [
              Icon(Icons.swap_horiz_rounded, size: 16, color: AppColors.primary),
              SizedBox(width: 7),
              Expanded(
                child: Text(
                  'Backup vendors are being suggested to the organizer.',
                  style: TextStyle(
                    color: AppColors.primary,
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
            ],
          ),
          if (request.backupRecommendations.isNotEmpty) ...[
            const SizedBox(height: 7),
            ...request.backupRecommendations.map((backup) {
              final parts = <String>[
                backup.name,
                if (backup.rating != null) '★ ${backup.rating!.toStringAsFixed(1)}',
                if (backup.category?.isNotEmpty == true) backup.category!,
              ];
              return Padding(
                padding: const EdgeInsets.only(top: 3),
                child: Text(
                  '• ${parts.join(' • ')}',
                  style: const TextStyle(
                    color: AppColors.textSecondary,
                    fontSize: 12,
                  ),
                ),
              );
            }),
          ],
        ],
      ),
    );
  }
}

class _VerifyNoteDialog extends StatefulWidget {
  final String? category;
  const _VerifyNoteDialog({this.category});

  @override
  State<_VerifyNoteDialog> createState() => _VerifyNoteDialogState();
}

class _VerifyNoteDialogState extends State<_VerifyNoteDialog> {
  final TextEditingController _controller = TextEditingController();

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      backgroundColor: AppColors.surface,
      title: const Text('Verify request'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            widget.category?.isNotEmpty == true
                ? 'Confirm you can fulfil this ${widget.category} request?'
                : 'Confirm this verification request?',
            style: const TextStyle(
              color: AppColors.textSecondary,
              fontSize: 13,
            ),
          ),
          const SizedBox(height: 12),
          TextField(
            key: const Key('verification_verify_note_input'),
            controller: _controller,
            maxLines: 2,
            style: const TextStyle(color: AppColors.textPrimary),
            decoration: const InputDecoration(
              labelText: 'Note (optional)',
              hintText: 'Availability, confirmation details...',
              border: OutlineInputBorder(),
            ),
          ),
        ],
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: const Text('Cancel'),
        ),
        ElevatedButton(
          key: const Key('verification_verify_confirm_button'),
          style: ElevatedButton.styleFrom(
            backgroundColor: AppColors.success,
            foregroundColor: Colors.black,
          ),
          onPressed: () => Navigator.of(context).pop(_controller.text.trim()),
          child: const Text('Verify'),
        ),
      ],
    );
  }
}

class _DenyReasonDialog extends StatefulWidget {
  const _DenyReasonDialog();

  @override
  State<_DenyReasonDialog> createState() => _DenyReasonDialogState();
}

class _DenyReasonDialogState extends State<_DenyReasonDialog> {
  final TextEditingController _controller = TextEditingController();
  String? _errorText;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _submit() {
    final reason = _controller.text.trim();
    if (reason.isEmpty) {
      setState(() {
        _errorText = 'Please enter a reason for denying.';
      });
      return;
    }
    Navigator.of(context).pop(reason);
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      backgroundColor: AppColors.surface,
      title: const Text('Deny request'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Tell the organizer why you cannot take this request. Backup vendors will be suggested to them automatically.',
            style: TextStyle(
              color: AppColors.textSecondary,
              fontSize: 13,
            ),
          ),
          const SizedBox(height: 12),
          TextField(
            key: const Key('verification_deny_reason_input'),
            controller: _controller,
            maxLines: 3,
            style: const TextStyle(color: AppColors.textPrimary),
            decoration: InputDecoration(
              labelText: 'Reason (required)',
              hintText: 'e.g. Not available on event date',
              errorText: _errorText,
              border: const OutlineInputBorder(),
            ),
          ),
        ],
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: const Text('Cancel'),
        ),
        ElevatedButton(
          key: const Key('verification_deny_confirm_button'),
          style: ElevatedButton.styleFrom(
            backgroundColor: AppColors.error,
            foregroundColor: Colors.black,
          ),
          onPressed: _submit,
          child: const Text('Deny request'),
        ),
      ],
    );
  }
}
