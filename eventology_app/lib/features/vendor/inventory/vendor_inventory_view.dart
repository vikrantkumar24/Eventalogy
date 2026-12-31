import 'dart:typed_data';

import 'package:flutter/material.dart';

import '../../../core/theme/app_colors.dart';
import '../../../models/partner_inventory_model.dart';
import '../../../models/partner_models.dart';
import '../../../services/file_pick_service.dart';
import '../../../services/partner_api_service.dart';

typedef TemplateSaver =
    Future<bool> Function({
      required String fileName,
      required Uint8List bytes,
      required String mimeType,
    });

/// Partner inventory (VL-01): list, add/edit/delete, CSV/XLSX template
/// download and filled-file import with preview + commit.
class VendorInventoryView extends StatefulWidget {
  final PartnerApiService? api;
  final UploadFilePicker? filePicker;
  final TemplateSaver? saveTemplate;

  const VendorInventoryView({
    super.key,
    this.api,
    this.filePicker,
    this.saveTemplate,
  });

  @override
  State<VendorInventoryView> createState() => _VendorInventoryViewState();
}

class _VendorInventoryViewState extends State<VendorInventoryView> {
  late final PartnerApiService _api;
  late final UploadFilePicker _filePicker;
  late final TemplateSaver _saveTemplate;

  List<PartnerInventoryItemModel> _items = [];
  List<PartnerCategoryOption> _categories = defaultPartnerCategories;
  bool _loading = true;
  String? _error;

  String? _templateCategoryId;
  String? _downloadingFormat;

  PickedUploadFile? _pendingImportFile;
  InventoryImportResultModel? _importPreview;
  InventoryImportResultModel? _importCommitted;
  bool _importing = false;
  String? _importError;

