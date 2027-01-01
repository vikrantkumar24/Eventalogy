import 'package:flutter/material.dart';

import '../../core/theme/app_colors.dart';
import '../../models/partner_admin_models.dart';
import '../../models/partner_inventory_model.dart';
import '../../services/admin_partner_api_service.dart';

/// Admin console tab: partner applications submitted for verification.
/// Lists `/api/admin/partners?status=submitted` and opens a detail view with
/// uploaded documents, inventory and DigiLocker status, with approve / reject.
class AdminPartnerApprovalsTab extends StatefulWidget {
  final AdminPartnerApiService? api;

  const AdminPartnerApprovalsTab({super.key, this.api});

  @override
  State<AdminPartnerApprovalsTab> createState() =>
      _AdminPartnerApprovalsTabState();
}

class _AdminPartnerApprovalsTabState extends State<AdminPartnerApprovalsTab> {
  late final AdminPartnerApiService _api;

  List<PartnerApplicationAdminModel> _partners = [];
  bool _loading = true;
  String? _error;
  String _statusFilter = 'submitted';
  PartnerApplicationAdminModel? _selected;
  bool _detailLoading = false;
  bool _actionInProgress = false;

  static const _filters = [
    ('submitted', 'Submitted'),
    ('under_review', 'Under review'),
    ('approved', 'Approved'),
    ('rejected', 'Rejected'),
    ('all', 'All'),
  ];

