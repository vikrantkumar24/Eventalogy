import 'package:flutter/material.dart';

import '../../../core/theme/app_colors.dart';
import '../../../models/partner_models.dart';
import '../../../services/file_pick_service.dart';
import '../../../services/partner_api_service.dart';

class _DocRequirement {
  final String type;
  final String label;
  final String hint;
  final String tag;
  final IconData icon;
  final bool allowNotApplicable;

  const _DocRequirement(
    this.type,
    this.label,
    this.hint, {
    this.tag = 'REQUIRED',
    this.icon = Icons.description_outlined,
    this.allowNotApplicable = false,
  });
}

/// New 3-step partner onboarding (vendors + venues) styled like the premium
/// dark + gold reference flow:
/// 1) Profile, 2) Category, 3) Verification + manual document upload.
///
/// Backed by `/api/partner/*`. DigiLocker is a static Coming Soon option for
/// now — all verification documents are uploaded manually for admin review.
/// Only profiles approved and admin-verified by the backend show a verified
/// badge; nothing is marked verified locally.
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
  State<PartnerOnboardingScreen> createState() =>
      _PartnerOnboardingScreenState();
}

class _PartnerOnboardingScreenState extends State<PartnerOnboardingScreen> {
  late final PartnerApiService _api;
  late final UploadFilePicker _filePicker;

  final _step1FormKey = GlobalKey<FormState>();

  final _fullNameCtrl = TextEditingController();
  final _emailCtrl = TextEditingController();
  final _cinCtrl = TextEditingController();
  final _panCtrl = TextEditingController();
  final _gstinCtrl = TextEditingController();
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

