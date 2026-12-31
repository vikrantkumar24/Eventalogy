import 'package:flutter/material.dart';

import '../../../core/theme/app_colors.dart';
import '../../../models/partner_models.dart';
import '../../../services/file_pick_service.dart';
import '../../../services/partner_api_service.dart';

class _DocRequirement {
  final String type;
  final String label;
  final String hint;

  const _DocRequirement(this.type, this.label, this.hint);
}

/// New 3-step partner onboarding (vendors + venues):
/// 1) Profile, 2) Category, 3) Verification + submit.
///
/// Backed by `/api/partner/*`. Only profiles approved and admin-verified by
/// the backend show a verified badge; nothing is marked verified locally.
class PartnerOnboardingScreen extends StatefulWidget {
  final PartnerApiService? api;
  final UploadFilePicker? filePicker;
  final Future<List<PartnerCategoryOption>> Function()? categoriesLoader;

  const PartnerOnboardingScreen({
    super.key,
    this.api,
    this.filePicker,
    this.categoriesLoader,
  });

  @override
  State<PartnerOnboardingScreen> createState() => _PartnerOnboardingScreenState();
}

class _PartnerOnboardingScreenState extends State<PartnerOnboardingScreen> {
  late final PartnerApiService _api;
  late final UploadFilePicker _filePicker;

  final _step1FormKey = GlobalKey<FormState>();

  final _fullNameCtrl = TextEditingController();
  final _emailCtrl = TextEditingController();
  final _cinCtrl = TextEditingController();
  final _panCtrl = TextEditingController();
  final _primaryPhoneCtrl = TextEditingController();
  final _secondaryPhoneCtrl = TextEditingController();
  final _backupPhoneCtrl = TextEditingController();
  final _whatsappCtrl = TextEditingController();
  final _businessNameCtrl = TextEditingController();
  final _addressCtrl = TextEditingController();
  final _cityCtrl = TextEditingController();
  final _stateCtrl = TextEditingController();
  final _pincodeCtrl = TextEditingController();
  final _yearsExpCtrl = TextEditingController();
  final _bookingTermsCtrl = TextEditingController();
  final _cancellationPolicyCtrl = TextEditingController();
  final _instagramCtrl = TextEditingController();
  final _websiteCtrl = TextEditingController();
  final _facebookCtrl = TextEditingController();
  final _categorySearchCtrl = TextEditingController();
  final _cityInputCtrl = TextEditingController();
  final _keywordInputCtrl = TextEditingController();

  String _entityType = 'individual';
  String _partnerType = 'vendor';
  int _step = 0;

  bool _loading = true;
  bool _saving = false;
  bool _submitting = false;
  String? _loadError;
  String? _stepError;

  bool _showStatusView = false;

  List<PartnerCategoryOption> _categories = defaultPartnerCategories;
  String _primaryCategoryId = '';
  String _primaryCategoryName = '';
  final List<String> _secondaryCategoryIds = [];
  final Set<String> _selectedKeywords = {};
  final Set<String> _selectedEventTypes = {};
  final List<String> _serviceCities = [];
  final List<String> _customKeywords = [];

  PartnerProfileModel? _profile;
  List<PartnerDocumentModel> _documents = [];

  PartnerDigiLockerStatusModel? _digiLocker;
  bool _digiLockerLoading = false;
  String? _digiLockerError;
  bool _startingDigiLocker = false;

  String? _uploadingDocType;
  bool _uploadingPortfolio = false;
  String? _uploadMessage;
  bool _uploadMessageIsError = false;

  bool _acceptedTerms = false;
  bool _acceptedPaymentTerms = false;

  bool _editingAfterReject = false;

  @override
  void initState() {
    super.initState();
    _api = widget.api ?? PartnerApiService();
    _filePicker = widget.filePicker ?? pickUploadFile;
    _init();
  }

  @override
  void dispose() {
    for (final c in [
      _fullNameCtrl,
      _emailCtrl,
      _cinCtrl,
      _panCtrl,
      _primaryPhoneCtrl,
      _secondaryPhoneCtrl,
      _backupPhoneCtrl,
      _whatsappCtrl,
      _businessNameCtrl,
      _addressCtrl,
      _cityCtrl,
      _stateCtrl,
      _pincodeCtrl,
      _yearsExpCtrl,
      _bookingTermsCtrl,
      _cancellationPolicyCtrl,
      _instagramCtrl,
      _websiteCtrl,
      _facebookCtrl,
      _categorySearchCtrl,
      _cityInputCtrl,
      _keywordInputCtrl,
    ]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _init() async {
    if (mounted) {
      setState(() {
        _loading = true;
        _loadError = null;
      });
    }
    try {
      final results = await Future.wait([
        widget.categoriesLoader != null
            ? widget.categoriesLoader!()
            : _api.fetchCategories(),
        _api.fetchMyPartner(),
      ]);
      if (!mounted) return;
      final categories = results[0] as List<PartnerCategoryOption>;
      final profile = results[1] as PartnerProfileModel?;
      _applyCategories(categories);
      if (profile != null) {
        _profile = profile;
        _documents = List.of(profile.documents);
        if (profile.digiLocker != null) _digiLocker = profile.digiLocker;
        _prefillFromProfile(profile);
        _showStatusView = profile.status != 'draft';
        if (profile.status == 'rejected') _editingAfterReject = false;
      }
      setState(() => _loading = false);
      _refreshDigiLocker();
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _loadError = e.toString().replaceFirst('Exception: ', '');
      });
    }
  }

  void _applyCategories(List<PartnerCategoryOption> loaded) {
    _categories = loaded.isNotEmpty ? loaded : defaultPartnerCategories;
  }

  void _prefillFromProfile(PartnerProfileModel p) {
    _fullNameCtrl.text = p.fullName;
    _emailCtrl.text = p.email;
    _entityType = p.entityType == 'company' ? 'company' : 'individual';
    _partnerType = p.partnerType == 'venue' ? 'venue' : 'vendor';
    _cinCtrl.text = p.cin;
    _panCtrl.text = p.pan;
    _primaryPhoneCtrl.text = p.primaryPhone;
    _secondaryPhoneCtrl.text = p.secondaryPhone;
    _backupPhoneCtrl.text = p.backupPhone;
    _whatsappCtrl.text = p.whatsapp;
    _businessNameCtrl.text = p.businessName;
    _addressCtrl.text = p.address;
    _cityCtrl.text = p.city;
    _stateCtrl.text = p.state;
    _pincodeCtrl.text = p.pincode;
    _yearsExpCtrl.text = p.yearsExperience > 0 ? '${p.yearsExperience}' : '';
    _bookingTermsCtrl.text = p.bookingTerms;
    _cancellationPolicyCtrl.text = p.cancellationPolicy;
    _instagramCtrl.text = p.socialLinks['instagram'] ?? '';
    _websiteCtrl.text = p.socialLinks['website'] ?? '';
    _facebookCtrl.text = p.socialLinks['facebook'] ?? '';
    _primaryCategoryId = p.primaryCategoryId;
    _primaryCategoryName = p.primaryCategoryName;
    _secondaryCategoryIds
      ..clear()
      ..addAll(p.secondaryCategoryIds);
    _selectedKeywords
      ..clear()
      ..addAll(p.keywords);
    _selectedEventTypes
      ..clear()
      ..addAll(p.eventTypes);
    _serviceCities
      ..clear()
      ..addAll(p.serviceCities);
  }