  @override
  void initState() {
    super.initState();
    _api = widget.api ?? AdminPartnerApiService();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final partners = await _api.listPartners(
        status: _statusFilter == 'all' ? null : _statusFilter,
      );
      if (!mounted) return;
      setState(() {
        _partners = partners;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = e.toString().replaceFirst('Exception: ', '');
      });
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

  Future<void> _openDetail(PartnerApplicationAdminModel item) async {
    setState(() {
      _selected = item;
      _detailLoading = true;
    });
    try {
      final fresh = await _api.getPartner(item.id);
      if (!mounted) return;
      setState(() {
        _detailLoading = false;
        if (fresh.id.isNotEmpty) _selected = fresh;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _detailLoading = false);
    }
  }

  Future<void> _approve(PartnerApplicationAdminModel item) async {
    if (_actionInProgress) return;
    setState(() => _actionInProgress = true);
    try {
      await _api.approvePartner(item.id);
      if (!mounted) return;
      setState(() {
        _actionInProgress = false;
        _selected = null;
      });
      _showMessage('Partner approved.');
      await _load();
    } catch (e) {
      if (!mounted) return;
      setState(() => _actionInProgress = false);
      _showMessage(e.toString().replaceFirst('Exception: ', ''), isError: true);
    }
  }

  Future<void> _reject(PartnerApplicationAdminModel item) async {
    if (_actionInProgress) return;
    final reason = await showDialog<String>(
      context: context,
      builder: (_) => _RejectPartnerDialog(
        businessName: item.profile.businessName,
      ),
    );
    if (reason == null) return;
    setState(() => _actionInProgress = true);
    try {
      await _api.rejectPartner(item.id, reason: reason);
      if (!mounted) return;
      setState(() {
        _actionInProgress = false;
        _selected = null;
      });
      _showMessage('Partner application rejected.');
      await _load();
    } catch (e) {
      if (!mounted) return;
      setState(() => _actionInProgress = false);
      _showMessage(e.toString().replaceFirst('Exception: ', ''), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final selected = _selected;
    if (selected != null) {
      return _buildDetail(selected);
    }
    return Column(
      children: [
        _buildFilters(),
        Expanded(child: _buildList()),
      ],
    );
  }

  Widget _buildFilters() {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
      child: Wrap(
        spacing: 8,
        runSpacing: 8,
        crossAxisAlignment: WrapCrossAlignment.center,
        children: [
          for (final filter in _filters)
            ChoiceChip(
              key: Key('partner_filter_${filter.$1}'),
              label: Text(filter.$2),
              selected: _statusFilter == filter.$1,
              onSelected: (_) {
                if (_statusFilter == filter.$1) return;
                setState(() => _statusFilter = filter.$1);
                _load();
              },
            ),
          IconButton(
            key: const Key('partner_approvals_refresh_button'),
            tooltip: 'Refresh',
            icon: const Icon(Icons.refresh_rounded, color: AppColors.primary),
            onPressed: _loading ? null : _load,
          ),
        ],
      ),
    );
  }

  Widget _buildList() {
    if (_loading) {
      return const Center(child: CircularProgressIndicator());
    }
    if (_error != null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.cloud_off_rounded, color: AppColors.error, size: 30),
              const SizedBox(height: 8),
              const Text(
                "Couldn't load partner applications",
                style: TextStyle(
                  color: AppColors.textPrimary,
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                _error!,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  color: AppColors.textSecondary,
                  fontSize: 12.5,
                ),
              ),
              const SizedBox(height: 12),
              OutlinedButton(
                key: const Key('partner_approvals_retry_button'),
                onPressed: _load,
                child: const Text('Retry'),
              ),
            ],
          ),
        ),
      );
    }
    if (_partners.isEmpty) {
      return const Center(
        child: Padding(
          padding: EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(
                Icons.fact_check_outlined,
                color: AppColors.textSecondary,
                size: 36,
              ),
              SizedBox(height: 10),
              Text(
                'No partner applications match this filter.',
                textAlign: TextAlign.center,
                style: TextStyle(color: AppColors.textSecondary, fontSize: 13),
              ),
            ],
          ),
        ),
      );
    }
    return ListView.builder(
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
      itemCount: _partners.length,
      itemBuilder: (context, index) => _buildPartnerCard(_partners[index]),
    );
  }

  Widget _buildPartnerCard(PartnerApplicationAdminModel item) {
    final p = item.profile;
    final statusColor = _statusColor(p.status);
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
          key: Key('partner_approval_card_${item.id}'),
          borderRadius: BorderRadius.circular(14),
          onTap: () => _openDetail(item),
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
                        p.businessName.isNotEmpty
                            ? p.businessName
                            : (p.fullName.isNotEmpty ? p.fullName : item.id),
                        style: const TextStyle(
                          color: AppColors.textPrimary,
                          fontSize: 14.5,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    _pill(p.statusLabel, statusColor),
                  ],
                ),
                const SizedBox(height: 4),
                Text(
                  [
                    p.partnerType == 'venue' ? 'Venue' : 'Vendor',
                    if (p.fullName.isNotEmpty) p.fullName,
                    if (p.city.isNotEmpty) p.city,
                    if (p.primaryCategoryName.isNotEmpty) p.primaryCategoryName,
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
                  children: [
                    _pill('${item.documents.length} docs', AppColors.info),
                    _pill('${item.inventory.length} inventory', AppColors.textSecondary),
                    _pill(
                      item.digiLocker.verified
                          ? 'DigiLocker verified'
                          : item.digiLocker.configured
                          ? 'DigiLocker: ${item.digiLocker.status}'
                          : 'DigiLocker not configured',
                      item.digiLocker.verified
                          ? AppColors.success
                          : AppColors.textSecondary,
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

  Widget _buildDetail(PartnerApplicationAdminModel item) {
    final p = item.profile;
    final statusColor = _statusColor(p.status);
    final canDecide = p.status != 'approved' && p.status != 'rejected';
    return Column(
      children: [
        Container(
          width: double.infinity,
          padding: const EdgeInsets.fromLTRB(12, 8, 12, 8),
          decoration: const BoxDecoration(
            color: AppColors.surface,
            border: Border(bottom: BorderSide(color: AppColors.glassBorder)),
          ),
          child: Row(
            children: [
              IconButton(
                key: const Key('partner_detail_back_button'),
                tooltip: 'Back to partner list',
                icon: const Icon(Icons.arrow_back_rounded),
                onPressed: () => setState(() => _selected = null),
              ),
              Expanded(
                child: Text(
                  p.businessName.isNotEmpty ? p.businessName : 'Partner application',
                  style: const TextStyle(
                    color: AppColors.textPrimary,
                    fontSize: 15,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              _pill(p.statusLabel, statusColor),
            ],
          ),
        ),
        if (_detailLoading)
          const LinearProgressIndicator(minHeight: 2)
        else
          const SizedBox(height: 2),
        Expanded(
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 14, 16, 32),
            children: [
              _sectionCard(
                'Applicant profile',
                Icons.person_outline_rounded,
                Column(
                  children: [
                    _row('Contact person', p.fullName),
                    _row('Partner type', p.partnerType == 'venue' ? 'Venue' : 'Vendor'),
                    _row('Entity type', p.entityType == 'company' ? 'Company' : 'Individual'),
                    _row('Email', p.email),
                    _row('Primary phone', p.primaryPhone),
                    _row('Secondary phone', p.secondaryPhone),
                    _row('Backup phone', p.backupPhone),
                    _row('WhatsApp', p.whatsapp),
                    _row('PAN', p.pan),
                    _row('GSTIN', p.gstin),
                    if (p.entityType == 'company') _row('CIN', p.cin),
                    _row(
                      'Address',
                      [p.address, p.city, p.state, p.pincode]
                          .where((e) => e.trim().isNotEmpty)
                          .join(', '),
                    ),
                    _row('Website', p.website),
                    _row(
                      'Social links',
                      p.socialLinks.entries
                          .where((e) => e.key != 'website')
                          .map((e) => '${e.key}: ${e.value}')
                          .join(', '),
                    ),
                    _row('Years of experience', '${p.yearsExperience}'),
                    _row('Primary category', p.primaryCategoryName.isNotEmpty ? p.primaryCategoryName : p.primaryCategoryId),
                    _row('Secondary categories', p.secondaryCategoryIds.join(', ')),
                    _row('Services / keywords', p.services.join(', ')),
                    _row('Service cities', p.serviceCities.join(', ')),
                    _row('Event types', p.eventTypes.join(', ')),
                    _row('Booking terms', p.bookingTerms),
                    _row('Cancellation policy', p.cancellationPolicy),
                    if (p.uid.isNotEmpty) _row('User ID', p.uid),
                  ],
                ),
              ),
              const SizedBox(height: 12),
              _sectionCard(
                'DigiLocker status',
                Icons.verified_user_outlined,
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _pill(
                      item.digiLocker.verified
                          ? 'Verified via DigiLocker'
                          : item.digiLocker.configured
                          ? 'Configured · ${item.digiLocker.status}'
                          : 'Not configured',
                      item.digiLocker.verified
                          ? AppColors.success
                          : AppColors.warning,
                    ),
                    const SizedBox(height: 8),
                    Text(
                      item.digiLocker.displayMessage,
                      key: const Key('admin_digilocker_status'),
                      style: const TextStyle(
                        color: AppColors.textSecondary,
                        fontSize: 12.5,
                        height: 1.4,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 12),
              _sectionCard(
                'Uploaded documents (${item.documents.length})',
                Icons.folder_outlined,
                item.documents.isEmpty
                    ? const Text(
                        'No documents uploaded.',
                        style: TextStyle(
                          color: AppColors.textSecondary,
                          fontSize: 12.5,
                        ),
                      )
                    : Column(
                        children: item.documents
                            .map(
                              (doc) => Padding(
                                padding: const EdgeInsets.only(bottom: 8),
                                child: Row(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    const Icon(
                                      Icons.description_outlined,
                                      size: 16,
                                      color: AppColors.primary,
                                    ),
                                    const SizedBox(width: 8),
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          Text(
                                            '${doc.label.isNotEmpty ? doc.label : doc.type}${doc.fileName.isNotEmpty ? ' · ${doc.fileName}' : ''}',
                                            style: const TextStyle(
                                              color: AppColors.textPrimary,
                                              fontSize: 12.5,
                                              fontWeight: FontWeight.w600,
                                            ),
                                          ),
                                          if (doc.url != null &&
                                              doc.url!.isNotEmpty)
                                            Text(
                                              doc.url!,
                                              style: const TextStyle(
                                                color: AppColors.textSecondary,
                                                fontSize: 11.5,
                                              ),
                                            ),
                                        ],
                                      ),
                                    ),
                                    Text(
                                      doc.status,
                                      style: const TextStyle(
                                        color: AppColors.textSecondary,
                                        fontSize: 11,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            )
                            .toList(),
                      ),
              ),
              const SizedBox(height: 12),
              _sectionCard(
                'Inventory (${item.inventory.length})',
                Icons.inventory_2_outlined,
                item.inventory.isEmpty
                    ? const Text(
                        'No inventory items listed.',
                        style: TextStyle(
                          color: AppColors.textSecondary,
                          fontSize: 12.5,
                        ),
                      )
                    : Column(
                        children: item.inventory.map(_buildInventoryRow).toList(),
                      ),
              ),
              if (p.rejectionReason != null &&
                  p.rejectionReason!.trim().isNotEmpty) ...[
                const SizedBox(height: 12),
                _sectionCard(
                  'Previous rejection reason',
                  Icons.error_outline_rounded,
                  Text(
                    p.rejectionReason!,
                    style: const TextStyle(
                      color: AppColors.error,
                      fontSize: 12.5,
                      height: 1.4,
                    ),
                  ),
                ),
              ],
              if (canDecide) ...[
                const SizedBox(height: 18),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton.icon(
                        key: const Key('admin_reject_partner_button'),
                        onPressed: _actionInProgress ? null : () => _reject(item),
                        icon: const Icon(Icons.close_rounded, size: 18),
                        label: const Text('Reject'),
                        style: OutlinedButton.styleFrom(
                          foregroundColor: AppColors.error,
                          side: BorderSide(
                            color: AppColors.error.withValues(alpha: 0.5),
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: ElevatedButton.icon(
                        key: const Key('admin_approve_partner_button'),
                        onPressed: _actionInProgress ? null : () => _approve(item),
                        icon: const Icon(Icons.check_rounded, size: 18),
                        label: const Text('Approve partner'),
                      ),
                    ),
                  ],
                ),
              ],
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildInventoryRow(PartnerInventoryItemModel inv) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(Icons.inventory_2_outlined, size: 16, color: AppColors.primary),
          const SizedBox(width: 8),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  inv.itemName,
                  style: const TextStyle(
                    color: AppColors.textPrimary,
                    fontSize: 12.5,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                Text(
                  '${inv.quantity} ${inv.unit} · ${inv.displayRate}${inv.specification.isNotEmpty ? ' · ${inv.specification}' : ''}',
                  style: const TextStyle(
                    color: AppColors.textSecondary,
                    fontSize: 11.5,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _sectionCard(String title, IconData icon, Widget child) {
    return Container(
      width: double.infinity,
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
              Expanded(
                child: Text(
                  title,
                  style: const TextStyle(
                    fontSize: 13.5,
                    fontWeight: FontWeight.w700,
                    color: AppColors.textPrimary,
                  ),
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

  Widget _row(String label, String value) {
    if (value.trim().isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 140,
            child: Text(
              label,
              style: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
            ),
          ),
          Expanded(
            child: Text(
              value,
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

  Color _statusColor(String status) {
    switch (status) {
      case 'approved':
        return AppColors.success;
      case 'rejected':
        return AppColors.error;
      case 'under_review':
      case 'submitted':
        return AppColors.warning;
      default:
        return AppColors.textSecondary;
    }
  }

  Widget _pill(String label, Color color) {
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
}

class _RejectPartnerDialog extends StatefulWidget {
  final String businessName;

  const _RejectPartnerDialog({required this.businessName});

  @override
  State<_RejectPartnerDialog> createState() => _RejectPartnerDialogState();
}

class _RejectPartnerDialogState extends State<_RejectPartnerDialog> {
  final _reasonCtrl = TextEditingController();
  String? _errorText;

  @override
  void dispose() {
    _reasonCtrl.dispose();
    super.dispose();
  }

  void _submit() {
    final text = _reasonCtrl.text.trim();
    if (text.isEmpty) {
      setState(() => _errorText = 'Rejection reason is required');
      return;
    }
    Navigator.of(context).pop(text);
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Reject partner application'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Tell ${widget.businessName.isNotEmpty ? widget.businessName : 'the partner'} what needs to be fixed.',
            style: const TextStyle(
              color: AppColors.textSecondary,
              fontSize: 13,
            ),
          ),
          const SizedBox(height: 10),
          TextField(
            key: const Key('admin_reject_reason_field'),
            controller: _reasonCtrl,
            maxLines: 3,
            style: const TextStyle(color: AppColors.textPrimary),
            decoration: InputDecoration(
              hintText: 'Rejection reason',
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
          key: const Key('confirm_reject_partner_button'),
          style: ElevatedButton.styleFrom(
            backgroundColor: AppColors.error,
            foregroundColor: Colors.black,
          ),
          onPressed: _submit,
          child: const Text('Reject'),
        ),
      ],
    );
  }
}