  @override
  void initState() {
    super.initState();
    _api = widget.api ?? PartnerApiService();
    _filePicker = widget.filePicker ?? pickUploadFile;
    _saveTemplate = widget.saveTemplate ?? saveBytesToFile;
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final categoriesFuture = _api.fetchCategories();
      final itemsFuture = _api.fetchInventory();
      final results = await Future.wait([categoriesFuture, itemsFuture]);
      if (!mounted) return;
      setState(() {
        _categories = results[0] as List<PartnerCategoryOption>;
        _items = results[1] as List<PartnerInventoryItemModel>;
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

  String _categoryName(String id) {
    for (final cat in _categories) {
      if (cat.id == id) return cat.name;
    }
    return id.isEmpty ? 'Uncategorised' : id;
  }

  Future<void> _downloadTemplate(String format) async {
    if (_downloadingFormat != null) return;
    setState(() => _downloadingFormat = format);
    try {
      final download = await _api.downloadInventoryTemplate(
        categoryId: _templateCategoryId,
        format: format,
      );
      final saved = await _saveTemplate(
        fileName: download.fileName,
        bytes: download.bytes,
        mimeType: download.mimeType,
      );
      if (!mounted) return;
      setState(() => _downloadingFormat = null);
      _showMessage(
        saved
            ? '${format.toUpperCase()} template saved (${download.fileName}).'
            : '${format.toUpperCase()} template ready (${download.fileName}, ${download.bytes.length} bytes).',
      );
    } catch (e) {
      if (!mounted) return;
      setState(() => _downloadingFormat = null);
      _showMessage(e.toString().replaceFirst('Exception: ', ''), isError: true);
    }
  }

  Future<void> _pickImportFile() async {
    if (_importing) return;
    setState(() {
      _importError = null;
      _importPreview = null;
      _importCommitted = null;
    });
    try {
      final picked = await _filePicker(
        allowedExtensions: const ['csv', 'xlsx', 'xls'],
        maxBytes: 10 * 1024 * 1024,
      );
      if (picked == null) return;
      setState(() {
        _pendingImportFile = picked;
        _importing = true;
      });
      final preview = await _api.importInventory(
        file: picked,
        commit: false,
        categoryId: _templateCategoryId,
      );
      if (!mounted) return;
      setState(() {
        _importPreview = preview;
        _importing = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _importing = false;
        _importError = e.toString().replaceFirst('Exception: ', '');
      });
    }
  }

  Future<void> _commitImport() async {
    final file = _pendingImportFile;
    if (file == null || _importing) return;
    setState(() {
      _importing = true;
      _importError = null;
    });
    try {
      final committed = await _api.importInventory(
        file: file,
        commit: true,
        categoryId: _templateCategoryId,
      );
      if (!mounted) return;
      setState(() {
        _importCommitted = committed;
        _importing = false;
        _pendingImportFile = null;
      });
      _showMessage(
        committed.importedCount > 0
            ? 'Import saved (${committed.importedCount} items).'
            : 'Import saved.',
      );
      await _load();
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _importing = false;
        _importError = e.toString().replaceFirst('Exception: ', '');
      });
    }
  }

  Future<void> _openForm({PartnerInventoryItemModel? existing}) async {
    final saved = await showDialog<bool>(
      context: context,
      barrierDismissible: false,
      builder: (_) => _InventoryItemDialog(
        api: _api,
        existing: existing,
        categories: _categories,
      ),
    );
    if (saved == true) await _load();
  }

  Future<void> _deleteItem(PartnerInventoryItemModel item) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Delete inventory item?'),
        content: Text(
          '"${item.itemName}" will be removed from your partner inventory.',
          style: const TextStyle(color: AppColors.textSecondary, height: 1.4),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            key: const Key('confirm_delete_inventory_button'),
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.error,
              foregroundColor: Colors.black,
            ),
            onPressed: () => Navigator.of(ctx).pop(true),
            child: const Text('Delete'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    try {
      await _api.deleteInventoryItem(item.itemId);
      if (!mounted) return;
      _showMessage('Deleted "${item.itemName}".');
      await _load();
    } catch (e) {
      _showMessage(e.toString().replaceFirst('Exception: ', ''), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        backgroundColor: AppColors.background,
        title: const Text('Inventory'),
        actions: [
          IconButton(
            key: const Key('inventory_refresh_button'),
            tooltip: 'Refresh inventory',
            icon: const Icon(Icons.refresh_rounded, color: AppColors.primary),
            onPressed: _loading ? null : _load,
          ),
        ],
      ),
      body: RefreshIndicator(
        color: AppColors.primary,
        backgroundColor: AppColors.surface,
        onRefresh: _load,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 110),
          children: [
            _buildTemplateCard(),
            const SizedBox(height: 14),
            _buildImportCard(),
            const SizedBox(height: 18),
            Row(
              children: [
                const Expanded(
                  child: Text(
                    'INVENTORY ITEMS',
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      letterSpacing: 1.1,
                      color: AppColors.textSecondary,
                    ),
                  ),
                ),
                Text(
                  '${_items.length} items',
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppColors.textSecondary,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            if (_loading)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 36),
                child: Center(child: CircularProgressIndicator()),
              )
            else if (_error != null)
              _buildErrorState(_error!)
            else if (_items.isEmpty)
              _buildEmptyState()
            else
              ..._items.map(_buildItemCard),
            const SizedBox(height: 16),
            ElevatedButton.icon(
              key: const Key('add_inventory_item_button'),
              onPressed: () => _openForm(),
              icon: const Icon(Icons.add_rounded),
              label: const Text('Add inventory item'),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildTemplateCard() {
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
          const Row(
            children: [
              Icon(Icons.table_chart_outlined, color: AppColors.primary, size: 20),
              SizedBox(width: 8),
              Expanded(
                child: Text(
                  'Bulk inventory (VL-01 template)',
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                    color: AppColors.textPrimary,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 6),
          const Text(
            'Download a CSV or XLSX template, fill your items, then upload it below. Fields: category, item name, specification, unit, quantity, rate type, rates, charges, setup/strike time, photo URL, licence ref and notes.',
            style: TextStyle(
              fontSize: 12,
              color: AppColors.textSecondary,
              height: 1.4,
            ),
          ),
          const SizedBox(height: 12),
          DropdownButtonFormField<String?>(
            key: const Key('inventory_template_category_dropdown'),
            initialValue: _templateCategoryId,
            dropdownColor: AppColors.surface,
            style: const TextStyle(color: AppColors.textPrimary, fontSize: 13),
            decoration: const InputDecoration(
              labelText: 'Category for template (optional)',
              isDense: true,
            ),
            items: [
              const DropdownMenuItem<String?>(
                value: null,
                child: Text('All categories'),
              ),
              ..._categories.map(
                (cat) => DropdownMenuItem<String?>(
                  value: cat.id,
                  child: Text(cat.name, overflow: TextOverflow.ellipsis),
                ),
              ),
            ],
            onChanged: (value) => setState(() => _templateCategoryId = value),
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: OutlinedButton.icon(
                  key: const Key('download_csv_template_button'),
                  onPressed: _downloadingFormat != null
                      ? null
                      : () => _downloadTemplate('csv'),
                  icon: _downloadingFormat == 'csv'
                      ? const SizedBox(
                          width: 14,
                          height: 14,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.download_rounded, size: 18),
                  label: const Text('CSV template'),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: OutlinedButton.icon(
                  key: const Key('download_xlsx_template_button'),
                  onPressed: _downloadingFormat != null
                      ? null
                      : () => _downloadTemplate('xlsx'),
                  icon: _downloadingFormat == 'xlsx'
                      ? const SizedBox(
                          width: 14,
                          height: 14,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.download_rounded, size: 18),
                  label: const Text('XLSX template'),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildImportCard() {
    final preview = _importPreview;
    final committed = _importCommitted;
    final rows = committed?.rows ?? preview?.rows ?? const <InventoryImportRowResult>[];
    final errors = committed?.errors ?? preview?.errors ?? const <InventoryImportError>[];
    final showResult = preview != null || committed != null;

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
          const Row(
            children: [
              Icon(Icons.upload_file_rounded, color: AppColors.primary, size: 20),
              SizedBox(width: 8),
              Expanded(
                child: Text(
                  'Upload filled CSV / XLSX',
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                    color: AppColors.textPrimary,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(
                child: OutlinedButton.icon(
                  key: const Key('upload_inventory_button'),
                  onPressed: _importing ? null : _pickImportFile,
                  icon: _importing
                      ? const SizedBox(
                          width: 14,
                          height: 14,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.attach_file_rounded, size: 18),
                  label: Text(
                    _importing
                        ? 'Checking file…'
                        : _pendingImportFile != null
                        ? _pendingImportFile!.name
                        : 'Choose CSV / XLSX file',
                  ),
                ),
              ),
            ],
          ),
          if (_importError != null) ...[
            const SizedBox(height: 10),
            Text(
              _importError!,
              key: const Key('inventory_import_error'),
              style: const TextStyle(color: AppColors.error, fontSize: 12.5),
            ),
          ],
          if (showResult) ...[
            const SizedBox(height: 12),
            Container(
              key: const Key('inventory_import_result'),
              width: double.infinity,
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: AppColors.surfaceLighter,
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: AppColors.glassBorder),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    committed != null
                        ? 'Import complete${committed.importedCount > 0 ? ' · ${committed.importedCount} saved' : ''}'
                        : 'Preview · ${preview!.items.length} rows parsed',
                    style: const TextStyle(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w700,
                      color: AppColors.textPrimary,
                    ),
                  ),
                  if ((preview?.message ?? committed?.message)?.isNotEmpty == true) ...[
                    const SizedBox(height: 4),
                    Text(
                      preview?.message ?? committed!.message!,
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.textSecondary,
                      ),
                    ),
                  ],
                  if (rows.isNotEmpty) ...[
                    const SizedBox(height: 8),
                    ...rows.take(20).map(
                      (row) => Padding(
                        padding: const EdgeInsets.only(bottom: 4),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            SizedBox(
                              width: 54,
                              child: Text(
                                'Row ${row.row}',
                                style: const TextStyle(
                                  fontSize: 11.5,
                                  color: AppColors.textSecondary,
                                ),
                              ),
                            ),
                            Expanded(
                              child: Text(
                                '${row.itemName.isNotEmpty ? '${row.itemName} · ' : ''}${row.message ?? row.status}',
                                style: TextStyle(
                                  fontSize: 11.5,
                                  color: row.hasError
                                      ? AppColors.error
                                      : AppColors.textPrimary,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                  if (errors.isNotEmpty) ...[
                    const SizedBox(height: 8),
                    const Text(
                      'Errors',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: AppColors.error,
                      ),
                    ),
                    const SizedBox(height: 4),
                    ...errors.map(
                      (err) => Padding(
                        padding: const EdgeInsets.only(bottom: 4),
                        child: Text(
                          '${err.row > 0 ? 'Row ${err.row}' : 'File'}${err.field.isNotEmpty ? ' · ${err.field}' : ''}: ${err.message}',
                          style: const TextStyle(
                            fontSize: 11.5,
                            color: AppColors.error,
                          ),
                        ),
                      ),
                    ),
                  ],
                  if (_pendingImportFile != null && committed == null) ...[
                    const SizedBox(height: 10),
                    SizedBox(
                      width: double.infinity,
                      child: ElevatedButton.icon(
                        key: const Key('commit_inventory_import_button'),
                        onPressed: _importing ? null : _commitImport,
                        icon: const Icon(Icons.save_rounded, size: 18),
                        label: Text(
                          (preview?.hasErrors ?? false)
                              ? 'Commit valid rows'
                              : 'Commit save',
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildErrorState(String message) {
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
            "Couldn't load inventory",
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
            key: const Key('inventory_retry_button'),
            onPressed: _load,
            child: const Text('Retry'),
          ),
        ],
      ),
    );
  }

  Widget _buildEmptyState() {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 28, horizontal: 16),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.glassBorder),
      ),
      child: const Column(
        children: [
          Icon(Icons.inventory_2_outlined, color: AppColors.textSecondary, size: 36),
          SizedBox(height: 10),
          Text(
            'No inventory items yet',
            style: TextStyle(
              color: AppColors.textPrimary,
              fontWeight: FontWeight.w600,
              fontSize: 14,
            ),
          ),
          SizedBox(height: 4),
          Text(
            'Add items individually or upload the filled CSV/XLSX template.',
            textAlign: TextAlign.center,
            style: TextStyle(color: AppColors.textSecondary, fontSize: 12),
          ),
        ],
      ),
    );
  }

  Widget _buildItemCard(PartnerInventoryItemModel item) {
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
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
              Container(
                width: 40,
                height: 40,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: AppColors.surfaceLighter,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: AppColors.glassBorder),
                ),
                child: const Icon(
                  Icons.inventory_2_outlined,
                  color: AppColors.primary,
                  size: 20,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      item.itemName.isEmpty ? 'Untitled item' : item.itemName,
                      style: const TextStyle(
                        color: AppColors.textPrimary,
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '${_categoryName(item.categoryId)} · ${item.quantity} ${item.unit}',
                      style: const TextStyle(
                        color: AppColors.textSecondary,
                        fontSize: 12,
                      ),
                    ),
                  ],
                ),
              ),
              IconButton(
                key: Key('edit_inventory_${item.itemId}'),
                tooltip: 'Edit item',
                icon: const Icon(Icons.edit_outlined, color: AppColors.primary, size: 20),
                onPressed: () => _openForm(existing: item),
              ),
              IconButton(
                key: Key('delete_inventory_${item.itemId}'),
                tooltip: 'Delete item',
                icon: const Icon(Icons.delete_outline_rounded, color: AppColors.error, size: 20),
                onPressed: () => _deleteItem(item),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 6,
            children: [
              _pill(item.rateTypeLabel, AppColors.primary),
              _pill(item.displayRate, AppColors.textPrimary),
              if (item.manpowerIncluded) _pill('Manpower included', AppColors.success),
              if (item.transportIncludedKm > 0)
                _pill('Transport ${item.transportIncludedKm.toStringAsFixed(0)} km', AppColors.textSecondary),
            ],
          ),
          if (item.specification.isNotEmpty) ...[
            const SizedBox(height: 6),
            Text(
              item.specification,
              style: const TextStyle(color: AppColors.textSecondary, fontSize: 12, height: 1.35),
            ),
          ],
          if (item.photoUrl.isNotEmpty) ...[
            const SizedBox(height: 4),
            Text(
              'Photo: ${item.photoUrl}',
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(color: AppColors.textSecondary, fontSize: 11.5),
            ),
          ],
        ],
      ),
    );
  }

  Widget _pill(String label, Color color) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: color.withValues(alpha: 0.35)),
      ),
      child: Text(
        label,
        style: TextStyle(color: color, fontSize: 11, fontWeight: FontWeight.w600),
      ),
    );
  }
}

class _InventoryItemDialog extends StatefulWidget {
  final PartnerApiService api;
  final PartnerInventoryItemModel? existing;
  final List<PartnerCategoryOption> categories;

  const _InventoryItemDialog({
    required this.api,
    required this.existing,
    required this.categories,
  });

  @override
  State<_InventoryItemDialog> createState() => _InventoryItemDialogState();
}

class _InventoryItemDialogState extends State<_InventoryItemDialog> {
  final _categoryCtrl = TextEditingController();
  final _itemNameCtrl = TextEditingController();
  final _specCtrl = TextEditingController();
  final _unitCtrl = TextEditingController();
  final _quantityCtrl = TextEditingController();
  final _rentalRateCtrl = TextEditingController();
  final _oneTimeRateCtrl = TextEditingController();
  final _rateCoverCtrl = TextEditingController();
  final _extraChargeCtrl = TextEditingController();
  final _manpowerChargeCtrl = TextEditingController();
  final _transportKmCtrl = TextEditingController();
  final _transportChargeCtrl = TextEditingController();
  final _setupTimeCtrl = TextEditingController();
  final _strikeTimeCtrl = TextEditingController();
  final _stagesCtrl = TextEditingController();
  final _photoUrlCtrl = TextEditingController();
  final _licenseRefCtrl = TextEditingController();
  final _notesCtrl = TextEditingController();

  String _rateType = 'rental';
  bool _manpowerIncluded = false;
  Map<String, String> _errors = {};
  bool _saving = false;
  String? _submitError;

  @override
  void initState() {
    super.initState();
    final e = widget.existing;
    if (e != null) {
      _categoryCtrl.text = e.categoryId;
      _itemNameCtrl.text = e.itemName;
      _specCtrl.text = e.specification;
      _unitCtrl.text = e.unit;
      _quantityCtrl.text = e.quantity > 0 ? '${e.quantity}' : '';
      _rateType = e.rateType.isEmpty ? 'rental' : e.rateType;
      _rentalRateCtrl.text = e.rentalRate != null ? _num(e.rentalRate!) : '';
      _oneTimeRateCtrl.text = e.oneTimeRate != null ? _num(e.oneTimeRate!) : '';
      _rateCoverCtrl.text = e.rateCover;
      _extraChargeCtrl.text = e.extraCharge != 0 ? _num(e.extraCharge) : '';
      _manpowerIncluded = e.manpowerIncluded;
      _manpowerChargeCtrl.text = e.manpowerCharge != 0 ? _num(e.manpowerCharge) : '';
      _transportKmCtrl.text = e.transportIncludedKm != 0 ? _num(e.transportIncludedKm) : '';
      _transportChargeCtrl.text = e.transportCharge != 0 ? _num(e.transportCharge) : '';
      _setupTimeCtrl.text = e.setupTime;
      _strikeTimeCtrl.text = e.strikeTime;
      _stagesCtrl.text = e.stagesIncluded;
      _photoUrlCtrl.text = e.photoUrl;
      _licenseRefCtrl.text = e.licenseRef;
      _notesCtrl.text = e.notes;
    }
  }

  String _num(double value) {
    return value == value.roundToDouble()
        ? value.toStringAsFixed(0)
        : value.toString();
  }

  @override
  void dispose() {
    for (final c in [
      _categoryCtrl,
      _itemNameCtrl,
      _specCtrl,
      _unitCtrl,
      _quantityCtrl,
      _rentalRateCtrl,
      _oneTimeRateCtrl,
      _rateCoverCtrl,
      _extraChargeCtrl,
      _manpowerChargeCtrl,
      _transportKmCtrl,
      _transportChargeCtrl,
      _setupTimeCtrl,
      _strikeTimeCtrl,
      _stagesCtrl,
      _photoUrlCtrl,
      _licenseRefCtrl,
      _notesCtrl,
    ]) {
      c.dispose();
    }
    super.dispose();
  }

  double? _parse(String text) {
    final cleaned = text.trim().replaceAll(',', '');
    if (cleaned.isEmpty) return null;
    return double.tryParse(cleaned);
  }

  PartnerInventoryItemModel _buildItem() {
    return PartnerInventoryItemModel(
      itemId: widget.existing?.itemId ?? '',
      categoryId: _categoryCtrl.text.trim(),
      itemName: _itemNameCtrl.text.trim(),
      specification: _specCtrl.text.trim(),
      unit: _unitCtrl.text.trim(),
      quantity: int.tryParse(_quantityCtrl.text.trim()) ?? 0,
      rateType: _rateType,
      rentalRate: _parse(_rentalRateCtrl.text),
      oneTimeRate: _parse(_oneTimeRateCtrl.text),
      rateCover: _rateCoverCtrl.text.trim(),
      extraCharge: _parse(_extraChargeCtrl.text) ?? 0,
      manpowerIncluded: _manpowerIncluded,
      manpowerCharge: _parse(_manpowerChargeCtrl.text) ?? 0,
      transportIncludedKm: _parse(_transportKmCtrl.text) ?? 0,
      transportCharge: _parse(_transportChargeCtrl.text) ?? 0,
      setupTime: _setupTimeCtrl.text.trim(),
      strikeTime: _strikeTimeCtrl.text.trim(),
      stagesIncluded: _stagesCtrl.text.trim(),
      photoUrl: _photoUrlCtrl.text.trim(),
      licenseRef: _licenseRefCtrl.text.trim(),
      notes: _notesCtrl.text.trim(),
    );
  }

  Future<void> _save() async {
    if (_saving) return;
    final item = _buildItem();
    final errors = item.validate();
    if (errors.isNotEmpty) {
      setState(() {
        _errors = errors;
        _submitError = null;
      });
      return;
    }
    setState(() {
      _errors = {};
      _saving = true;
      _submitError = null;
    });
    try {
      if (widget.existing != null && widget.existing!.itemId.isNotEmpty) {
        await widget.api.updateInventoryItem(widget.existing!.itemId, item);
      } else {
        await widget.api.createInventoryItem(item);
      }
      if (!mounted) return;
      Navigator.of(context).pop(true);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _saving = false;
        _submitError = e.toString().replaceFirst('Exception: ', '');
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final hasCategory = widget.categories.any((c) => c.id == _categoryCtrl.text.trim());
    return Dialog(
      backgroundColor: AppColors.surface,
      insetPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 24),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 720, maxHeight: 760),
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(18, 16, 8, 8),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      widget.existing == null
                          ? 'Add inventory item'
                          : 'Edit inventory item',
                      style: const TextStyle(
                        color: AppColors.textPrimary,
                        fontSize: 16,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                  IconButton(
                    tooltip: 'Close',
                    icon: const Icon(Icons.close_rounded, color: AppColors.textSecondary),
                    onPressed: _saving ? null : () => Navigator.of(context).pop(false),
                  ),
                ],
              ),
            ),
            const Divider(height: 1, color: AppColors.glassBorder),
            Expanded(
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(18, 14, 18, 18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (_submitError != null) ...[
                      Container(
                        width: double.infinity,
                        padding: const EdgeInsets.all(10),
                        decoration: BoxDecoration(
                          color: AppColors.error.withValues(alpha: 0.12),
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(color: AppColors.error.withValues(alpha: 0.4)),
                        ),
                        child: Text(
                          _submitError!,
                          style: const TextStyle(color: AppColors.error, fontSize: 12.5),
                        ),
                      ),
                      const SizedBox(height: 12),
                    ],
                    if (_errors.isNotEmpty) ...[
                      Container(
                        key: const Key('inventory_form_error_summary'),
                        width: double.infinity,
                        padding: const EdgeInsets.all(10),
                        decoration: BoxDecoration(
                          color: AppColors.error.withValues(alpha: 0.12),
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(color: AppColors.error.withValues(alpha: 0.4)),
                        ),
                        child: Text(
                          'Please fix: ${_errors.values.join(' • ')}',
                          style: const TextStyle(color: AppColors.error, fontSize: 12.5),
                        ),
                      ),
                      const SizedBox(height: 12),
                    ],
                    DropdownButtonFormField<String>(
                      key: const Key('inventory_field_categoryId'),
                      initialValue: hasCategory ? _categoryCtrl.text.trim() : null,
                      dropdownColor: AppColors.surface,
                      style: const TextStyle(color: AppColors.textPrimary, fontSize: 13.5),
                      decoration: InputDecoration(
                        labelText: 'Category *',
                        errorText: _errors['categoryId'],
                      ),
                      items: widget.categories
                          .map(
                            (c) => DropdownMenuItem(
                              value: c.id,
                              child: Text(c.name, overflow: TextOverflow.ellipsis),
                            ),
                          )
                          .toList(),
                      onChanged: (value) {
                        setState(() => _categoryCtrl.text = value ?? '');
                      },
                    ),
                    const SizedBox(height: 12),
                    _field(
                      fieldKey: 'inventory_field_itemName',
                      controller: _itemNameCtrl,
                      label: 'Item name *',
                      hint: 'e.g. LED Par Light 18W',
                      error: _errors['itemName'],
                    ),
                    const SizedBox(height: 12),
                    _field(
                      fieldKey: 'inventory_field_specification',
                      controller: _specCtrl,
                      label: 'Specification',
                      hint: 'Brand, model, size, material',
                      maxLines: 2,
                    ),
                    const SizedBox(height: 12),
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(
                          child: _field(
                            fieldKey: 'inventory_field_unit',
                            controller: _unitCtrl,
                            label: 'Unit *',
                            hint: 'e.g. piece, day, sq ft',
                            error: _errors['unit'],
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: _field(
                            fieldKey: 'inventory_field_quantity',
                            controller: _quantityCtrl,
                            label: 'Quantity *',
                            hint: 'e.g. 10',
                            keyboardType: TextInputType.number,
                            error: _errors['quantity'],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    DropdownButtonFormField<String>(
                      key: const Key('inventory_field_rateType'),
                      initialValue: _rateType,
                      dropdownColor: AppColors.surface,
                      style: const TextStyle(color: AppColors.textPrimary, fontSize: 13.5),
                      decoration: InputDecoration(
                        labelText: 'Rate type *',
                        errorText: _errors['rateType'],
                      ),
                      items: const [
                        DropdownMenuItem(value: 'rental', child: Text('Rental (per day)')),
                        DropdownMenuItem(value: 'one_time', child: Text('One-time')),
                        DropdownMenuItem(value: 'both', child: Text('Rental & one-time')),
                      ],
                      onChanged: (value) =>
                          setState(() => _rateType = value ?? 'rental'),
                    ),
                    const SizedBox(height: 12),
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(
                          child: _field(
                            fieldKey: 'inventory_field_rentalRate',
                            controller: _rentalRateCtrl,
                            label: 'Rental rate (₹)',
                            hint: 'Per day',
                            keyboardType: TextInputType.number,
                            error: _errors['rentalRate'],
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: _field(
                            fieldKey: 'inventory_field_oneTimeRate',
                            controller: _oneTimeRateCtrl,
                            label: 'One-time rate (₹)',
                            hint: 'Per event',
                            keyboardType: TextInputType.number,
                            error: _errors['oneTimeRate'],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    _field(
                      fieldKey: 'inventory_field_rateCover',
                      controller: _rateCoverCtrl,
                      label: 'Rate cover',
                      hint: 'What the rate covers (e.g. 8 hours, crew, setup)',
                    ),
                    const SizedBox(height: 12),
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(
                          child: _field(
                            fieldKey: 'inventory_field_extraCharge',
                            controller: _extraChargeCtrl,
                            label: 'Extra charge (₹)',
                            hint: 'Optional',
                            keyboardType: TextInputType.number,
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: _field(
                            fieldKey: 'inventory_field_manpowerCharge',
                            controller: _manpowerChargeCtrl,
                            label: 'Manpower charge (₹)',
                            hint: 'Per person / day',
                            keyboardType: TextInputType.number,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 4),
                    CheckboxListTile(
                      key: const Key('inventory_field_manpowerIncluded'),
                      contentPadding: EdgeInsets.zero,
                      controlAffinity: ListTileControlAffinity.leading,
                      value: _manpowerIncluded,
                      onChanged: (v) =>
                          setState(() => _manpowerIncluded = v ?? false),
                      title: const Text(
                        'Manpower included in rate',
                        style: TextStyle(color: AppColors.textPrimary, fontSize: 13),
                      ),
                    ),
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(
                          child: _field(
                            fieldKey: 'inventory_field_transportIncludedKm',
                            controller: _transportKmCtrl,
                            label: 'Transport included (km)',
                            hint: 'e.g. 20',
                            keyboardType: TextInputType.number,
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: _field(
                            fieldKey: 'inventory_field_transportCharge',
                            controller: _transportChargeCtrl,
                            label: 'Transport charge (₹)',
                            hint: 'Beyond included km',
                            keyboardType: TextInputType.number,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(
                          child: _field(
                            fieldKey: 'inventory_field_setupTime',
                            controller: _setupTimeCtrl,
                            label: 'Setup time',
                            hint: 'e.g. 60 min',
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: _field(
                            fieldKey: 'inventory_field_strikeTime',
                            controller: _strikeTimeCtrl,
                            label: 'Strike time',
                            hint: 'e.g. 30 min',
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    _field(
                      fieldKey: 'inventory_field_stagesIncluded',
                      controller: _stagesCtrl,
                      label: 'Stages included',
                      hint: 'e.g. load-in, setup, show, strike',
                    ),
                    const SizedBox(height: 12),
                    _field(
                      fieldKey: 'inventory_field_photoUrl',
                      controller: _photoUrlCtrl,
                      label: 'Photo URL *',
                      hint: 'https://...',
                      keyboardType: TextInputType.url,
                      error: _errors['photoUrl'],
                    ),
                    const SizedBox(height: 12),
                    _field(
                      fieldKey: 'inventory_field_licenseRef',
                      controller: _licenseRefCtrl,
                      label: 'Licence / reference',
                      hint: 'FSSAI, PSARA, DGCA or RC reference',
                    ),
                    const SizedBox(height: 12),
                    _field(
                      fieldKey: 'inventory_field_notes',
                      controller: _notesCtrl,
                      label: 'Notes',
                      hint: 'Any additional terms',
                      maxLines: 2,
                    ),
                  ],
                ),
              ),
            ),
            const Divider(height: 1, color: AppColors.glassBorder),
            Padding(
              padding: const EdgeInsets.fromLTRB(18, 10, 18, 14),
              child: Row(
                children: [
                  Expanded(
                    child: OutlinedButton(
                      onPressed: _saving ? null : () => Navigator.of(context).pop(false),
                      child: const Text('Cancel'),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: ElevatedButton(
                      key: const Key('inventory_save_button'),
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
                          : const Text('Save item'),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _field({
    required String fieldKey,
    required TextEditingController controller,
    required String label,
    String? hint,
    String? error,
    int maxLines = 1,
    TextInputType? keyboardType,
  }) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        TextField(
          key: Key(fieldKey),
          controller: controller,
          maxLines: maxLines,
          keyboardType: keyboardType,
          style: const TextStyle(color: AppColors.textPrimary, fontSize: 13.5),
          decoration: InputDecoration(labelText: label, hintText: hint),
        ),
        if (error != null)
          Padding(
            padding: const EdgeInsets.only(top: 4, left: 4),
            child: Text(
              error,
              style: const TextStyle(color: AppColors.error, fontSize: 11.5),
            ),
          ),
      ],
    );
  }
}
