import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../../core/theme/app_colors.dart';
import '../../models/partner_admin_models.dart';
import '../../services/admin_partner_api_service.dart';

/// Admin console tab for partner leads (`/api/admin/partner-leads`).
/// Filter by status and update status + note via PATCH.
class AdminPartnerLeadsTab extends StatefulWidget {
  final AdminPartnerApiService? api;

  const AdminPartnerLeadsTab({super.key, this.api});

  @override
  State<AdminPartnerLeadsTab> createState() => _AdminPartnerLeadsTabState();
}

class _AdminPartnerLeadsTabState extends State<AdminPartnerLeadsTab> {
  late final AdminPartnerApiService _api;
  List<PartnerLeadModel> _leads = [];
  bool _loading = true;
  String? _error;
  String _statusFilter = 'all';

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
      final leads = await _api.listLeads(
        status: _statusFilter == 'all' ? null : _statusFilter,
      );
      if (!mounted) return;
      setState(() {
        _leads = leads;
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

  Future<void> _openLead(PartnerLeadModel lead) async {
    final updated = await showDialog<bool>(
      context: context,
      builder: (_) => _LeadEditDialog(api: _api, lead: lead),
    );
    if (updated == true) {
      _showMessage('Lead updated.');
      await _load();
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        _buildFilters(),
        Expanded(child: _buildList()),
      ],
    );
  }

  Widget _buildFilters() {
    final statuses = ['all', ...partnerLeadStatuses];
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
      child: SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: Row(
          children: [
            for (final status in statuses) ...[
              Padding(
                padding: const EdgeInsets.only(right: 8),
                child: ChoiceChip(
                  key: Key('lead_filter_$status'),
                  label: Text(
                    status == 'all'
                        ? 'All'
                        : partnerLeadStatusLabel(status),
                  ),
                  selected: _statusFilter == status,
                  onSelected: (_) {
                    if (_statusFilter == status) return;
                    setState(() => _statusFilter = status);
                    _load();
                  },
                ),
              ),
            ],
            IconButton(
              key: const Key('partner_leads_refresh_button'),
              tooltip: 'Refresh leads',
              icon: const Icon(Icons.refresh_rounded, color: AppColors.primary),
              onPressed: _loading ? null : _load,
            ),
          ],
        ),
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
                "Couldn't load partner leads",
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
                key: const Key('partner_leads_retry_button'),
                onPressed: _load,
                child: const Text('Retry'),
              ),
            ],
          ),
        ),
      );
    }
    if (_leads.isEmpty) {
      return const Center(
        child: Padding(
          padding: EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(
                Icons.people_outline_rounded,
                color: AppColors.textSecondary,
                size: 36,
              ),
              SizedBox(height: 10),
              Text(
                'No partner leads match this filter.',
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
      itemCount: _leads.length,
      itemBuilder: (context, index) => _buildLeadCard(_leads[index]),
    );
  }

  Widget _buildLeadCard(PartnerLeadModel lead) {
    final color = _statusColor(lead.status);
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
          key: Key('partner_lead_card_${lead.leadId}'),
          borderRadius: BorderRadius.circular(14),
          onTap: () => _openLead(lead),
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
                        lead.businessName.isNotEmpty
                            ? lead.businessName
                            : (lead.contactName.isNotEmpty
                                  ? lead.contactName
                                  : 'Partner lead ${lead.leadId}'),
                        style: const TextStyle(
                          color: AppColors.textPrimary,
                          fontSize: 14.5,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    _pill(partnerLeadStatusLabel(lead.status), color),
                  ],
                ),
                const SizedBox(height: 4),
                Text(
                  [
                    lead.partnerType == 'venue' ? 'Venue' : 'Vendor',
                    if (lead.contactName.isNotEmpty) lead.contactName,
                    if (lead.city.isNotEmpty) lead.city,
                    if (lead.phone.isNotEmpty) lead.phone,
                  ].join(' · '),
                  style: const TextStyle(
                    color: AppColors.textSecondary,
                    fontSize: 12,
                  ),
                ),
                if (lead.note.trim().isNotEmpty) ...[
                  const SizedBox(height: 6),
                  Text(
                    lead.note,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      color: AppColors.textSecondary,
                      fontSize: 12,
                      height: 1.35,
                    ),
                  ),
                ],
                if (lead.updatedAt != null) ...[
                  const SizedBox(height: 4),
                  Text(
                    'Updated ${DateFormat('dd MMM yyyy, hh:mm a').format(lead.updatedAt!)}',
                    style: const TextStyle(
                      color: AppColors.textSecondary,
                      fontSize: 11,
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }

  Color _statusColor(String status) {
    switch (status) {
      case 'new':
        return AppColors.info;
      case 'contacted':
      case 'interested':
        return AppColors.primary;
      case 'onboarding':
        return AppColors.warning;
      case 'onboarded':
        return AppColors.success;
      case 'not_interested':
        return AppColors.error;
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

class _LeadEditDialog extends StatefulWidget {
  final AdminPartnerApiService api;
  final PartnerLeadModel lead;

  const _LeadEditDialog({required this.api, required this.lead});

  @override
  State<_LeadEditDialog> createState() => _LeadEditDialogState();
}

class _LeadEditDialogState extends State<_LeadEditDialog> {
  late String _status;
  late final TextEditingController _noteCtrl;
  bool _saving = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _status = partnerLeadStatuses.contains(widget.lead.status)
        ? widget.lead.status
        : 'new';
    _noteCtrl = TextEditingController(text: widget.lead.note);
  }

  @override
  void dispose() {
    _noteCtrl.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (_saving) return;
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await widget.api.updateLead(
        widget.lead.leadId,
        status: _status,
        note: _noteCtrl.text.trim(),
      );
      if (!mounted) return;
      Navigator.of(context).pop(true);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _saving = false;
        _error = e.toString().replaceFirst('Exception: ', '');
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      backgroundColor: AppColors.surface,
      title: Text(
        widget.lead.businessName.isNotEmpty
            ? widget.lead.businessName
            : 'Update partner lead',
        style: const TextStyle(
          color: AppColors.textPrimary,
          fontSize: 16,
          fontWeight: FontWeight.w700,
        ),
      ),
      content: SizedBox(
        width: 380,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (_error != null) ...[
              Container(
                width: double.infinity,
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
                  style: const TextStyle(color: AppColors.error, fontSize: 12.5),
                ),
              ),
              const SizedBox(height: 10),
            ],
            DropdownButtonFormField<String>(
              key: const Key('lead_status_dropdown'),
              initialValue: _status,
              dropdownColor: AppColors.surface,
              style: const TextStyle(color: AppColors.textPrimary, fontSize: 13.5),
              decoration: const InputDecoration(labelText: 'Lead status'),
              items: partnerLeadStatuses
                  .map(
                    (s) => DropdownMenuItem(
                      value: s,
                      child: Text(partnerLeadStatusLabel(s)),
                    ),
                  )
                  .toList(),
              onChanged: (value) =>
                  setState(() => _status = value ?? _status),
            ),
            const SizedBox(height: 12),
            TextField(
              key: const Key('lead_note_field'),
              controller: _noteCtrl,
              maxLines: 3,
              style: const TextStyle(color: AppColors.textPrimary, fontSize: 13.5),
              decoration: const InputDecoration(
                labelText: 'Note',
                hintText: 'Call notes, follow-up date, requirements…',
              ),
            ),
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: _saving ? null : () => Navigator.of(context).pop(false),
          child: const Text('Cancel'),
        ),
        ElevatedButton(
          key: const Key('lead_save_button'),
          onPressed: _saving ? null : _save,
          child: _saving
              ? const SizedBox(
                  width: 16,
                  height: 16,
                  child: CircularProgressIndicator(
                    strokeWidth: 2,
                    color: Colors.black,
                  ),
                )
              : const Text('Save changes'),
        ),
      ],
    );
  }
}