  PartnerProfileModel _buildProfile({String? statusOverride}) {
    final social = <String, String>{};
    if (_instagramCtrl.text.trim().isNotEmpty) {
      social['instagram'] = _instagramCtrl.text.trim();
    }
    if (_websiteCtrl.text.trim().isNotEmpty) {
      social['website'] = _websiteCtrl.text.trim();
    }
    if (_facebookCtrl.text.trim().isNotEmpty) {
      social['facebook'] = _facebookCtrl.text.trim();
    }
    final categoryName = _primaryCategoryName.isNotEmpty
        ? _primaryCategoryName
        : _categoryNameFor(_primaryCategoryId);
    final keywords = _selectedKeywords.toList();
    return PartnerProfileModel(
      uid: _profile?.uid ?? '',
      partnerId: _profile?.partnerId ?? '',
      partnerType: _partnerType,
      status: statusOverride ?? _profile?.status ?? 'draft',
      fullName: _fullNameCtrl.text.trim(),
      email: _emailCtrl.text.trim(),
      entityType: _entityType,
      cin: _entityType == 'company' ? _cinCtrl.text.trim().toUpperCase() : '',
      pan: _panCtrl.text.trim().toUpperCase(),
      primaryPhone: _primaryPhoneCtrl.text.trim(),
      secondaryPhone: _secondaryPhoneCtrl.text.trim(),
      backupPhone: _backupPhoneCtrl.text.trim(),
      whatsapp: _whatsappCtrl.text.trim(),
      businessName: _businessNameCtrl.text.trim(),
      address: _addressCtrl.text.trim(),
      city: _cityCtrl.text.trim(),
      state: _stateCtrl.text.trim(),
      pincode: _pincodeCtrl.text.trim(),
      yearsExperience: int.tryParse(_yearsExpCtrl.text.trim()) ?? 0,
      serviceCities: List.of(_serviceCities),
      eventTypes: _selectedEventTypes.toList(),
      bookingTerms: _bookingTermsCtrl.text.trim(),
      cancellationPolicy: _cancellationPolicyCtrl.text.trim(),
      socialLinks: social,
      primaryCategoryId: _primaryCategoryId,
      primaryCategoryName: categoryName,
      secondaryCategoryIds: List.of(_secondaryCategoryIds),
      services: keywords,
      keywords: keywords,
      verified: _profile?.verified ?? false,
      listed: _profile?.listed ?? false,
      digiLockerVerified:
          _profile?.digiLockerVerified ?? (_digiLocker?.verified ?? false),
      digiLocker: _digiLocker,
      documents: List.of(_documents),
      rejectionReason: _profile?.rejectionReason,
      submittedAt: _profile?.submittedAt,
      updatedAt: _profile?.updatedAt,
    );
  }

  String _categoryNameFor(String id) {
    for (final cat in _categories) {
      if (cat.id == id) return cat.name;
    }
    return '';
  }

  List<String> _categorySubCategories() {
    final ids = <String>{
      if (_primaryCategoryId.isNotEmpty) _primaryCategoryId,
      ..._secondaryCategoryIds,
    };
    final chips = <String>{};
    for (final cat in _categories) {
      if (ids.contains(cat.id)) chips.addAll(cat.subCategories);
    }
    chips.addAll(_customKeywords);
    return chips.toList();
  }

  bool _hasAnyCategoryMatching(List<String> terms) {
    final haystack = [
      _primaryCategoryName,
      _categoryNameFor(_primaryCategoryId),
      ..._secondaryCategoryIds.map(_categoryNameFor),
      ..._selectedKeywords,
    ].join(' ').toLowerCase();
    return terms.any(haystack.contains);
  }

  bool get _looksLikeVenue {
    if (_partnerType == 'venue') return true;
    final selectedIds = <String>{
      if (_primaryCategoryId.isNotEmpty) _primaryCategoryId,
      ..._secondaryCategoryIds,
    };
    if (_categories.any(
      (c) => selectedIds.contains(c.id) && c.kind == 'venue',
    )) {
      return true;
    }
    return _hasAnyCategoryMatching([
      'venue',
      'banquet',
      'hall',
      'lawn',
      'resort',
      'hotel',
      'convention',
      'farmhouse',
    ]);
  }

  List<_DocRequirement> _documentRequirements() {
    final docs = <_DocRequirement>[
      const _DocRequirement('gst', 'GST certificate', 'GST registration certificate'),
      const _DocRequirement('trade_license', 'Trade licence', 'Shop & establishment / trade licence'),
    ];
    if (_hasAnyCategoryMatching([
      'cater',
      'food',
      'bar',
      'beverage',
      'tiffin',
      'dessert',
      'live counter',
    ])) {
      docs.add(
        const _DocRequirement('fssai', 'FSSAI licence', 'Food safety licence for catering / food service'),
      );
    }
    if (_hasAnyCategoryMatching(['security', 'bouncer', 'guard', 'crowd'])) {
      docs.add(
        const _DocRequirement('psara', 'PSARA licence', 'Private security agency licence'),
      );
    }
    if (_hasAnyCategoryMatching(['drone', 'aerial'])) {
      docs.add(
        const _DocRequirement('dgca', 'DGCA drone permission', 'DGCA registration / UIN for drone operations'),
      );
    }
    if (_hasAnyCategoryMatching(['transport', 'vehicle', 'car', 'bus', 'tempo', 'buggy'])) {
      docs.add(
        const _DocRequirement('vehicle_rc', 'Vehicle RC', 'Registration certificate for commercial vehicles'),
      );
    }
    if (_looksLikeVenue) {
      docs.add(
        const _DocRequirement('fire_permission', 'Fire permission / NOC', 'Fire safety NOC for the venue'),
      );
    }
    return docs;
  }

  PartnerDocumentModel? _documentOfType(String type) {
    for (final d in _documents) {
      if (d.type == type) return d;
    }
    return null;
  }

  Future<void> _refreshDigiLocker() async {
    if (mounted) {
      setState(() {
        _digiLockerLoading = true;
        _digiLockerError = null;
      });
    }
    try {
      final status = await _api.fetchDigiLockerStatus();
      if (!mounted) return;
      setState(() {
        _digiLocker = status;
        _digiLockerLoading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _digiLockerLoading = false;
        _digiLockerError = e.toString().replaceFirst('Exception: ', '');
      });
    }
  }