  bool _gstNotApplicable = false;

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
      _gstinCtrl,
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
        _prefillFromProfile(profile);
        _showStatusView = profile.status != 'draft';
        if (profile.status == 'rejected') _editingAfterReject = false;
      }
      setState(() => _loading = false);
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
    _gstinCtrl.text = p.gstin;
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
    _websiteCtrl.text = p.website.isNotEmpty
        ? p.website
        : (p.socialLinks['website'] ?? '');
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
      gstin: _gstinCtrl.text.trim().toUpperCase(),
      primaryPhone: _primaryPhoneCtrl.text.trim(),
      secondaryPhone: _secondaryPhoneCtrl.text.trim(),
      backupPhone: _backupPhoneCtrl.text.trim(),
      whatsapp: _whatsappCtrl.text.trim(),
      businessName: _businessNameCtrl.text.trim(),
      address: _addressCtrl.text.trim(),
      city: _cityCtrl.text.trim(),
      state: _stateCtrl.text.trim(),
      pincode: _pincodeCtrl.text.trim(),
      website: _websiteCtrl.text.trim(),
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

  IconData _categoryIcon(PartnerCategoryOption cat) {
    final key = '${cat.id} ${cat.name}'.toLowerCase();
    if (key.contains('venue') ||
        key.contains('banquet') ||
        key.contains('hall')) {
      return Icons.apartment_rounded;
    }
    if (key.contains('cater') || key.contains('food')) {
      return Icons.restaurant_rounded;
    }
    if (key.contains('photo')) return Icons.camera_alt_rounded;
    if (key.contains('video')) return Icons.videocam_rounded;
    if (key.contains('decor') || key.contains('floral')) {
      return Icons.auto_awesome_rounded;
    }
    if (key.contains('sound') ||
        key.contains('lighting') ||
        key.contains('av')) {
      return Icons.graphic_eq_rounded;
    }
    if (key.contains('makeup') || key.contains('beauty')) {
      return Icons.brush_rounded;
    }
    if (key.contains('entertainment') || key.contains('artist')) {
      return Icons.music_note_rounded;
    }
    if (key.contains('security')) return Icons.shield_rounded;
    if (key.contains('transport') || key.contains('vehicle')) {
      return Icons.directions_car_filled_rounded;
    }
    if (key.contains('planning')) return Icons.event_note_rounded;
    if (key.contains('invitation') || key.contains('gift')) {
      return Icons.mail_outline_rounded;
    }
    if (key.contains('priest') || key.contains('ritual')) {
      return Icons.local_fire_department_rounded;
    }
    return Icons.storefront_rounded;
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
      const _DocRequirement(
        'id_proof',
        'ID Proof',
        'Aadhaar / Passport / Driving Licence',
        tag: 'REQUIRED',
        icon: Icons.badge_outlined,
      ),
      const _DocRequirement(
        'gst_certificate',
        'GST Certificate',
        'GST registration certificate',
        tag: 'REQUIRED · OR NOT APPLICABLE',
        icon: Icons.receipt_long_outlined,
        allowNotApplicable: true,
      ),
      const _DocRequirement(
        'trade_licence',
        'Trade Licence',
        'Shop & establishment / trade licence',
        tag: 'REQUIRED',
        icon: Icons.store_mall_directory_outlined,
      ),
    ];
    if (_entityType == 'company') {
      docs.add(
        const _DocRequirement(
          'other',
          'Company Registration Certificate',
          'Certificate of incorporation / MCA registration (PDF or image)',
          tag: 'REQUIRED FOR COMPANY',
          icon: Icons.domain_add_outlined,
        ),
      );
    }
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
        const _DocRequirement(
          'fssai',
          'FSSAI Licence',
          'Food safety licence for catering / food service',
          tag: 'CATEGORY REQUIREMENT',
          icon: Icons.restaurant_menu_rounded,
        ),
      );
    }
    if (_hasAnyCategoryMatching(['security', 'bouncer', 'guard', 'crowd'])) {
      docs.add(
        const _DocRequirement(
          'psara',
          'PSARA Licence',
          'Private security agency licence',
          tag: 'CATEGORY REQUIREMENT',
          icon: Icons.security_rounded,
        ),
      );
    }
    if (_hasAnyCategoryMatching(['drone', 'aerial'])) {
      docs.add(
        const _DocRequirement(
          'dgca',
          'DGCA Drone Permission',
          'DGCA registration / UIN for drone operations',
          tag: 'CATEGORY REQUIREMENT',
          icon: Icons.flight_takeoff_rounded,
        ),
      );
    }
    if (_hasAnyCategoryMatching([
      'transport',
      'vehicle',
      'car',
      'bus',
      'tempo',
      'buggy',
    ])) {
      docs.add(
        const _DocRequirement(
          'vehicle_rc',
          'Vehicle RC',
          'Registration certificate for commercial vehicles',
          tag: 'CATEGORY REQUIREMENT',
          icon: Icons.directions_car_outlined,
        ),
      );
    }
    if (_looksLikeVenue) {
      docs.add(
        const _DocRequirement(
          'fire_permission',
          'Fire Permission / NOC',
          'Fire safety NOC for the venue',
          tag: 'CATEGORY REQUIREMENT',
          icon: Icons.local_fire_department_outlined,
        ),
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
        if (type == 'gst_certificate') _gstNotApplicable = false;
        _uploadingDocType = null;
        _uploadingPortfolio = false;
        _uploadMessage =
            '${doc.fileName.isNotEmpty ? doc.fileName : picked.name} uploaded.';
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
      }
    }
  }

  Future<void> _submitApplication() async {
    if (_submitting) return;
    if (!_acceptedTerms) {
      setState(
        () => _stepError =
            'Please accept the Terms & Conditions and Privacy Policy.',
      );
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
  }

  void _handleTopBack() {
    if (Navigator.of(context).canPop()) {
      Navigator.of(context).maybePop();
      return;
    }
    if (!_showingStatus && _step > 0) {
      setState(() {
        _step -= 1;
        _stepError = null;
      });
    }
  }

  bool get _showingStatus =>
      !_loading && _showStatusView && _profile != null && !_editingAfterReject;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: true,
        leadingWidth: 64,
        leading: Center(
          child: _circleIconButton(
            icon: Icons.arrow_back_rounded,
            tooltip: 'Back',
            onTap: _handleTopBack,
          ),
        ),
        title: Text(
          _showingStatus
              ? 'Application Status'
              : (_partnerType == 'venue'
                    ? 'Venue Registration'
                    : 'Vendor Registration'),
          style: const TextStyle(
            fontSize: 16,
            fontWeight: FontWeight.w700,
            color: AppColors.textPrimary,
            letterSpacing: -0.1,
          ),
        ),
        actions: [
          Center(
            child: Padding(
              padding: const EdgeInsets.only(right: 14),
              child: _circleIconButton(
                key: const Key('partner_onboarding_refresh_button'),
                icon: Icons.refresh_rounded,
                tooltip: 'Refresh status',
                color: AppColors.primary,
                onTap: _loading ? null : _init,
              ),
            ),
          ),
        ],
      ),
      body: Stack(
        fit: StackFit.expand,
        children: [
          _buildAmbientBackground(),
          _loading ? _buildLoadingState() : _buildBody(),
        ],
      ),
      bottomNavigationBar: (!_loading && !_showingStatus)
          ? _buildBottomBar()
          : null,
    );
  }

  Widget _circleIconButton({
    Key? key,
    required IconData icon,
    required String tooltip,
    VoidCallback? onTap,
    Color color = AppColors.textPrimary,
  }) {
    return Container(
      width: 40,
      height: 40,
      decoration: BoxDecoration(
        color: AppColors.surface,
        shape: BoxShape.circle,
        border: Border.all(color: AppColors.glassBorder),
      ),
      child: IconButton(
        key: key,
        padding: EdgeInsets.zero,
        tooltip: tooltip,
        onPressed: onTap,
        icon: Icon(
          icon,
          size: 20,
          color: onTap == null
              ? AppColors.textSecondary.withValues(alpha: 0.5)
              : color,
        ),
      ),
    );
  }

  Widget _buildAmbientBackground() {
    return Positioned.fill(
      child: IgnorePointer(
        child: DecoratedBox(
          decoration: BoxDecoration(
            color: AppColors.background,
            gradient: RadialGradient(
              center: const Alignment(0.9, -1.0),
              radius: 1.2,
              colors: [
                AppColors.primary.withValues(alpha: 0.11),
                AppColors.background.withValues(alpha: 0.0),
              ],
              stops: const [0.0, 0.58],
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildLoadingState() {
    return const Center(
      child: CircularProgressIndicator(color: AppColors.primary),
    );
  }

  Widget _buildBody() {
    if (_showingStatus) {
      return _buildStatusView(_profile!);
    }
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(18, 4, 18, 36),
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 820),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _buildStepper(),
              const SizedBox(height: 22),
              _buildHeroHeader(),
              if (_loadError != null) ...[
                const SizedBox(height: 14),
                _buildBanner(
                  'Could not load your saved application: $_loadError',
                  AppColors.warning,
                ),
              ],
              if (_stepError != null && _step != 0) ...[
                const SizedBox(height: 14),
                _buildBanner(_stepError!, AppColors.error),
              ],
              const SizedBox(height: 22),
              switch (_step) {
                0 => _buildStep1Profile(),
                1 => _buildStep2Category(),
                _ => _buildStep3Verification(),
              },
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildStepper() {
    const labels = ['PROFILE', 'CATEGORY', 'VERIFICATION'];
    const titles = ['Profile', 'Category', 'Verification'];
    return Column(
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            for (var i = 0; i < 3; i++) ...[
              _buildStepNode(i, labels[i]),
              if (i < 2)
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.only(top: 16),
                    child: Container(
                      height: 2,
                      margin: const EdgeInsets.symmetric(horizontal: 6),
                      decoration: BoxDecoration(
                        color: i < _step
                            ? AppColors.primary
                            : AppColors.surfaceHighlight,
                        borderRadius: BorderRadius.circular(1),
                      ),
                    ),
                  ),
                ),
            ],
          ],
        ),
        const SizedBox(height: 10),
        Align(
          alignment: Alignment.centerLeft,
          child: Text(
            'Step ${_step + 1} of 3 — ${titles[_step]}',
            key: const Key('onboarding_step_indicator'),
            style: const TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: AppColors.textSecondary,
              letterSpacing: 0.2,
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildStepNode(int index, String label) {
    final done = index < _step;
    final active = index == _step;
    final highlighted = done || active;
    return InkWell(
      key: Key('onboarding_step_$index'),
      borderRadius: BorderRadius.circular(12),
      onTap: index < _step
          ? () => setState(() {
              _step = index;
              _stepError = null;
            })
          : null,
      child: SizedBox(
        width: 74,
        child: Column(
          children: [
            Container(
              width: 34,
              height: 34,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: highlighted ? AppColors.primary : AppColors.surface,
                border: Border.all(
                  color: highlighted
                      ? AppColors.primary
                      : AppColors.surfaceHighlight,
                  width: 1.5,
                ),
                boxShadow: active
                    ? [
                        BoxShadow(
                          color: AppColors.primary.withValues(alpha: 0.30),
                          blurRadius: 14,
                        ),
                      ]
                    : null,
              ),
              alignment: Alignment.center,
              child: done
                  ? const Icon(
                      Icons.check_rounded,
                      size: 18,
                      color: Colors.black,
                    )
                  : Text(
                      '${index + 1}',
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                        color: active ? Colors.black : AppColors.textSecondary,
                      ),
                    ),
            ),
            const SizedBox(height: 7),
            Text(
              label,
              style: TextStyle(
                fontSize: 9.5,
                fontWeight: highlighted ? FontWeight.w700 : FontWeight.w600,
                letterSpacing: 1.0,
                color: highlighted
                    ? AppColors.primary
                    : AppColors.textSecondary.withValues(alpha: 0.75),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildHeroHeader() {
    final (title, subtitle) = switch (_step) {
      0 => (
        _partnerType == 'venue'
            ? 'Venue Registration'
            : 'Vendor Registration',
        'Step 1: Personal & Company Details',
      ),
      1 => (
        'Select Your Category',
        'Choose the primary service you offer. This helps us match you with the right leads.',
      ),
      _ => (
        'Trust & Verification',
        'Complete your KYC to unlock premium event bids and faster payouts.',
      ),
    };
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          title,
          style: const TextStyle(
            fontSize: 28,
            fontWeight: FontWeight.w800,
            color: AppColors.textPrimary,
            letterSpacing: -0.5,
            height: 1.15,
          ),
        ),
        const SizedBox(height: 8),
        Text(
          subtitle,
          style: const TextStyle(
            fontSize: 13,
            color: AppColors.textSecondary,
            height: 1.45,
          ),
        ),
      ],
    );
  }

  Widget _buildBottomBar() {
    final isLast = _step == 2;
    final busy = _saving || _submitting;
    final label = isLast
        ? 'Submit Application'
        : (_step == 0 ? 'Next Step' : 'Confirm Category');
    return Container(
      decoration: BoxDecoration(
        color: AppColors.background.withValues(alpha: 0.97),
        border: const Border(top: BorderSide(color: AppColors.glassBorder)),
      ),
      child: SafeArea(
        top: false,
        child: SizedBox(
          width: double.infinity,
          child: Center(
            heightFactor: 1,
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 820),
              child: Padding(
                padding: const EdgeInsets.fromLTRB(18, 12, 18, 10),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        if (_step > 0) ...[
                          SizedBox(
                            width: 52,
                            height: 52,
                            child: OutlinedButton(
                              key: const Key(
                                'partner_onboarding_back_button',
                              ),
                              onPressed: busy
                                  ? null
                                  : () => setState(() {
                                      _step -= 1;
                                      _stepError = null;
                                    }),
                              style: OutlinedButton.styleFrom(
                                padding: EdgeInsets.zero,
                                backgroundColor: AppColors.surface,
                                side: const BorderSide(
                                  color: AppColors.glassBorder,
                                ),
                                shape: const CircleBorder(),
                              ),
                              child: const Icon(
                                Icons.arrow_back_rounded,
                                size: 20,
                                color: AppColors.textPrimary,
                              ),
                            ),
                          ),
                          const SizedBox(width: 10),
                        ],
                        Expanded(
                          child: _buildPrimaryActionButton(
                            key: Key(
                              isLast
                                  ? 'partner_onboarding_submit_button'
                                  : 'partner_onboarding_continue_button',
                            ),
                            onPressed: busy
                                ? null
                                : (isLast
                                      ? _submitApplication
                                      : _handleContinue),
                            child: busy
                                ? const SizedBox(
                                    width: 22,
                                    height: 22,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2.4,
                                      color: Colors.black,
                                    ),
                                  )
                                : Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      Text(label),
                                      const SizedBox(width: 8),
                                      const Icon(
                                        Icons.arrow_forward_rounded,
                                        size: 19,
                                      ),
                                    ],
                                  ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 9),
                    Text(
                      'SECURE REGISTRATION VIA EVENTOLOGY NODE',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontSize: 9.5,
                        fontWeight: FontWeight.w600,
                        letterSpacing: 1.4,
                        color: AppColors.textSecondary.withValues(alpha: 0.65),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildPrimaryActionButton({
    Key? key,
    required VoidCallback? onPressed,
    required Widget child,
  }) {
    final enabled = onPressed != null;
    return SizedBox(
      height: 56,
      width: double.infinity,
      child: DecoratedBox(
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(28),
          gradient: LinearGradient(
            colors: enabled
                ? const [
                    Color(0xFFFFE259),
                    AppColors.primary,
                    Color(0xFFF2B600),
                  ]
                : const [AppColors.surfaceLighter, AppColors.surfaceLighter],
          ),
          boxShadow: enabled
              ? [
                  BoxShadow(
                    color: AppColors.primary.withValues(alpha: 0.25),
                    blurRadius: 20,
                    offset: const Offset(0, 8),
                  ),
                ]
              : null,
        ),
        child: ElevatedButton(
          key: key,
          onPressed: onPressed,
          style: ElevatedButton.styleFrom(
            backgroundColor: Colors.transparent,
            disabledBackgroundColor: Colors.transparent,
            shadowColor: Colors.transparent,
            foregroundColor: Colors.black,
            disabledForegroundColor: AppColors.textSecondary,
            elevation: 0,
            shape: const StadiumBorder(),
            padding: const EdgeInsets.symmetric(horizontal: 22),
            textStyle: const TextStyle(
              fontSize: 15.5,
              fontWeight: FontWeight.w700,
              letterSpacing: 0.1,
            ),
          ),
          child: child,
        ),
      ),
    );
  }

  Widget _buildBanner(String message, Color color) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: color.withValues(alpha: 0.45)),
      ),
      child: Text(
        message,
        style: TextStyle(color: color, fontSize: 12.5, height: 1.4),
      ),
    );
  }

  Widget _sectionHeading(
    String title, {
    String? subtitle,
    IconData? icon,
  }) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (icon != null) ...[
          Container(
            width: 36,
            height: 36,
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(11),
              border: Border.all(color: AppColors.glassBorder),
            ),
            child: Icon(icon, size: 18, color: AppColors.primary),
          ),
          const SizedBox(width: 11),
        ],
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                style: const TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textPrimary,
                  letterSpacing: -0.1,
                ),
              ),
              if (subtitle != null) ...[
                const SizedBox(height: 3),
                Text(
                  subtitle,
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppColors.textSecondary,
                    height: 1.4,
                  ),
                ),
              ],
            ],
          ),
        ),
      ],
    );
  }

  Widget _sectionLabelGold(String text) {
    return Text(
      text,
      style: const TextStyle(
        fontSize: 11,
        fontWeight: FontWeight.w700,
        letterSpacing: 1.4,
        color: AppColors.primary,
      ),
    );
  }

  Widget _fieldLabel(String label, {bool required = false}) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Text.rich(
        TextSpan(
          text: label.toUpperCase(),
          style: const TextStyle(
            fontSize: 10.5,
            fontWeight: FontWeight.w600,
            letterSpacing: 1.05,
            color: AppColors.textSecondary,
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

  InputDecoration _fieldDecoration({
    String? hint,
    IconData? icon,
    bool dense = false,
  }) {
    final border = OutlineInputBorder(
      borderRadius: BorderRadius.circular(14),
      borderSide: const BorderSide(color: AppColors.glassBorder),
    );
    return InputDecoration(
      hintText: hint,
      isDense: dense,
      filled: true,
      fillColor: AppColors.surface,
      prefixIcon: icon == null
          ? null
          : Padding(
              padding: const EdgeInsets.only(left: 4),
              child: Icon(icon, size: 20, color: AppColors.textSecondary),
            ),
      prefixIconConstraints: const BoxConstraints(
        minWidth: 44,
        minHeight: 22,
      ),
      contentPadding: EdgeInsets.symmetric(
        horizontal: 14,
        vertical: dense ? 14 : 17,
      ),
      hintStyle: const TextStyle(
        color: Color(0xFF7F828A),
        fontSize: 13.5,
        fontWeight: FontWeight.w400,
      ),
      errorStyle: const TextStyle(color: AppColors.error, fontSize: 11.5),
      errorMaxLines: 2,
      border: border,
      enabledBorder: border,
      focusedBorder: border.copyWith(
        borderSide: const BorderSide(color: AppColors.primary, width: 1.4),
      ),
      errorBorder: border.copyWith(
        borderSide: const BorderSide(color: AppColors.error, width: 1.1),
      ),
      focusedErrorBorder: border.copyWith(
        borderSide: const BorderSide(color: AppColors.error, width: 1.5),
      ),
    );
  }

  Widget _textField({
    required String fieldKey,
    required TextEditingController controller,
    required String label,
    String? hint,
    IconData? icon,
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
          style: const TextStyle(
            color: AppColors.textPrimary,
            fontSize: 14.5,
            fontWeight: FontWeight.w500,
          ),
          cursorColor: AppColors.primary,
          decoration: _fieldDecoration(hint: hint, icon: icon),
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

  String? _gstinValidator(String? value) {
    final text = (value ?? '').trim().toUpperCase();
    if (text.isEmpty) return null;
    if (!RegExp(
      r'^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$',
    ).hasMatch(text)) {
      return 'Enter a valid 15-character GSTIN (e.g. 22AAAAA0000A1Z5)';
    }
    return null;
  }

  // ── Step 1: Profile ─────────────────────────────────────────────────────

  Widget _buildStep1Profile() {
    return Form(
      key: _step1FormKey,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (_stepError != null) ...[
            _buildBanner(_stepError!, AppColors.error),
            const SizedBox(height: 16),
          ],
          _textField(
            fieldKey: 'field_full_name',
            controller: _fullNameCtrl,
            label: 'Full name / contact person',
            hint: 'e.g. Aarav Sharma',
            icon: Icons.person_outline_rounded,
            required: true,
            capitalization: TextCapitalization.words,
            validator: (v) => _requiredValidator(v, 'Full name is required'),
          ),
          const SizedBox(height: 16),
          _textField(
            fieldKey: 'field_email',
            controller: _emailCtrl,
            label: 'Email address',
            hint: 'john@example.com',
            icon: Icons.mail_outline_rounded,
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
          const SizedBox(height: 18),
          _buildEntityTypeCard(),
          if (_entityType == 'company') ...[
            const SizedBox(height: 16),
            _textField(
              fieldKey: 'field_cin',
              controller: _cinCtrl,
              label: 'CIN (Corporate Identity Number)',
              hint: 'U12345DL2023PTC123456',
              icon: Icons.account_balance_outlined,
              required: true,
              capitalization: TextCapitalization.characters,
              validator: (v) {
                if (_entityType != 'company') return null;
                return _requiredValidator(v, 'CIN is required for companies');
              },
            ),
          ],
          const SizedBox(height: 16),
          _textField(
            fieldKey: 'field_pan',
            controller: _panCtrl,
            label: _entityType == 'company'
                ? 'PAN card number (Company)'
                : 'PAN card number',
            hint: 'ABCDE1234F',
            icon: Icons.credit_card_outlined,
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
          const SizedBox(height: 16),
          _textField(
            fieldKey: 'field_gstin',
            controller: _gstinCtrl,
            label: 'GSTIN (optional if not registered)',
            hint: '22AAAAA0000A1Z5',
            icon: Icons.receipt_long_outlined,
            capitalization: TextCapitalization.characters,
            validator: _gstinValidator,
          ),
          const SizedBox(height: 26),
          _sectionLabelGold('CONTACT TRIO (3 MANDATORY)'),
          const SizedBox(height: 12),
          _textField(
            fieldKey: 'field_primary_phone',
            controller: _primaryPhoneCtrl,
            label: 'Primary phone',
            hint: '+91 98765 43210',
            icon: Icons.phone_iphone_rounded,
            required: true,
            keyboardType: TextInputType.phone,
            validator: (v) => _phoneValidator(v, 'primary phone'),
          ),
          const SizedBox(height: 16),
          _textField(
            fieldKey: 'field_secondary_phone',
            controller: _secondaryPhoneCtrl,
            label: 'Secondary phone',
            hint: '+91 98765 43211',
            icon: Icons.phone_iphone_rounded,
            required: true,
            keyboardType: TextInputType.phone,
            validator: (v) => _phoneValidator(v, 'secondary phone'),
          ),
          const SizedBox(height: 16),
          _textField(
            fieldKey: 'field_backup_phone',
            controller: _backupPhoneCtrl,
            label: 'Backup phone',
            hint: '+91 98765 43212',
            icon: Icons.phone_iphone_rounded,
            required: true,
            keyboardType: TextInputType.phone,
            validator: (v) => _phoneValidator(v, 'backup phone'),
          ),
          const SizedBox(height: 16),
          _textField(
            fieldKey: 'field_whatsapp',
            controller: _whatsappCtrl,
            label: 'WhatsApp number (optional)',
            hint: 'Same as primary if left blank',
            icon: Icons.chat_bubble_outline_rounded,
            keyboardType: TextInputType.phone,
          ),
          const SizedBox(height: 28),
          _sectionHeading(
            'Business profile',
            subtitle: 'Used on your public partner listing once approved.',
            icon: Icons.storefront_outlined,
          ),
          const SizedBox(height: 16),
          _textField(
            fieldKey: 'field_business_name',
            controller: _businessNameCtrl,
            label: 'Business name',
            hint: 'e.g. Royal Catering',
            icon: Icons.storefront_rounded,
            required: true,
            capitalization: TextCapitalization.words,
            validator: (v) => _requiredValidator(v, 'Business name is required'),
          ),
          const SizedBox(height: 16),
          _textField(
            fieldKey: 'field_address',
            controller: _addressCtrl,
            label: 'Address',
            hint: 'Street, building, area',
            icon: Icons.location_on_outlined,
            required: true,
            maxLines: 2,
            validator: (v) => _requiredValidator(v, 'Address is required'),
          ),
          const SizedBox(height: 16),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: _textField(
                  fieldKey: 'field_city',
                  controller: _cityCtrl,
                  label: 'City',
                  hint: 'e.g. Raipur',
                  icon: Icons.location_city_rounded,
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
                  icon: Icons.map_outlined,
                  required: true,
                  validator: (v) => _requiredValidator(v, 'State is required'),
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: _textField(
                  fieldKey: 'field_pincode',
                  controller: _pincodeCtrl,
                  label: 'Pincode',
                  hint: '6 digits',
                  icon: Icons.pin_drop_outlined,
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
                  icon: Icons.work_history_outlined,
                  keyboardType: TextInputType.number,
                ),
              ),
            ],
          ),
          const SizedBox(height: 18),
          _buildTagEditor(
            label: 'Service cities',
            required: true,
            hint: 'Add a city and press Add',
            icon: Icons.location_city_rounded,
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
          const SizedBox(height: 18),
          _fieldLabel('Event types', required: true),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: partnerEventTypes.map((type) {
              final selected = _selectedEventTypes.contains(type);
              return _buildFilterChip(
                key: Key(
                  'event_type_${type.toLowerCase().replaceAll(' ', '_')}',
                ),
                label: type,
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
          const SizedBox(height: 28),
          _sectionHeading(
            'Commercial terms',
            subtitle: 'Booking terms and cancellation policy shown to clients.',
            icon: Icons.description_outlined,
          ),
          const SizedBox(height: 16),
          _textField(
            fieldKey: 'field_booking_terms',
            controller: _bookingTermsCtrl,
            label: 'Booking terms',
            hint: 'Advance %, balance due date, inclusions',
            icon: Icons.receipt_outlined,
            required: true,
            maxLines: 2,
            validator: (v) =>
                _requiredValidator(v, 'Booking terms are required'),
          ),
          const SizedBox(height: 16),
          _textField(
            fieldKey: 'field_cancellation_policy',
            controller: _cancellationPolicyCtrl,
            label: 'Cancellation policy',
            hint: 'e.g. 50% refund if cancelled 14+ days before the event',
            icon: Icons.policy_outlined,
            required: true,
            maxLines: 2,
            validator: (v) =>
                _requiredValidator(v, 'Cancellation policy is required'),
          ),
          const SizedBox(height: 28),
          _sectionHeading(
            'Social links (optional)',
            subtitle: 'Helps clients verify your work.',
            icon: Icons.alternate_email_rounded,
          ),
          const SizedBox(height: 16),
          _textField(
            fieldKey: 'field_instagram',
            controller: _instagramCtrl,
            label: 'Instagram URL',
            hint: 'https://instagram.com/...',
            icon: Icons.camera_alt_outlined,
            keyboardType: TextInputType.url,
          ),
          const SizedBox(height: 16),
          _textField(
            fieldKey: 'field_website',
            controller: _websiteCtrl,
            label: 'Website',
            hint: 'https://...',
            icon: Icons.language_rounded,
            keyboardType: TextInputType.url,
          ),
          const SizedBox(height: 16),
          _textField(
            fieldKey: 'field_facebook',
            controller: _facebookCtrl,
            label: 'Facebook URL',
            hint: 'https://facebook.com/...',
            icon: Icons.facebook_outlined,
            keyboardType: TextInputType.url,
          ),
          const SizedBox(height: 8),
        ],
      ),
    );
  }

  Widget _buildEntityTypeCard() {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: _entityType == 'company'
              ? AppColors.primary.withValues(alpha: 0.35)
              : AppColors.glassBorder,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 36,
                height: 36,
                decoration: BoxDecoration(
                  color: AppColors.surfaceLighter,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: AppColors.glassBorder),
                ),
                child: const Icon(
                  Icons.business_center_outlined,
                  size: 18,
                  color: AppColors.textSecondary,
                ),
              ),
              const SizedBox(width: 10),
              const Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Entity Type',
                      style: TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textPrimary,
                      ),
                    ),
                    SizedBox(height: 2),
                    Text(
                      'Register as Individual or Company',
                      style: TextStyle(
                        fontSize: 12,
                        color: AppColors.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: _choiceTile(
                  key: const Key('entity_type_individual'),
                  label: 'Individual',
                  subtitle: 'Proprietor / freelancer',
                  icon: Icons.person_outline_rounded,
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
                  icon: Icons.apartment_rounded,
                  selected: _entityType == 'company',
                  onTap: () => setState(() => _entityType = 'company'),
                ),
              ),
            ],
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
    IconData? icon,
  }) {
    return Material(
      key: key,
      color: selected
          ? AppColors.primary.withValues(alpha: 0.12)
          : AppColors.surfaceLighter.withValues(alpha: 0.55),
      borderRadius: BorderRadius.circular(12),
      child: InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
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
                icon ??
                    (selected
                        ? Icons.radio_button_checked_rounded
                        : Icons.radio_button_off_rounded),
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
                        fontWeight: FontWeight.w700,
                        color: selected
                            ? AppColors.textPrimary
                            : AppColors.textSecondary,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      subtitle,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 11,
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

  Widget _buildFilterChip({
    required Key key,
    required String label,
    required bool selected,
    required ValueChanged<bool> onSelected,
  }) {
    return FilterChip(
      key: key,
      label: Text(label),
      selected: selected,
      onSelected: onSelected,
      showCheckmark: false,
      backgroundColor: AppColors.surface,
      selectedColor: AppColors.primary.withValues(alpha: 0.16),
      side: BorderSide(
        color: selected ? AppColors.primary : AppColors.glassBorder,
        width: selected ? 1.3 : 1,
      ),
      labelStyle: TextStyle(
        color: selected ? AppColors.primaryLight : AppColors.textSecondary,
        fontSize: 12.5,
        fontWeight: selected ? FontWeight.w600 : FontWeight.w500,
      ),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(22)),
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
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
    IconData? icon,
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
                style: const TextStyle(
                  color: AppColors.textPrimary,
                  fontSize: 14,
                  fontWeight: FontWeight.w500,
                ),
                cursorColor: AppColors.primary,
                onSubmitted: (_) => add(),
                decoration: _fieldDecoration(
                  hint: hint,
                  icon: icon,
                  dense: true,
                ),
              ),
            ),
            const SizedBox(width: 8),
            SizedBox(
              height: 50,
              child: OutlinedButton(
                key: Key(addButtonKey),
                onPressed: add,
                style: OutlinedButton.styleFrom(
                  foregroundColor: AppColors.primary,
                  side: BorderSide(
                    color: AppColors.primary.withValues(alpha: 0.5),
                  ),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(14),
                  ),
                  padding: const EdgeInsets.symmetric(horizontal: 18),
                  textStyle: const TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                child: const Text('Add'),
              ),
            ),
          ],
        ),
        if (values.isNotEmpty) ...[
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: values.map((value) {
              return InputChip(
                label: Text(value),
                onDeleted: () => onRemove(value),
                deleteIconColor: AppColors.textSecondary,
                backgroundColor: AppColors.surface,
                side: const BorderSide(color: AppColors.glassBorder),
                labelStyle: const TextStyle(
                  color: AppColors.textPrimary,
                  fontSize: 12.5,
                ),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(20),
                ),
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
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _buildModeCard(),
        const SizedBox(height: 18),
        TextField(
          key: const Key('category_search_field'),
          controller: _categorySearchCtrl,
          onChanged: (_) => setState(() {}),
          style: const TextStyle(
            color: AppColors.textPrimary,
            fontSize: 14,
            fontWeight: FontWeight.w500,
          ),
          cursorColor: AppColors.primary,
          decoration: _fieldDecoration(
            hint: 'Search categories (e.g. DJ, Florist)',
            icon: Icons.search_rounded,
          ),
        ),
        const SizedBox(height: 18),
        Row(
          children: [
            const Expanded(
              child: Text(
                'Categories',
                style: TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textPrimary,
                ),
              ),
            ),
            Text(
              'Primary category required',
              style: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w600,
                color: _primaryCategoryId.isEmpty
                    ? AppColors.warning
                    : AppColors.success,
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),
        if (filtered.isEmpty)
          Container(
            padding: const EdgeInsets.symmetric(vertical: 22),
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: AppColors.glassBorder),
            ),
            child: const Text(
              'No categories match your search.',
              style: TextStyle(color: AppColors.textSecondary, fontSize: 13),
            ),
          )
        else
          LayoutBuilder(
            builder: (context, constraints) {
              final width = constraints.maxWidth;
              final columns = width >= 300 ? 2 : 1;
              final cardWidth = (width - (columns - 1) * 12) / columns;
              return Wrap(
                spacing: 12,
                runSpacing: 12,
                children: filtered.map((cat) {
                  return SizedBox(
                    width: cardWidth,
                    child: _buildCategoryCard(cat),
                  );
                }).toList(),
              );
            },
          ),
        if (_selectedCategoryPairs().isNotEmpty) ...[
          const SizedBox(height: 20),
          _fieldLabel('Selected categories'),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: _selectedCategoryPairs()
                .map(_buildSelectedCategoryChip)
                .toList(),
          ),
        ],
        const SizedBox(height: 22),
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
              return _buildFilterChip(
                key: Key(
                  'keyword_chip_${kw.toLowerCase().replaceAll(' ', '_')}',
                ),
                label: kw,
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
        const SizedBox(height: 12),
        Row(
          children: [
            Expanded(
              child: TextField(
                key: const Key('keyword_input'),
                controller: _keywordInputCtrl,
                style: const TextStyle(
                  color: AppColors.textPrimary,
                  fontSize: 14,
                  fontWeight: FontWeight.w500,
                ),
                cursorColor: AppColors.primary,
                decoration: _fieldDecoration(
                  hint: 'Add a custom keyword / service',
                  icon: Icons.local_offer_outlined,
                  dense: true,
                ),
                onSubmitted: (_) => _addCustomKeyword(),
              ),
            ),
            const SizedBox(width: 8),
            SizedBox(
              height: 50,
              child: OutlinedButton(
                key: const Key('add_keyword_button'),
                onPressed: _addCustomKeyword,
                style: OutlinedButton.styleFrom(
                  foregroundColor: AppColors.primary,
                  side: BorderSide(
                    color: AppColors.primary.withValues(alpha: 0.5),
                  ),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(14),
                  ),
                  padding: const EdgeInsets.symmetric(horizontal: 18),
                  textStyle: const TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                child: const Text('Add'),
              ),
            ),
          ],
        ),
        const SizedBox(height: 22),
        _fieldLabel('Event types you serve', required: false),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: partnerEventTypes.map((type) {
            final selected = _selectedEventTypes.contains(type);
            return _buildFilterChip(
              key: Key(
                'step2_event_type_${type.toLowerCase().replaceAll(' ', '_')}',
              ),
              label: type,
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
        const SizedBox(height: 8),
      ],
    );
  }

  Widget _buildModeCard() {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.glassBorder),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(
                Icons.tune_rounded,
                size: 17,
                color: AppColors.textSecondary,
              ),
              const SizedBox(width: 8),
              const Expanded(
                child: Text(
                  'Partner mode',
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                    color: AppColors.textPrimary,
                  ),
                ),
              ),
              Text(
                _partnerType == 'venue' ? 'Venue' : 'Vendor',
                style: const TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w700,
                  color: AppColors.primary,
                  letterSpacing: 0.4,
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: _choiceTile(
                  key: const Key('partner_type_vendor'),
                  label: 'Vendor',
                  subtitle: 'Services, equipment, catering, decor…',
                  icon: Icons.storefront_outlined,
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
                  icon: Icons.apartment_outlined,
                  selected: _partnerType == 'venue',
                  onTap: () => setState(() => _partnerType = 'venue'),
                ),
              ),
            ],
          ),
        ],
      ),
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

  Widget _buildSelectedCategoryChip(
    ({String id, String name, bool isPrimary}) pair,
  ) {
    return Container(
      padding: const EdgeInsets.fromLTRB(12, 8, 8, 8),
      decoration: BoxDecoration(
        color: pair.isPrimary ? AppColors.primary : AppColors.surface,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(
          color: pair.isPrimary ? AppColors.primary : AppColors.glassBorder,
        ),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(
            pair.isPrimary
                ? Icons.star_rounded
                : Icons.check_circle_outline_rounded,
            size: 15,
            color: pair.isPrimary ? Colors.black : AppColors.primary,
          ),
          const SizedBox(width: 6),
          Text(
            pair.isPrimary
                ? '${pair.name} (Primary)'
                : '${pair.name} (Secondary)',
            style: TextStyle(
              color: pair.isPrimary ? Colors.black : AppColors.textPrimary,
              fontSize: 12,
              fontWeight: FontWeight.w600,
            ),
          ),
          if (!pair.isPrimary) ...[
            const SizedBox(width: 4),
            GestureDetector(
              onTap: () => setState(() {
                _secondaryCategoryIds.remove(pair.id);
                _selectedKeywords.removeWhere(
                  (k) => !_categorySubCategories().contains(k),
                );
              }),
              child: const Icon(
                Icons.close_rounded,
                size: 15,
                color: AppColors.textSecondary,
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildCategoryCard(PartnerCategoryOption cat) {
    final isPrimary = _primaryCategoryId == cat.id;
    final isSecondary = _secondaryCategoryIds.contains(cat.id);
    return Material(
      color: Colors.transparent,
      borderRadius: BorderRadius.circular(18),
      child: InkWell(
        key: Key('category_card_${cat.id}'),
        borderRadius: BorderRadius.circular(18),
        onTap: () {
          setState(() {
            _primaryCategoryId = cat.id;
            _primaryCategoryName = cat.name;
            _secondaryCategoryIds.remove(cat.id);
            _stepError = null;
          });
        },
        child: Container(
          constraints: const BoxConstraints(minHeight: 154),
          padding: const EdgeInsets.fromLTRB(12, 16, 12, 8),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(18),
            border: Border.all(
              color: isPrimary
                  ? AppColors.primary
                  : isSecondary
                  ? AppColors.primary.withValues(alpha: 0.45)
                  : AppColors.glassBorder,
              width: isPrimary ? 1.6 : 1,
            ),
            gradient: isPrimary
                ? LinearGradient(
                    colors: [
                      AppColors.primary.withValues(alpha: 0.16),
                      AppColors.primary.withValues(alpha: 0.03),
                    ],
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                  )
                : LinearGradient(
                    colors: [
                      AppColors.surface,
                      AppColors.surface.withValues(alpha: 0.85),
                    ],
                  ),
          ),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Container(
                width: 52,
                height: 52,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: isPrimary ? AppColors.primary : AppColors.surfaceLighter,
                  border: Border.all(
                    color: isPrimary ? AppColors.primary : AppColors.glassBorder,
                  ),
                  boxShadow: isPrimary
                      ? [
                          BoxShadow(
                            color: AppColors.primary.withValues(alpha: 0.35),
                            blurRadius: 16,
                          ),
                        ]
                      : null,
                ),
                child: Icon(
                  _categoryIcon(cat),
                  size: 24,
                  color: isPrimary ? Colors.black : AppColors.textPrimary,
                ),
              ),
              const SizedBox(height: 12),
              Text(
                cat.name,
                textAlign: TextAlign.center,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 13.5,
                  fontWeight: FontWeight.w700,
                  color: isPrimary
                      ? AppColors.textPrimary
                      : AppColors.textPrimary.withValues(alpha: 0.9),
                  height: 1.25,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                isPrimary
                    ? 'Primary category'
                    : isSecondary
                    ? 'Secondary category'
                    : (cat.kind == 'venue'
                          ? 'Venue'
                          : 'Vendor / service'),
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 10.5,
                  fontWeight: FontWeight.w600,
                  color: isPrimary || isSecondary
                      ? AppColors.primary
                      : AppColors.textSecondary,
                ),
              ),
              const SizedBox(height: 2),
              SizedBox(
                height: 28,
                child: TextButton(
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
                  style: TextButton.styleFrom(
                    foregroundColor: AppColors.primary,
                    disabledForegroundColor: AppColors.primary.withValues(
                      alpha: 0.6,
                    ),
                    padding: const EdgeInsets.symmetric(horizontal: 8),
                    minimumSize: const Size(0, 28),
                    tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    textStyle: const TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  child: Text(
                    isPrimary
                        ? 'Primary'
                        : isSecondary
                        ? 'Remove'
                        : '+ Secondary',
                  ),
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
    final portfolioDocs = _documents
        .where((d) => d.type == 'portfolio')
        .toList();
    final portfolioDoc = portfolioDocs.isNotEmpty ? portfolioDocs.first : null;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _buildTrustBanner(),
        const SizedBox(height: 16),
        _buildDigiLockerCard(),
        const SizedBox(height: 26),
        _sectionHeading(
          'Verification Documents',
          subtitle:
              'Upload clear PDF or image copies. Every document is checked manually by the Eventalogy admin team.',
          icon: Icons.folder_copy_outlined,
        ),
        const SizedBox(height: 14),
        ...requirements.map(_buildDocumentTile),
        const SizedBox(height: 22),
        Row(
          children: [
            const Expanded(
              child: Text(
                'Past Portfolio Review',
                style: TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textPrimary,
                ),
              ),
            ),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              decoration: BoxDecoration(
                color: AppColors.surfaceLighter,
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: AppColors.glassBorder),
              ),
              child: const Text(
                'Recommended',
                style: TextStyle(
                  fontSize: 10.5,
                  fontWeight: FontWeight.w600,
                  color: AppColors.textSecondary,
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),
        _buildPortfolioCard(portfolioDoc),
        if (_uploadMessage != null) ...[
          const SizedBox(height: 12),
          _buildBanner(
            _uploadMessage!,
            _uploadMessageIsError ? AppColors.error : AppColors.success,
          ),
        ],
        const SizedBox(height: 22),
        _buildTermsCard(),
        const SizedBox(height: 8),
      ],
    );
  }

  Widget _buildTrustBanner() {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
      decoration: BoxDecoration(
        color: AppColors.primary.withValues(alpha: 0.07),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.primary.withValues(alpha: 0.32)),
      ),
      child: const Row(
        children: [
          Icon(
            Icons.trending_up_rounded,
            color: AppColors.primary,
            size: 20,
          ),
          SizedBox(width: 10),
          Expanded(
            child: Text(
              'Get the Verified Title to increase lead matching by 40%.',
              style: TextStyle(
                fontSize: 12.5,
                fontWeight: FontWeight.w600,
                color: AppColors.primaryLight,
                height: 1.35,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildDigiLockerCard() {
    return Container(
      key: const Key('digilocker_coming_soon_card'),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(20),
        border: Border.all(
          color: AppColors.primary.withValues(alpha: 0.62),
          width: 1.3,
        ),
        gradient: LinearGradient(
          colors: [
            AppColors.primary.withValues(alpha: 0.13),
            AppColors.surface,
          ],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        boxShadow: [
          BoxShadow(
            color: AppColors.primary.withValues(alpha: 0.10),
            blurRadius: 26,
            spreadRadius: -4,
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 46,
                height: 46,
                decoration: BoxDecoration(
                  color: AppColors.primary.withValues(alpha: 0.14),
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(
                    color: AppColors.primary.withValues(alpha: 0.35),
                  ),
                ),
                child: const Icon(
                  Icons.lock_outline_rounded,
                  color: AppColors.primary,
                  size: 22,
                ),
              ),
              const SizedBox(width: 12),
              const Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      digiLockerComingSoonTitle,
                      style: TextStyle(
                        fontSize: 15.5,
                        fontWeight: FontWeight.w800,
                        color: AppColors.textPrimary,
                        letterSpacing: -0.1,
                      ),
                    ),
                    SizedBox(height: 3),
                    Text(
                      'INSTANT VERIFICATION · VIA DIGILOCKER',
                      style: TextStyle(
                        fontSize: 9.5,
                        fontWeight: FontWeight.w600,
                        color: AppColors.textSecondary,
                        letterSpacing: 1.0,
                      ),
                    ),
                  ],
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 9,
                  vertical: 4,
                ),
                decoration: BoxDecoration(
                  color: AppColors.primary.withValues(alpha: 0.14),
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(
                    color: AppColors.primary.withValues(alpha: 0.45),
                  ),
                ),
                child: const Text(
                  'SOON',
                  style: TextStyle(
                    fontSize: 9.5,
                    fontWeight: FontWeight.w800,
                    letterSpacing: 0.9,
                    color: AppColors.primary,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          const Text(
            digiLockerComingSoonMessage,
            key: Key('digilocker_status_message'),
            style: TextStyle(
              fontSize: 12.5,
              color: AppColors.textSecondary,
              height: 1.5,
            ),
          ),
          const SizedBox(height: 14),
          SizedBox(
            width: double.infinity,
            height: 50,
            child: ElevatedButton.icon(
              key: const Key('digilocker_start_button'),
              onPressed: null,
              icon: const Icon(Icons.open_in_new_rounded, size: 17),
              label: const Text('Connect DigiLocker'),
              style: ElevatedButton.styleFrom(
                backgroundColor: AppColors.primary.withValues(alpha: 0.16),
                foregroundColor: AppColors.primary,
                disabledBackgroundColor: AppColors.primary.withValues(
                  alpha: 0.09,
                ),
                disabledForegroundColor: AppColors.textSecondary,
                elevation: 0,
                side: BorderSide(
                  color: AppColors.primary.withValues(alpha: 0.25),
                ),
                shape: const StadiumBorder(),
                textStyle: const TextStyle(
                  fontSize: 13.5,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          ),
          const SizedBox(height: 10),
          const Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(
                Icons.info_outline_rounded,
                size: 14,
                color: AppColors.textSecondary,
              ),
              SizedBox(width: 6),
              Expanded(
                child: Text(
                  'Manual document upload is used for admin verification now. Verified badges are granted only after admin approval.',
                  style: TextStyle(
                    fontSize: 11,
                    color: AppColors.textSecondary,
                    height: 1.4,
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildDocumentTile(_DocRequirement req) {
    final doc = _documentOfType(req.type);
    final uploading = _uploadingDocType == req.type;
    final notApplicable =
        req.type == 'gst_certificate' && _gstNotApplicable && doc == null;
    final complete = doc != null || notApplicable;
    return Container(
      key: Key('doc_card_${req.type}'),
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: complete
              ? AppColors.success.withValues(alpha: 0.45)
              : AppColors.glassBorder,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  color: AppColors.surfaceLighter,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppColors.glassBorder),
                ),
                child: Icon(
                  complete ? Icons.check_rounded : req.icon,
                  color: complete ? AppColors.success : AppColors.primary,
                  size: 21,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      req.label,
                      style: const TextStyle(
                        fontSize: 13.5,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textPrimary,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      req.tag,
                      style: TextStyle(
                        fontSize: 9.5,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 0.9,
                        color: complete
                            ? AppColors.success
                            : AppColors.textSecondary,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      doc != null
                          ? 'Uploaded: ${doc.fileName.isNotEmpty ? doc.fileName : req.label}'
                          : notApplicable
                          ? 'Marked not applicable — GST not registered'
                          : req.hint,
                      style: TextStyle(
                        fontSize: 11.5,
                        color: complete
                            ? AppColors.success
                            : AppColors.textSecondary,
                        height: 1.35,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 10),
              SizedBox(
                height: 38,
                child: OutlinedButton(
                  key: Key('upload_doc_${req.type}'),
                  onPressed: uploading
                      ? null
                      : () => _pickAndUpload(
                          type: req.type,
                          label: req.label,
                          allowedExtensions: const [
                            'pdf',
                            'jpg',
                            'jpeg',
                            'png',
                          ],
                          maxBytes: 10 * 1024 * 1024,
                        ),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppColors.primary,
                    side: BorderSide(
                      color: AppColors.primary.withValues(alpha: 0.55),
                    ),
                    shape: const StadiumBorder(),
                    padding: const EdgeInsets.symmetric(horizontal: 16),
                    textStyle: const TextStyle(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  child: Text(
                    uploading
                        ? 'Uploading…'
                        : doc != null
                        ? 'Replace'
                        : 'Add',
                  ),
                ),
              ),
            ],
          ),
          if (req.allowNotApplicable) ...[
            const SizedBox(height: 8),
            TextButton.icon(
              key: const Key('gst_not_applicable_button'),
              onPressed: () =>
                  setState(() => _gstNotApplicable = !_gstNotApplicable),
              icon: Icon(
                _gstNotApplicable
                    ? Icons.check_circle_rounded
                    : Icons.remove_circle_outline_rounded,
                size: 15,
              ),
              label: Text(
                _gstNotApplicable
                    ? 'Marked not applicable (tap to undo)'
                    : 'Not registered for GST — mark not applicable',
              ),
              style: TextButton.styleFrom(
                foregroundColor: _gstNotApplicable
                    ? AppColors.success
                    : AppColors.primary,
                padding: EdgeInsets.zero,
                minimumSize: const Size(0, 30),
                tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                textStyle: const TextStyle(
                  fontSize: 11.5,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildPortfolioCard(PartnerDocumentModel? portfolioDoc) {
    final uploaded = portfolioDoc != null;
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 22, horizontal: 16),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(
          color: uploaded
              ? AppColors.success.withValues(alpha: 0.45)
              : AppColors.glassBorder,
        ),
      ),
      child: Column(
        children: [
          Container(
            width: 54,
            height: 54,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: AppColors.surfaceLighter,
              border: Border.all(color: AppColors.glassBorder),
            ),
            child: Icon(
              uploaded ? Icons.check_rounded : Icons.upload_file_rounded,
              color: uploaded ? AppColors.success : AppColors.primary,
              size: 24,
            ),
          ),
          const SizedBox(height: 12),
          Text(
            uploaded ? portfolioDoc.fileName : 'Upload Portfolio',
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w700,
              color: AppColors.textPrimary,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            uploaded
                ? 'Uploaded${portfolioDoc.uploadedAt != null ? ' · ${portfolioDoc.uploadedAt!.year}-${portfolioDoc.uploadedAt!.month.toString().padLeft(2, '0')}-${portfolioDoc.uploadedAt!.day.toString().padLeft(2, '0')}' : ''}'
                : 'PDF, PPT or PPTX · max 15 MB',
            style: const TextStyle(
              fontSize: 12,
              color: AppColors.textSecondary,
            ),
          ),
          const SizedBox(height: 4),
          const Text(
            'Include your past major events and best work.',
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 11.5,
              color: AppColors.textSecondary,
              height: 1.4,
            ),
          ),
          const SizedBox(height: 14),
          SizedBox(
            height: 44,
            child: OutlinedButton.icon(
              key: const Key('upload_portfolio_button'),
              onPressed: _uploadingPortfolio
                  ? null
                  : () => _pickAndUpload(
                      type: 'portfolio',
                      label: 'Portfolio',
                      allowedExtensions: const ['pdf', 'ppt', 'pptx'],
                      maxBytes: 15 * 1024 * 1024,
                    ),
              icon: const Icon(Icons.upload_rounded, size: 17),
              label: Text(
                _uploadingPortfolio
                    ? 'Uploading…'
                    : uploaded
                    ? 'Replace portfolio'
                    : 'Upload portfolio',
              ),
              style: OutlinedButton.styleFrom(
                foregroundColor: AppColors.primary,
                side: BorderSide(
                  color: AppColors.primary.withValues(alpha: 0.6),
                ),
                shape: const StadiumBorder(),
                padding: const EdgeInsets.symmetric(horizontal: 22),
                textStyle: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildTermsCard() {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: AppColors.glassBorder),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 34,
                height: 34,
                decoration: BoxDecoration(
                  color: AppColors.primary.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(
                    color: AppColors.primary.withValues(alpha: 0.3),
                  ),
                ),
                child: const Icon(
                  Icons.verified_user_outlined,
                  color: AppColors.primary,
                  size: 18,
                ),
              ),
              const SizedBox(width: 10),
              const Expanded(
                child: Text(
                  'Trust & declarations',
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                    color: AppColors.textPrimary,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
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
              const SizedBox(width: 10),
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
              const SizedBox(width: 10),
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
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: AppColors.primary.withValues(alpha: 0.05),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(
                color: AppColors.primary.withValues(alpha: 0.22),
              ),
            ),
            child: const Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(
                  Icons.verified_rounded,
                  color: AppColors.primary,
                  size: 17,
                ),
                SizedBox(width: 8),
                Expanded(
                  child: Text(
                    'Only approved admin-verified partners get the verified badge and public listing.',
                    style: TextStyle(
                      fontSize: 11.5,
                      color: AppColors.textSecondary,
                      height: 1.4,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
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

  // ── Status view ─────────────────────────────────────────────────────────

  Widget _buildStatusView(PartnerProfileModel profile) {
    final statusColor = switch (profile.status) {
      'approved' => AppColors.success,
      'rejected' => AppColors.error,
      'under_review' || 'submitted' => AppColors.primary,
      _ => AppColors.textSecondary,
    };
    final statusIcon = profile.isApproved
        ? Icons.verified_rounded
        : profile.isRejected
        ? Icons.error_outline_rounded
        : Icons.pending_actions_rounded;
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(18, 8, 18, 36),
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 720),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Container(
                padding: const EdgeInsets.all(20),
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(22),
                  border: Border.all(
                    color: statusColor.withValues(alpha: 0.38),
                  ),
                  gradient: LinearGradient(
                    colors: [
                      statusColor.withValues(alpha: 0.10),
                      AppColors.surface,
                    ],
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                  ),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Container(
                          width: 48,
                          height: 48,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: statusColor.withValues(alpha: 0.14),
                            border: Border.all(
                              color: statusColor.withValues(alpha: 0.4),
                            ),
                          ),
                          child: Icon(statusIcon, color: statusColor, size: 24),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                profile.businessName.isNotEmpty
                                    ? profile.businessName
                                    : 'Partner application',
                                style: const TextStyle(
                                  fontSize: 20,
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.textPrimary,
                                  letterSpacing: -0.3,
                                ),
                              ),
                              const SizedBox(height: 3),
                              Text(
                                profile.partnerType == 'venue'
                                    ? 'Venue partner application'
                                    : 'Vendor partner application',
                                style: const TextStyle(
                                  fontSize: 12,
                                  color: AppColors.textSecondary,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 16),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 6,
                      ),
                      decoration: BoxDecoration(
                        color: statusColor.withValues(alpha: 0.14),
                        borderRadius: BorderRadius.circular(20),
                        border: Border.all(
                          color: statusColor.withValues(alpha: 0.5),
                        ),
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
                    const SizedBox(height: 14),
                    if (profile.isApproved) ...[
                      if (profile.showVerifiedBadge)
                        Row(
                          key: const Key('partner_verified_badge'),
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
                      const SizedBox(height: 10),
                      Container(
                        width: double.infinity,
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: AppColors.error.withValues(alpha: 0.1),
                          borderRadius: BorderRadius.circular(12),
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
                              profile.rejectionReason?.trim().isNotEmpty ==
                                      true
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
                    const SizedBox(height: 16),
                    const Divider(color: AppColors.glassBorder, height: 1),
                    const SizedBox(height: 14),
                    _statusRow(
                      'Partner type',
                      profile.partnerType == 'venue' ? 'Venue' : 'Vendor',
                    ),
                    _statusRow('Contact person', profile.fullName),
                    _statusRow('Primary phone', profile.primaryPhone),
                    _statusRow(
                      'Primary category',
                      profile.primaryCategoryName.isNotEmpty
                          ? profile.primaryCategoryName
                          : _categoryNameFor(profile.primaryCategoryId),
                    ),
                    _statusRow(
                      'Documents uploaded',
                      '${_documents.where((d) => d.type != 'portfolio').length}',
                    ),
                    const SizedBox(height: 4),
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 11,
                      ),
                      decoration: BoxDecoration(
                        color: AppColors.primary.withValues(alpha: 0.06),
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(
                          color: AppColors.primary.withValues(alpha: 0.28),
                        ),
                      ),
                      child: Row(
                        children: [
                          const Icon(
                            Icons.lock_clock_outlined,
                            color: AppColors.primary,
                            size: 18,
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              'DigiLocker: $digiLockerComingSoonStatus',
                              key: const Key('partner_digilocker_status'),
                              style: const TextStyle(
                                fontSize: 12.5,
                                fontWeight: FontWeight.w600,
                                color: AppColors.textSecondary,
                                height: 1.4,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                    if (profile.rejectionReason != null &&
                        !profile.isRejected) ...[
                      const SizedBox(height: 8),
                      _statusRow('Admin note', profile.rejectionReason!),
                    ],
                  ],
                ),
              ),
              const SizedBox(height: 18),
              if (profile.canResubmit)
                _buildPrimaryActionButton(
                  key: const Key('partner_resubmit_button'),
                  onPressed: _startResubmit,
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        profile.isRejected
                            ? 'Edit & resubmit application'
                            : 'Continue application',
                      ),
                      const SizedBox(width: 8),
                      const Icon(Icons.arrow_forward_rounded, size: 19),
                    ],
                  ),
                ),
              if (!profile.canResubmit) ...[
                SizedBox(
                  height: 50,
                  child: OutlinedButton.icon(
                    key: const Key('partner_status_refresh_button'),
                    onPressed: _refreshStatus,
                    icon: const Icon(Icons.refresh_rounded, size: 18),
                    label: const Text('Refresh status'),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppColors.textPrimary,
                      side: BorderSide(
                        color: AppColors.primary.withValues(alpha: 0.45),
                      ),
                      shape: const StadiumBorder(),
                      textStyle: const TextStyle(
                        fontSize: 13.5,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ),
              ],
              if (!profile.isApproved && !profile.canResubmit) ...[
                const SizedBox(height: 6),
                TextButton(
                  key: const Key('partner_status_edit_button'),
                  onPressed: _startResubmit,
                  child: const Text('Edit application details'),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }

  Widget _statusRow(String label, String value) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 9),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 132,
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
}