  Future<void> _startDigiLocker() async {
    if (_startingDigiLocker) return;
    setState(() => _startingDigiLocker = true);
    try {
      final status = await _api.startDigiLocker();
      if (!mounted) return;
      setState(() {
        _digiLocker = status;
        _startingDigiLocker = false;
      });
      if (!status.configured) {
        _showMessage(digiLockerNotConfiguredMessage, isError: false);
      } else if (status.startUrl != null && status.startUrl!.isNotEmpty) {
        if (!mounted) return;
        await showDialog<void>(
          context: context,
          builder: (ctx) => AlertDialog(
            title: const Text('Connect DigiLocker'),
            content: SelectableText(
              'Open this secure DigiLocker link to complete verification:\n\n${status.startUrl}',
              style: const TextStyle(color: AppColors.textSecondary, height: 1.4),
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.of(ctx).pop(),
                child: const Text('Close'),
              ),
            ],
          ),
        );
      } else {
        _showMessage(status.displayMessage, isError: false);
      }
    } catch (e) {
      if (!mounted) return;
      setState(() => _startingDigiLocker = false);
      _showMessage(e.toString().replaceFirst('Exception: ', ''), isError: true);
    }
  }

  Future<void> _pickAndUpload({
    required String type,
    required String label,
    required List<String> allowedExtensions,
    required int maxBytes,
  }) async {
    if (!mounted) return;
    setState(() {
      if (type == 'portfolio') {
        _uploadingPortfolio = true;
      } else {
        _uploadingDocType = type;
      }
      _uploadMessage = null;
      _uploadMessageIsError = false;
    });
    try {
      final picked = await _filePicker(
        allowedExtensions: allowedExtensions,
        maxBytes: maxBytes,
      );
      if (picked == null) {
        if (mounted) {
          setState(() {
            _uploadingDocType = null;
            _uploadingPortfolio = false;
          });
        }
        return;
      }
      final doc = await _api.uploadDocument(
        type: type,
        file: picked,
        label: label,
        categoryId: _primaryCategoryId.isEmpty ? null : _primaryCategoryId,
      );
      if (!mounted) return;
      setState(() {
        _documents.removeWhere((d) => d.type == type);
        _documents.add(doc);
        _uploadingDocType = null;
        _uploadingPortfolio = false;
        _uploadMessage = '${doc.fileName.isNotEmpty ? doc.fileName : picked.name} uploaded.';
        _uploadMessageIsError = false;
      });
    } on FilePickException catch (e) {
      if (!mounted) return;
      setState(() {
        _uploadingDocType = null;
        _uploadingPortfolio = false;
        _uploadMessage = e.message;
        _uploadMessageIsError = true;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _uploadingDocType = null;
        _uploadingPortfolio = false;
        _uploadMessage = e.toString().replaceFirst('Exception: ', '');
        _uploadMessageIsError = true;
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

  Future<bool> _saveDraft() async {
    setState(() {
      _saving = true;
      _stepError = null;
    });
    try {
      final profile = _buildProfile(statusOverride: _profile?.status ?? 'draft');
      final saved = await _api.registerPartner(profile);
      if (!mounted) return false;
      setState(() {
        _profile = saved;
        _saving = false;
      });
      return true;
    } catch (e) {
      if (!mounted) return false;
      setState(() {
        _saving = false;
        _stepError = e.toString().replaceFirst('Exception: ', '');
      });
      return false;
    }
  }

  Future<void> _handleContinue() async {
    if (_saving) return;
    if (_step == 0) {
      final valid = _step1FormKey.currentState?.validate() ?? false;
      final missing = <String>[];
      if (_serviceCities.isEmpty) missing.add('Select at least one service city');
      if (_selectedEventTypes.isEmpty) missing.add('Select at least one event type');
      if (!valid || missing.isNotEmpty) {
        setState(() {
          _stepError = missing.isNotEmpty
              ? missing.join(' • ')
              : 'Please fix the highlighted fields.';
        });
        return;
      }
      final ok = await _saveDraft();
      if (ok && mounted) {
        setState(() {
          _step = 1;
          _stepError = null;
        });
      }
    } else if (_step == 1) {
      if (_primaryCategoryId.trim().isEmpty) {
        setState(() => _stepError = 'Select a primary category to continue.');
        return;
      }
      final ok = await _saveDraft();
      if (ok && mounted) {
        setState(() {
          _step = 2;
          _stepError = null;
        });
        await _refreshDigiLocker();
      }
    }
  }

  Future<void> _submitApplication() async {
    if (_submitting) return;
    if (!_acceptedTerms) {
      setState(() => _stepError = 'Please accept the Terms & Conditions and Privacy Policy.');
      return;
    }
    if (!_acceptedPaymentTerms) {
      setState(
        () => _stepError =
            'Please accept the cancellation and payment terms to submit.',
      );
      return;
    }
    if (_primaryCategoryId.trim().isEmpty) {
      setState(() {
        _step = 1;
        _stepError = 'Select a primary category before submitting.';
      });
      return;
    }
    setState(() {
      _submitting = true;
      _stepError = null;
    });
    try {
      final draft = _buildProfile();
      final saved = await _api.registerPartner(draft);
      final submitted = await _api.submitApplication(saved);
      if (!mounted) return;
      setState(() {
        _profile = submitted;
        _submitting = false;
        _showStatusView = true;
        _editingAfterReject = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _stepError = e.toString().replaceFirst('Exception: ', '');
      });
    }
  }

  Future<void> _refreshStatus() async {
    try {
      final profile = await _api.fetchMyPartner();
      if (!mounted) return;
      setState(() {
        if (profile != null) {
          _profile = profile;
          _documents = List.of(profile.documents);
          if (profile.digiLocker != null) _digiLocker = profile.digiLocker;
        }
        _showStatusView = true;
      });
    } catch (e) {
      _showMessage(e.toString().replaceFirst('Exception: ', ''), isError: true);
    }
  }

  void _startResubmit() {
    final profile = _profile;
    if (profile != null) _prefillFromProfile(profile);
    setState(() {
      _step = 0;
      _showStatusView = false;
      _editingAfterReject = true;
      _stepError = null;
      _acceptedTerms = false;
      _acceptedPaymentTerms = false;
    });
    _refreshDigiLocker();
  }

  bool get _showingStatus =>
      !_loading && _showStatusView && _profile != null && !_editingAfterReject;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        backgroundColor: AppColors.background,
        elevation: 0,
        title: const Text('Partner Onboarding'),
        actions: [
          IconButton(
            key: const Key('partner_onboarding_refresh_button'),
            tooltip: 'Refresh status',
            icon: const Icon(Icons.refresh_rounded, color: AppColors.primary),
            onPressed: _loading ? null : _init,
          ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _buildBody(),
      bottomNavigationBar: (!_loading && !_showingStatus)
          ? _buildBottomBar()
          : null,
    );
  }

  Widget _buildBody() {
    if (_showingStatus) {
      return _buildStatusView(_profile!);
    }
    return Column(
      children: [
        _buildProgressHeader(),
        if (_loadError != null)
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
            child: _buildBanner(
              'Could not load your saved application: $_loadError',
              AppColors.warning,
            ),
          ),
        Expanded(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(16, 14, 16, 32),
            child: Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 820),
                child: switch (_step) {
                  0 => _buildStep1Profile(),
                  1 => _buildStep2Category(),
                  _ => _buildStep3Verification(),
                },
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildProgressHeader() {
    const titles = ['Profile', 'Category', 'Verification'];
    return Container(
      width: double.infinity,
      decoration: const BoxDecoration(
        color: AppColors.surface,
        border: Border(bottom: BorderSide(color: AppColors.glassBorder)),
      ),
      padding: const EdgeInsets.fromLTRB(16, 10, 16, 12),
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 820),
          child: Column(
            children: [
              Row(
                children: [
                  for (var i = 0; i < 3; i++) ...[
                    if (i > 0) const SizedBox(width: 8),
                    Expanded(
                      child: InkWell(
                        key: Key('onboarding_step_$i'),
                        borderRadius: BorderRadius.circular(8),
                        onTap: i < _step
                            ? () => setState(() {
                                _step = i;
                                _stepError = null;
                              })
                            : null,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Container(
                              height: 4,
                              decoration: BoxDecoration(
                                color: i <= _step
                                    ? AppColors.primary
                                    : AppColors.surfaceHighlight,
                                borderRadius: BorderRadius.circular(2),
                              ),
                            ),
                            const SizedBox(height: 6),
                            Text(
                              '${i + 1}. ${titles[i]}',
                              style: TextStyle(
                                fontSize: 12,
                                fontWeight: i == _step
                                    ? FontWeight.w700
                                    : FontWeight.w500,
                                color: i <= _step
                                    ? AppColors.textPrimary
                                    : AppColors.textSecondary,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ],
              ),
              const SizedBox(height: 8),
              Align(
                alignment: Alignment.centerLeft,
                child: Text(
                  'Step ${_step + 1} of 3 · ${titles[_step]}',
                  style: const TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w700,
                    color: AppColors.textPrimary,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildBottomBar() {
    final isLast = _step == 2;
    return Container(
      decoration: const BoxDecoration(
        color: AppColors.surface,
        border: Border(top: BorderSide(color: AppColors.glassBorder)),
      ),
      padding: const EdgeInsets.fromLTRB(16, 10, 16, 10),
      child: SafeArea(
        top: false,
        child: Center(
          heightFactor: 1,
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 820),
            child: Row(
              children: [
                if (_step > 0)
                  OutlinedButton.icon(
                    key: const Key('partner_onboarding_back_button'),
                    onPressed: _saving || _submitting
                        ? null
                        : () => setState(() {
                            _step -= 1;
                            _stepError = null;
                          }),
                    icon: const Icon(Icons.arrow_back_rounded, size: 18),
                    label: const Text('Back'),
                  ),
                if (_step > 0) const SizedBox(width: 10),
                Expanded(
                  child: ElevatedButton(
                    key: Key(
                      isLast
                          ? 'partner_onboarding_submit_button'
                          : 'partner_onboarding_continue_button',
                    ),
                    onPressed: _saving || _submitting
                        ? null
                        : (isLast ? _submitApplication : _handleContinue),
                    child: _saving || _submitting
                        ? const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              color: Colors.black,
                            ),
                          )
                        : Text(
                            isLast
                                ? 'Submit application'
                                : 'Save & continue',
                          ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildBanner(String message, Color color) {
    return Container(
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

  Widget _sectionTitle(String title, String subtitle) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          title,
          style: const TextStyle(
            fontSize: 15,
            fontWeight: FontWeight.w700,
            color: AppColors.textPrimary,
          ),
        ),
        const SizedBox(height: 4),
        Text(
          subtitle,
          style: const TextStyle(
            fontSize: 12.5,
            color: AppColors.textSecondary,
            height: 1.4,
          ),
        ),
      ],
    );
  }

  Widget _fieldLabel(String label, {bool required = false}) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Text.rich(
        TextSpan(
          text: label,
          style: const TextStyle(
            fontSize: 12.5,
            fontWeight: FontWeight.w600,
            color: AppColors.textPrimary,
          ),
          children: [
            if (required)
              const TextSpan(
                text: ' *',
                style: TextStyle(color: AppColors.primary),
              ),
          ],
        ),
      ),
    );
  }

  Widget _textField({
    required String fieldKey,
    required TextEditingController controller,
    required String label,
    String? hint,
    bool required = false,
    int maxLines = 1,
    TextInputType? keyboardType,
    TextCapitalization capitalization = TextCapitalization.none,
    String? Function(String?)? validator,
    bool enabled = true,
  }) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _fieldLabel(label, required: required),
        TextFormField(
          key: Key(fieldKey),
          controller: controller,
          enabled: enabled,
          maxLines: maxLines,
          keyboardType: keyboardType,
          textCapitalization: capitalization,
          validator: validator,
          style: const TextStyle(color: AppColors.textPrimary, fontSize: 14),
          decoration: InputDecoration(hintText: hint),
        ),
      ],
    );
  }

  String? _requiredValidator(String? value, String message) {
    if (value == null || value.trim().isEmpty) return message;
    return null;
  }

  String? _phoneValidator(String? value, String label) {
    final text = value?.trim() ?? '';
    final pretty = label.isEmpty
        ? label
        : '${label[0].toUpperCase()}${label.substring(1)}';
    if (text.isEmpty) return '$pretty is required';
    final digits = text.replaceAll(RegExp(r'[^0-9]'), '');
    if (digits.length < 10) return 'Enter a valid $label';
    return null;
  }

  // ── Step 1: Profile ─────────────────────────────────────────────────────

  Widget _buildStep1Profile() {
    return Form(
      key: _step1FormKey,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _sectionTitle(
            'Business profile',
            'Tell us who you are and how clients can reach your team.',
          ),
          if (_stepError != null) ...[
            const SizedBox(height: 12),
            _buildBanner(_stepError!, AppColors.error),
          ],
          const SizedBox(height: 16),
          _textField(
            fieldKey: 'field_full_name',
            controller: _fullNameCtrl,
            label: 'Full name / contact person',
            hint: 'e.g. Deepankar Gupta',
            required: true,
            capitalization: TextCapitalization.words,
            validator: (v) => _requiredValidator(v, 'Full name is required'),
          ),
          const SizedBox(height: 14),
          _textField(
            fieldKey: 'field_email',
            controller: _emailCtrl,
            label: 'Email',
            hint: 'you@business.com',
            required: true,
            keyboardType: TextInputType.emailAddress,
            validator: (v) {
              final text = v?.trim() ?? '';
              if (text.isEmpty) return 'Email is required';
              if (!RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(text)) {
                return 'Enter a valid email address';
              }
              return null;
            },
          ),
          const SizedBox(height: 14),
          _fieldLabel('Entity type', required: true),
          Row(
            children: [
              Expanded(
                child: _choiceTile(
                  key: const Key('entity_type_individual'),
                  label: 'Individual',
                  subtitle: 'Proprietor / freelancer',
                  selected: _entityType == 'individual',
                  onTap: () => setState(() => _entityType = 'individual'),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: _choiceTile(
                  key: const Key('entity_type_company'),
                  label: 'Company',
                  subtitle: 'Registered business',
                  selected: _entityType == 'company',
                  onTap: () => setState(() => _entityType = 'company'),
                ),
              ),
            ],
          ),
          if (_entityType == 'company') ...[
            const SizedBox(height: 14),
            _textField(
              fieldKey: 'field_cin',
              controller: _cinCtrl,
              label: 'CIN (Corporate Identity Number)',
              hint: 'e.g. U74999MH2020PTC123456',
              required: true,
              capitalization: TextCapitalization.characters,
              validator: (v) {
                if (_entityType != 'company') return null;
                return _requiredValidator(v, 'CIN is required for companies');
              },
            ),
          ],
          const SizedBox(height: 14),
          _textField(
            fieldKey: 'field_pan',
            controller: _panCtrl,
            label: _entityType == 'company' ? 'Company PAN' : 'PAN',
            hint: 'e.g. ABCDE1234F',
            required: true,
            capitalization: TextCapitalization.characters,
            validator: (v) {
              final text = (v ?? '').trim().toUpperCase();
              if (text.isEmpty) return 'PAN is required';
              if (!RegExp(r'^[A-Z]{5}[0-9]{4}[A-Z]$').hasMatch(text)) {
                return 'Enter a valid 10-character PAN (e.g. ABCDE1234F)';
              }
              return null;
            },
          ),
          const SizedBox(height: 18),
          _sectionTitle(
            'Contact numbers',
            'All three phone numbers are mandatory — primary, secondary and backup.',
          ),
          const SizedBox(height: 12),
          _textField(
            fieldKey: 'field_primary_phone',
            controller: _primaryPhoneCtrl,
            label: 'Primary phone',
            hint: '+91 98765 43210',
            required: true,
            keyboardType: TextInputType.phone,
            validator: (v) => _phoneValidator(v, 'primary phone'),
          ),
          const SizedBox(height: 14),
          _textField(
            fieldKey: 'field_secondary_phone',
            controller: _secondaryPhoneCtrl,
            label: 'Secondary phone',
            hint: '+91 98765 43211',
            required: true,
            keyboardType: TextInputType.phone,
            validator: (v) => _phoneValidator(v, 'secondary phone'),
          ),
          const SizedBox(height: 14),
          _textField(
            fieldKey: 'field_backup_phone',
            controller: _backupPhoneCtrl,
            label: 'Backup phone',
            hint: '+91 98765 43212',
            required: true,
            keyboardType: TextInputType.phone,
            validator: (v) => _phoneValidator(v, 'backup phone'),
          ),
          const SizedBox(height: 14),
          _textField(
            fieldKey: 'field_whatsapp',
            controller: _whatsappCtrl,
            label: 'WhatsApp number (optional)',
            hint: 'Same as primary if left blank',
            keyboardType: TextInputType.phone,
          ),
          const SizedBox(height: 18),
          _sectionTitle('Business details', 'Used on your public partner listing once approved.'),
          const SizedBox(height: 12),
          _textField(
            fieldKey: 'field_business_name',
            controller: _businessNameCtrl,
            label: 'Business name',
            hint: 'e.g. Royal Catering',
            required: true,
            capitalization: TextCapitalization.words,
            validator: (v) => _requiredValidator(v, 'Business name is required'),
          ),
          const SizedBox(height: 14),
          _textField(
            fieldKey: 'field_address',
            controller: _addressCtrl,
            label: 'Address',
            hint: 'Street, building, area',
            required: true,
            maxLines: 2,
            validator: (v) => _requiredValidator(v, 'Address is required'),
          ),
          const SizedBox(height: 14),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: _textField(
                  fieldKey: 'field_city',
                  controller: _cityCtrl,
                  label: 'City',
                  hint: 'e.g. Raipur',
                  required: true,
                  validator: (v) => _requiredValidator(v, 'City is required'),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: _textField(
                  fieldKey: 'field_state',
                  controller: _stateCtrl,
                  label: 'State',
                  hint: 'e.g. Chhattisgarh',
                  required: true,
                  validator: (v) => _requiredValidator(v, 'State is required'),
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: _textField(
                  fieldKey: 'field_pincode',
                  controller: _pincodeCtrl,
                  label: 'Pincode',
                  hint: '6 digits',
                  required: true,
                  keyboardType: TextInputType.number,
                  validator: (v) {
                    final text = v?.trim() ?? '';
                    if (!RegExp(r'^\d{6}$').hasMatch(text)) {
                      return 'Enter a valid 6-digit pincode';
                    }
                    return null;
                  },
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: _textField(
                  fieldKey: 'field_years_experience',
                  controller: _yearsExpCtrl,
                  label: 'Years of experience',
                  hint: 'e.g. 5',
                  keyboardType: TextInputType.number,
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          _buildTagEditor(
            label: 'Service cities',
            required: true,
            hint: 'Add a city and press Add',
            inputKey: 'service_city_input',
            addButtonKey: 'add_service_city_button',
            controller: _cityInputCtrl,
            values: _serviceCities,
            onAdd: (value) {
              if (!_serviceCities.contains(value)) {
                setState(() => _serviceCities.add(value));
              }
            },
            onRemove: (value) => setState(() => _serviceCities.remove(value)),
          ),
          const SizedBox(height: 16),
          _fieldLabel('Event types', required: true),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: partnerEventTypes.map((type) {
              final selected = _selectedEventTypes.contains(type);
              return FilterChip(
                key: Key('event_type_${type.toLowerCase().replaceAll(' ', '_')}'),
                label: Text(type),
                selected: selected,
                onSelected: (value) {
                  setState(() {
                    if (value) {
                      _selectedEventTypes.add(type);
                    } else {
                      _selectedEventTypes.remove(type);
                    }
                  });
                },
              );
            }).toList(),
          ),
          const SizedBox(height: 18),
          _sectionTitle('Commercial terms', 'Booking terms and cancellation policy shown to clients.'),
          const SizedBox(height: 12),
          _textField(
            fieldKey: 'field_booking_terms',
            controller: _bookingTermsCtrl,
            label: 'Booking terms',
            hint: 'Advance %, balance due date, inclusions',
            required: true,
            maxLines: 2,
            validator: (v) => _requiredValidator(v, 'Booking terms are required'),
          ),
          const SizedBox(height: 14),
          _textField(
            fieldKey: 'field_cancellation_policy',
            controller: _cancellationPolicyCtrl,
            label: 'Cancellation policy',
            hint: 'e.g. 50% refund if cancelled 14+ days before the event',
            required: true,
            maxLines: 2,
            validator: (v) => _requiredValidator(v, 'Cancellation policy is required'),
          ),
          const SizedBox(height: 18),
          _sectionTitle('Social links (optional)', 'Helps clients verify your work.'),
          const SizedBox(height: 12),
          _textField(
            fieldKey: 'field_instagram',
            controller: _instagramCtrl,
            label: 'Instagram URL',
            hint: 'https://instagram.com/...',
            keyboardType: TextInputType.url,
          ),
          const SizedBox(height: 14),
          _textField(
            fieldKey: 'field_website',
            controller: _websiteCtrl,
            label: 'Website',
            hint: 'https://...',
            keyboardType: TextInputType.url,
          ),
          const SizedBox(height: 14),
          _textField(
            fieldKey: 'field_facebook',
            controller: _facebookCtrl,
            label: 'Facebook URL',
            hint: 'https://facebook.com/...',
            keyboardType: TextInputType.url,
          ),
        ],
      ),
    );
  }

  Widget _choiceTile({
    required Key key,
    required String label,
    required String subtitle,
    required bool selected,
    required VoidCallback onTap,
  }) {
    return Material(
      key: key,
      color: selected
          ? AppColors.primary.withValues(alpha: 0.14)
          : AppColors.surface,
      borderRadius: BorderRadius.circular(12),
      child: InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(12),
            border: Border.all(
              color: selected ? AppColors.primary : AppColors.glassBorder,
              width: selected ? 1.5 : 1,
            ),
          ),
          child: Row(
            children: [
              Icon(
                selected
                    ? Icons.radio_button_checked_rounded
                    : Icons.radio_button_off_rounded,
                size: 18,
                color: selected ? AppColors.primary : AppColors.textSecondary,
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      label,
                      style: TextStyle(
                        fontSize: 13.5,
                        fontWeight: FontWeight.w600,
                        color: selected
                            ? AppColors.textPrimary
                            : AppColors.textSecondary,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      subtitle,
                      style: const TextStyle(
                        fontSize: 11.5,
                        color: AppColors.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildTagEditor({
    required String label,
    required String hint,
    required String inputKey,
    required String addButtonKey,
    required TextEditingController controller,
    required List<String> values,
    required ValueChanged<String> onAdd,
    required ValueChanged<String> onRemove,
    bool required = false,
  }) {
    void add() {
      final text = controller.text.trim();
      if (text.isEmpty) return;
      onAdd(text);
      controller.clear();
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _fieldLabel(label, required: required),
        Row(
          children: [
            Expanded(
              child: TextField(
                key: Key(inputKey),
                controller: controller,
                style: const TextStyle(color: AppColors.textPrimary, fontSize: 14),
                onSubmitted: (_) => add(),
                decoration: InputDecoration(hintText: hint, isDense: true),
              ),
            ),
            const SizedBox(width: 8),
            OutlinedButton(
              key: Key(addButtonKey),
              onPressed: add,
              child: const Text('Add'),
            ),
          ],
        ),
        if (values.isNotEmpty) ...[
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: values.map((value) {
              return InputChip(
                label: Text(value),
                onDeleted: () => onRemove(value),
              );
            }).toList(),
          ),
        ],
      ],
    );
  }

  // ── Step 2: Category ────────────────────────────────────────────────────

  Widget _buildStep2Category() {
    final query = _categorySearchCtrl.text.trim().toLowerCase();
    final filtered = _categories.where((cat) {
      if (query.isEmpty) return true;
      return cat.name.toLowerCase().contains(query) ||
          cat.subCategories.any((s) => s.toLowerCase().contains(query));
    }).toList();
    final subChips = _categorySubCategories();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _sectionTitle(
          'What do you offer?',
          'Choose whether you are a venue or a vendor, then pick your primary category.',
        ),
        if (_stepError != null) ...[
          const SizedBox(height: 12),
          _buildBanner(_stepError!, AppColors.error),
        ],
        const SizedBox(height: 14),
        _fieldLabel('Partner mode', required: true),
        Row(
          children: [
            Expanded(
              child: _choiceTile(
                key: const Key('partner_type_vendor'),
                label: 'Vendor',
                subtitle: 'Services, equipment, catering, decor…',
                selected: _partnerType == 'vendor',
                onTap: () => setState(() => _partnerType = 'vendor'),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: _choiceTile(
                key: const Key('partner_type_venue'),
                label: 'Venue',
                subtitle: 'Banquet, lawn, resort, hall…',
                selected: _partnerType == 'venue',
                onTap: () => setState(() => _partnerType = 'venue'),
              ),
            ),
          ],
        ),
        const SizedBox(height: 16),
        TextField(
          key: const Key('category_search_field'),
          controller: _categorySearchCtrl,
          onChanged: (_) => setState(() {}),
          style: const TextStyle(color: AppColors.textPrimary, fontSize: 14),
          decoration: const InputDecoration(
            hintText: 'Search categories (e.g. catering, venue, decor)',
            prefixIcon: Icon(Icons.search_rounded, size: 20),
          ),
        ),
        const SizedBox(height: 14),
        Row(
          children: [
            const Expanded(
              child: Text(
                'Categories',
                style: TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textPrimary,
                ),
              ),
            ),
            Text(
              'Primary category required',
              style: TextStyle(
                fontSize: 11.5,
                color: _primaryCategoryId.isEmpty
                    ? AppColors.warning
                    : AppColors.success,
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),
        if (filtered.isEmpty)
          const Padding(
            padding: EdgeInsets.symmetric(vertical: 16),
            child: Text(
              'No categories match your search.',
              style: TextStyle(color: AppColors.textSecondary, fontSize: 13),
            ),
          )
        else
          LayoutBuilder(
            builder: (context, constraints) {
              final width = constraints.maxWidth;
              final columns = width >= 640 ? 2 : 1;
              final cardWidth = (width - (columns - 1) * 10) / columns;
              return Wrap(
                spacing: 10,
                runSpacing: 10,
                children: filtered.map((cat) {
                  return SizedBox(
                    width: cardWidth,
                    child: _buildCategoryCard(cat),
                  );
                }).toList(),
              );
            },
          ),
        const SizedBox(height: 18),
        if (_selectedCategoryPairs().isNotEmpty) ...[
          _fieldLabel('Selected categories'),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final pair in _selectedCategoryPairs())
                Chip(
                  avatar: Icon(
                    pair.isPrimary
                        ? Icons.star_rounded
                        : Icons.check_circle_outline_rounded,
                    size: 16,
                    color: pair.isPrimary ? Colors.black : AppColors.primary,
                  ),
                  label: Text(
                    pair.isPrimary ? '${pair.name} (Primary)' : '${pair.name} (Secondary)',
                    style: TextStyle(
                      color: pair.isPrimary ? Colors.black : AppColors.textPrimary,
                      fontSize: 12,
                    ),
                  ),
                  backgroundColor: pair.isPrimary
                      ? AppColors.primary
                      : AppColors.surfaceLighter,
                  onDeleted: pair.isPrimary
                      ? null
                      : () => setState(() {
                          _secondaryCategoryIds.remove(pair.id);
                          _selectedKeywords.removeWhere(
                            (k) => !_categorySubCategories().contains(k),
                          );
                        }),
                ),
            ],
          ),
          const SizedBox(height: 16),
        ],
        _fieldLabel('Sub-categories / keywords', required: false),
        if (subChips.isEmpty)
          const Text(
            'Select a category to see sub-category chips, or add your own keyword below.',
            style: TextStyle(fontSize: 12, color: AppColors.textSecondary),
          )
        else
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: subChips.map((kw) {
              final selected = _selectedKeywords.contains(kw);
              return FilterChip(
                key: Key('keyword_chip_${kw.toLowerCase().replaceAll(' ', '_')}'),
                label: Text(kw),
                selected: selected,
                onSelected: (value) {
                  setState(() {
                    if (value) {
                      _selectedKeywords.add(kw);
                    } else {
                      _selectedKeywords.remove(kw);
                    }
                  });
                },
              );
            }).toList(),
          ),
        const SizedBox(height: 10),
        Row(
          children: [
            Expanded(
              child: TextField(
                key: const Key('keyword_input'),
                controller: _keywordInputCtrl,
                style: const TextStyle(color: AppColors.textPrimary, fontSize: 14),
                decoration: const InputDecoration(
                  hintText: 'Add a custom keyword / service',
                  isDense: true,
                ),
                onSubmitted: (_) => _addCustomKeyword(),
              ),
            ),
            const SizedBox(width: 8),
            OutlinedButton(
              key: const Key('add_keyword_button'),
              onPressed: _addCustomKeyword,
              child: const Text('Add'),
            ),
          ],
        ),
        const SizedBox(height: 18),
        _fieldLabel('Event types you serve', required: false),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: partnerEventTypes.map((type) {
            final selected = _selectedEventTypes.contains(type);
            return FilterChip(
              key: Key('step2_event_type_${type.toLowerCase().replaceAll(' ', '_')}'),
              label: Text(type),
              selected: selected,
              onSelected: (value) {
                setState(() {
                  if (value) {
                    _selectedEventTypes.add(type);
                  } else {
                    _selectedEventTypes.remove(type);
                  }
                });
              },
            );
          }).toList(),
        ),
      ],
    );
  }

  void _addCustomKeyword() {
    final text = _keywordInputCtrl.text.trim();
    if (text.isEmpty) return;
    setState(() {
      if (!_customKeywords.contains(text)) _customKeywords.add(text);
      _selectedKeywords.add(text);
      _keywordInputCtrl.clear();
    });
  }

  List<({String id, String name, bool isPrimary})> _selectedCategoryPairs() {
    final pairs = <({String id, String name, bool isPrimary})>[];
    if (_primaryCategoryId.isNotEmpty) {
      pairs.add((
        id: _primaryCategoryId,
        name: _categoryNameFor(_primaryCategoryId),
        isPrimary: true,
      ));
    }
    for (final id in _secondaryCategoryIds) {
      if (id == _primaryCategoryId) continue;
      pairs.add((id: id, name: _categoryNameFor(id), isPrimary: false));
    }
    return pairs;
  }

  Widget _buildCategoryCard(PartnerCategoryOption cat) {
    final isPrimary = _primaryCategoryId == cat.id;
    final isSecondary = _secondaryCategoryIds.contains(cat.id);
    return Material(
      color: isPrimary
          ? AppColors.primary.withValues(alpha: 0.14)
          : AppColors.surface,
      borderRadius: BorderRadius.circular(12),
      child: InkWell(
        key: Key('category_card_${cat.id}'),
        borderRadius: BorderRadius.circular(12),
        onTap: () {
          setState(() {
            _primaryCategoryId = cat.id;
            _primaryCategoryName = cat.name;
            _secondaryCategoryIds.remove(cat.id);
            _stepError = null;
          });
        },
        child: Container(
          padding: const EdgeInsets.fromLTRB(12, 10, 8, 10),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(12),
            border: Border.all(
              color: isPrimary || isSecondary
                  ? AppColors.primary
                  : AppColors.glassBorder,
              width: isPrimary ? 1.6 : 1,
            ),
          ),
          child: Row(
            children: [
              Icon(
                cat.kind == 'venue'
                    ? Icons.apartment_rounded
                    : Icons.storefront_rounded,
                size: 20,
                color: isPrimary ? AppColors.primary : AppColors.textSecondary,
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      cat.name,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                        color: AppColors.textPrimary,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      isPrimary
                          ? 'Primary category'
                          : isSecondary
                          ? 'Secondary category'
                          : cat.kind == 'venue'
                          ? 'Venue · tap to set primary'
                          : 'Vendor / service · tap to set primary',
                      style: TextStyle(
                        fontSize: 11,
                        color: isPrimary || isSecondary
                            ? AppColors.primary
                            : AppColors.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
              TextButton(
                key: Key('secondary_toggle_${cat.id}'),
                onPressed: isPrimary
                    ? null
                    : () {
                        setState(() {
                          if (isSecondary) {
                            _secondaryCategoryIds.remove(cat.id);
                          } else {
                            _secondaryCategoryIds.add(cat.id);
                          }
                        });
                      },
                child: Text(
                  isPrimary
                      ? 'Primary'
                      : isSecondary
                      ? 'Remove'
                      : '+ Secondary',
                  style: const TextStyle(fontSize: 11.5),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  // ── Step 3: Verification ────────────────────────────────────────────────

  Widget _buildStep3Verification() {
    final requirements = _documentRequirements();
    final portfolioDocs = _documents.where((d) => d.type == 'portfolio').toList();
    final portfolioDoc = portfolioDocs.isNotEmpty ? portfolioDocs.first : null;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _sectionTitle(
          'Verification & documents',
          'Connect DigiLocker or upload documents for admin verification.',
        ),
        if (_stepError != null) ...[
          const SizedBox(height: 12),
          _buildBanner(_stepError!, AppColors.error),
        ],
        const SizedBox(height: 16),
        _buildDigiLockerCard(),
        const SizedBox(height: 18),
        _sectionTitle(
          'Documents',
          'Upload clear PDF or image copies. Requirements depend on your selected categories.',
        ),
        const SizedBox(height: 10),
        ...requirements.map(_buildDocumentTile),
        const SizedBox(height: 18),
        _sectionTitle(
          'Portfolio (PDF or PPT, up to 15 MB)',
          'Share a deck or catalogue showcasing your best work.',
        ),
        const SizedBox(height: 10),
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: AppColors.glassBorder),
          ),
          child: Row(
            children: [
              const Icon(Icons.picture_as_pdf_outlined, color: AppColors.primary),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      portfolioDoc != null
                          ? portfolioDoc.fileName
                          : 'No portfolio uploaded yet',
                      style: const TextStyle(
                        color: AppColors.textPrimary,
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      portfolioDoc != null
                          ? 'Uploaded${portfolioDoc.uploadedAt != null ? ' · ${portfolioDoc.uploadedAt!.year}-${portfolioDoc.uploadedAt!.month.toString().padLeft(2, '0')}-${portfolioDoc.uploadedAt!.day.toString().padLeft(2, '0')}' : ''}'
                          : 'PDF, PPT or PPTX · max 15 MB',
                      style: const TextStyle(
                        color: AppColors.textSecondary,
                        fontSize: 12,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              OutlinedButton(
                key: const Key('upload_portfolio_button'),
                onPressed: _uploadingPortfolio
                    ? null
                    : () => _pickAndUpload(
                        type: 'portfolio',
                        label: 'Portfolio',
                        allowedExtensions: const ['pdf', 'ppt', 'pptx'],
                        maxBytes: 15 * 1024 * 1024,
                      ),
                child: Text(
                  _uploadingPortfolio
                      ? 'Uploading…'
                      : portfolioDoc != null
                      ? 'Replace'
                      : 'Upload',
                ),
              ),
            ],
          ),
        ),
        if (_uploadMessage != null) ...[
          const SizedBox(height: 10),
          _buildBanner(
            _uploadMessage!,
            _uploadMessageIsError ? AppColors.error : AppColors.success,
          ),
        ],
        const SizedBox(height: 20),
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: AppColors.glassBorder),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  SizedBox(
                    height: 24,
                    width: 24,
                    child: Checkbox(
                      key: const Key('onboarding_terms_checkbox'),
                      value: _acceptedTerms,
                      onChanged: (v) =>
                          setState(() => _acceptedTerms = v ?? false),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Wrap(
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        const Text(
                          'I accept the ',
                          style: TextStyle(
                            color: AppColors.textSecondary,
                            fontSize: 12.5,
                          ),
                        ),
                        _linkText('Terms & Conditions', () {
                          _showLegalDialog(
                            'Terms & Conditions',
                            'By submitting this application you confirm the information and documents are accurate, allow Eventalogy to verify them with authorities, and agree to the partner code of conduct. Only approved, admin-verified partners are listed publicly.',
                          );
                        }),
                        const Text(
                          ' and ',
                          style: TextStyle(
                            color: AppColors.textSecondary,
                            fontSize: 12.5,
                          ),
                        ),
                        _linkText('Privacy Policy', () {
                          _showLegalDialog(
                            'Privacy Policy',
                            'Eventalogy uses your business details, contact numbers and uploaded documents only for onboarding verification, booking coordination and settlements. Optional app analytics can be declined in settings.',
                          );
                        }),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  SizedBox(
                    height: 24,
                    width: 24,
                    child: Checkbox(
                      key: const Key('onboarding_payment_terms_checkbox'),
                      value: _acceptedPaymentTerms,
                      onChanged: (v) =>
                          setState(() => _acceptedPaymentTerms = v ?? false),
                    ),
                  ),
                  const SizedBox(width: 8),
                  const Expanded(
                    child: Text(
                      'I accept the cancellation policy and payment terms. I understand vendors receive 100% of the accepted quote; Eventalogy’s planning fee is billed to the client separately.',
                      style: TextStyle(
                        color: AppColors.textSecondary,
                        fontSize: 12.5,
                        height: 1.4,
                      ),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _linkText(String label, VoidCallback onTap) {
    return GestureDetector(
      onTap: onTap,
      child: Text(
        label,
        style: const TextStyle(
          color: AppColors.primary,
          fontSize: 12.5,
          fontWeight: FontWeight.w600,
          decoration: TextDecoration.underline,
          decorationColor: AppColors.primary,
        ),
      ),
    );
  }

  void _showLegalDialog(String title, String body) {
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(title),
        content: Text(body),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: const Text('Close'),
          ),
        ],
      ),
    );
  }

  Widget _buildDigiLockerCard() {
    final status = _digiLocker;
    final notConfigured = status != null && !status.configured;
    final verified = status?.verified == true;
    final statusColor = verified
        ? AppColors.success
        : notConfigured
        ? AppColors.warning
        : AppColors.primary;

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: statusColor.withValues(alpha: 0.4)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(Icons.verified_user_outlined, color: statusColor, size: 20),
              const SizedBox(width: 8),
              const Expanded(
                child: Text(
                  'DigiLocker verification',
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                    color: AppColors.textPrimary,
                  ),
                ),
              ),
              if (verified)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                  decoration: BoxDecoration(
                    color: AppColors.success.withValues(alpha: 0.15),
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: AppColors.success),
                  ),
                  child: const Text(
                    'Verified via DigiLocker',
                    style: TextStyle(
                      color: AppColors.success,
                      fontSize: 11,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 8),
          if (_digiLockerLoading)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 8),
              child: Row(
                children: [
                  SizedBox(
                    width: 16,
                    height: 16,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  ),
                  SizedBox(width: 8),
                  Text(
                    'Checking DigiLocker status…',
                    style: TextStyle(color: AppColors.textSecondary, fontSize: 12.5),
                  ),
                ],
              ),
            )
          else if (_digiLockerError != null)
            Text(
              'Could not check DigiLocker status: $_digiLockerError',
              style: const TextStyle(color: AppColors.error, fontSize: 12.5),
            )
          else if (status == null)
            const Text(
              'DigiLocker status not loaded yet.',
              style: TextStyle(color: AppColors.textSecondary, fontSize: 12.5),
            )
          else
            Text(
              status.displayMessage,
              key: const Key('digilocker_status_message'),
              style: TextStyle(
                color: verified ? AppColors.success : AppColors.textSecondary,
                fontSize: 12.5,
                height: 1.4,
              ),
            ),
          const SizedBox(height: 12),
          Row(
            children: [
              ElevatedButton.icon(
                key: const Key('digilocker_start_button'),
                onPressed: _startingDigiLocker || _digiLockerLoading
                    ? null
                    : _startDigiLocker,
                icon: const Icon(Icons.link_rounded, size: 18),
                label: Text(
                  _startingDigiLocker
                      ? 'Opening…'
                      : verified
                      ? 'Re-check DigiLocker'
                      : 'Connect DigiLocker',
                ),
              ),
              const SizedBox(width: 10),
              TextButton(
                onPressed: _digiLockerLoading ? null : _refreshDigiLocker,
                child: const Text('Refresh status'),
              ),
            ],
          ),
          const SizedBox(height: 6),
          const Text(
            'Verified badges are only granted after admin approval. DigiLocker alone does not publish your listing.',
            style: TextStyle(
              fontSize: 11.5,
              color: AppColors.textSecondary,
              height: 1.35,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildDocumentTile(_DocRequirement req) {
    final doc = _documentOfType(req.type);
    final uploading = _uploadingDocType == req.type;
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.fromLTRB(12, 10, 8, 10),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: doc != null
              ? AppColors.success.withValues(alpha: 0.45)
              : AppColors.glassBorder,
        ),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(
            doc != null
                ? Icons.check_circle_rounded
                : Icons.upload_file_rounded,
            color: doc != null ? AppColors.success : AppColors.textSecondary,
            size: 20,
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  req.label,
                  style: const TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                    color: AppColors.textPrimary,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  doc != null
                      ? 'Uploaded: ${doc.fileName.isNotEmpty ? doc.fileName : req.label}'
                      : req.hint,
                  style: TextStyle(
                    fontSize: 11.5,
                    color: doc != null ? AppColors.success : AppColors.textSecondary,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          OutlinedButton(
            key: Key('upload_doc_${req.type}'),
            onPressed: uploading
                ? null
                : () => _pickAndUpload(
                    type: req.type,
                    label: req.label,
                    allowedExtensions: const ['pdf', 'jpg', 'jpeg', 'png'],
                    maxBytes: 10 * 1024 * 1024,
                  ),
            child: Text(
              uploading
                  ? 'Uploading…'
                  : doc != null
                  ? 'Replace'
                  : 'Upload',
            ),
          ),
        ],
      ),
    );
  }

  // ── Status view ─────────────────────────────────────────────────────────

  Widget _buildStatusView(PartnerProfileModel profile) {
    final statusColor = switch (profile.status) {
      'approved' => AppColors.success,
      'rejected' => AppColors.error,
      'under_review' || 'submitted' => AppColors.primary,
      _ => AppColors.textSecondary,
    };
    final digi = profile.digiLocker ?? _digiLocker;
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(16, 18, 16, 32),
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 720),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Container(
                padding: const EdgeInsets.all(18),
                decoration: BoxDecoration(
                  color: AppColors.surface,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: statusColor.withValues(alpha: 0.4)),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Icon(
                          profile.isApproved
                              ? Icons.verified_rounded
                              : profile.isRejected
                              ? Icons.error_outline_rounded
                              : Icons.pending_actions_rounded,
                          color: statusColor,
                          size: 24,
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Text(
                            profile.businessName.isNotEmpty
                                ? profile.businessName
                                : 'Partner application',
                            style: const TextStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.w700,
                              color: AppColors.textPrimary,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 5,
                      ),
                      decoration: BoxDecoration(
                        color: statusColor.withValues(alpha: 0.14),
                        borderRadius: BorderRadius.circular(20),
                        border: Border.all(color: statusColor.withValues(alpha: 0.5)),
                      ),
                      child: Text(
                        'STATUS: ${profile.statusLabel.toUpperCase()}',
                        key: const Key('partner_status_label'),
                        style: TextStyle(
                          color: statusColor,
                          fontSize: 11.5,
                          fontWeight: FontWeight.w700,
                          letterSpacing: 0.6,
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),
                    if (profile.isApproved) ...[
                      if (profile.showVerifiedBadge)
                        Row(
                          children: [
                            const Icon(
                              Icons.verified_rounded,
                              color: AppColors.success,
                              size: 18,
                            ),
                            const SizedBox(width: 6),
                            Expanded(
                              child: Text(
                                profile.listed
                                    ? 'Admin-verified partner · Listed publicly'
                                    : 'Admin-verified partner',
                                key: const Key('partner_verified_badge'),
                                style: const TextStyle(
                                  color: AppColors.success,
                                  fontWeight: FontWeight.w700,
                                  fontSize: 13,
                                ),
                              ),
                            ),
                          ],
                        )
                      else
                        const Text(
                          'Your application is approved. The verified badge and public listing appear only after the admin verification check is completed.',
                          style: TextStyle(
                            color: AppColors.warning,
                            fontSize: 12.5,
                            height: 1.4,
                          ),
                        ),
                    ] else if (profile.isRejected) ...[
                      const Text(
                        'Your application needs changes before approval.',
                        style: TextStyle(
                          color: AppColors.textPrimary,
                          fontSize: 13.5,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      const SizedBox(height: 8),
                      Container(
                        width: double.infinity,
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: AppColors.error.withValues(alpha: 0.1),
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(
                            color: AppColors.error.withValues(alpha: 0.4),
                          ),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text(
                              'Rejection reason',
                              style: TextStyle(
                                fontSize: 11.5,
                                fontWeight: FontWeight.w700,
                                color: AppColors.error,
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              profile.rejectionReason?.trim().isNotEmpty == true
                                  ? profile.rejectionReason!
                                  : 'No rejection reason was provided. Contact partner support for details.',
                              key: const Key('partner_rejection_reason'),
                              style: const TextStyle(
                                color: AppColors.textPrimary,
                                fontSize: 12.5,
                                height: 1.4,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ] else ...[
                      Text(
                        profile.status == 'submitted'
                            ? 'Your application has been submitted and is queued for admin review.'
                            : 'Your application is under review by the Eventalogy admin team.',
                        style: const TextStyle(
                          color: AppColors.textSecondary,
                          fontSize: 13,
                          height: 1.4,
                        ),
                      ),
                      const SizedBox(height: 6),
                      const Text(
                        'Only approved admin-verified partners get the verified badge and public listing.',
                        style: TextStyle(
                          color: AppColors.textSecondary,
                          fontSize: 12,
                        ),
                      ),
                    ],
                    const SizedBox(height: 14),
                    const Divider(color: AppColors.glassBorder),
                    const SizedBox(height: 12),
                    _statusRow('Partner type', profile.partnerType == 'venue' ? 'Venue' : 'Vendor'),
                    _statusRow('Contact person', profile.fullName),
                    _statusRow('Primary phone', profile.primaryPhone),
                    _statusRow('Primary category', profile.primaryCategoryName.isNotEmpty ? profile.primaryCategoryName : _categoryNameFor(profile.primaryCategoryId)),
                    _statusRow(
                      'Documents uploaded',
                      '${_documents.where((d) => d.type != 'portfolio').length}',
                    ),
                    _statusRow(
                      'DigiLocker',
                      digi == null
                          ? 'Not checked'
                          : digi.verified
                          ? 'Verified via DigiLocker'
                          : digi.configured
                          ? digi.displayMessage
                          : digiLockerNotConfiguredMessage,
                    ),
                    if (profile.rejectionReason != null && !profile.isRejected)
                      _statusRow('Admin note', profile.rejectionReason!),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              if (profile.canResubmit)
                ElevatedButton.icon(
                  key: const Key('partner_resubmit_button'),
                  onPressed: _startResubmit,
                  icon: const Icon(Icons.edit_rounded, size: 18),
                  label: Text(
                    profile.isRejected ? 'Edit & resubmit application' : 'Continue application',
                  ),
                ),
              if (!profile.canResubmit) ...[
                OutlinedButton.icon(
                  key: const Key('partner_status_refresh_button'),
                  onPressed: _refreshStatus,
                  icon: const Icon(Icons.refresh_rounded, size: 18),
                  label: const Text('Refresh status'),
                ),
              ],
              const SizedBox(height: 10),
              if (!profile.isApproved && !profile.canResubmit)
                TextButton(
                  key: const Key('partner_status_edit_button'),
                  onPressed: _startResubmit,
                  child: const Text('Edit application details'),
                ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _statusRow(String label, String value) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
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
}
