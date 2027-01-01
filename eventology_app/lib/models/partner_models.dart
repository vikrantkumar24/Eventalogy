// Models for the Partner (vendor + venue) onboarding, verification and
// admin approval APIs.

const String digiLockerNotConfiguredMessage =
    'DigiLocker keys not configured — admin will verify uploaded docs';

/// Static copy shown while DigiLocker API integration is not live yet.
const String digiLockerComingSoonTitle = 'DigiLocker — Coming Soon';
const String digiLockerComingSoonStatus =
    'Coming soon — manual verification via admin';
const String digiLockerComingSoonMessage =
    'DigiLocker API verification is not available yet. Please upload your '
    'documents below for manual verification by the Eventalogy admin team.';

const List<String> partnerEventTypes = [
  'Wedding',
  'Engagement',
  'Reception',
  'Corporate Event',
  'Conference',
  'Birthday',
  'Anniversary',
  'Concert',
  'Exhibition',
  'Product Launch',
  'Baby Shower',
  'Housewarming',
  'Festival',
  'Sports',
];

class PartnerCategoryOption {
  final String id;
  final String name;
  final String kind; // 'venue' | 'vendor' | 'service'
  final List<String> subCategories;

  const PartnerCategoryOption({
    required this.id,
    required this.name,
    this.kind = 'vendor',
    this.subCategories = const [],
  });

  factory PartnerCategoryOption.fromMap(Map<String, dynamic> map) {
    final rawSubs = map['subCategories'] ?? map['keywords'] ?? map['tags'];
    final subs = rawSubs is List
        ? rawSubs.map((e) => e.toString()).where((e) => e.isNotEmpty).toList()
        : <String>[];
    final rawKind = (map['kind'] ?? map['partnerType'] ?? '').toString();
    final name = (map['name'] ?? map['title'] ?? '').toString();
    final kind = rawKind == 'venue' || rawKind == 'vendor'
        ? rawKind
        : (name.toLowerCase().contains('venue')
              ? 'venue'
              : 'vendor');
    return PartnerCategoryOption(
      id: (map['id'] ?? map['categoryId'] ?? '').toString(),
      name: name,
      kind: kind,
      subCategories: subs,
    );
  }
}

/// Fallback category cards used when the live catalog endpoint is unreachable.
/// The live `/api/public/categories` response always takes priority.
const List<PartnerCategoryOption> defaultPartnerCategories = [
  PartnerCategoryOption(
    id: 'cat_venue',
    name: 'Venues & Banquet Halls',
    kind: 'venue',
    subCategories: ['Banquet Hall', 'Lawn', 'Resort', 'Hotel', 'Convention Centre', 'Farmhouse'],
  ),
  PartnerCategoryOption(
    id: 'cat_catering',
    name: 'Catering',
    kind: 'vendor',
    subCategories: ['Veg Catering', 'Non-Veg Catering', 'Live Counters', 'Bar & Beverages', 'Tiffin', 'Desserts'],
  ),
  PartnerCategoryOption(
    id: 'cat_photography',
    name: 'Photography',
    kind: 'vendor',
    subCategories: ['Wedding Photography', 'Pre-Wedding', 'Candid', 'Drone', 'Product Shoot', 'Albums'],
  ),
  PartnerCategoryOption(
    id: 'cat_videography',
    name: 'Videography',
    kind: 'vendor',
    subCategories: ['Wedding Film', 'Cinematic', 'Live Streaming', 'Drone', 'LED Wall'],
  ),
  PartnerCategoryOption(
    id: 'cat_decor',
    name: 'Decor & Florals',
    kind: 'vendor',
    subCategories: ['Stage Decor', 'Floral Design', 'Lighting', 'Entrance Decor', 'Mandap', 'Balloons'],
  ),
  PartnerCategoryOption(
    id: 'cat_sound_lighting',
    name: 'Sound, Lighting & AV',
    kind: 'vendor',
    subCategories: ['DJ', 'Sound System', 'Stage Lighting', 'LED Wall', 'Projector', 'Truss'],
  ),
  PartnerCategoryOption(
    id: 'cat_makeup',
    name: 'Makeup & Beauty',
    kind: 'vendor',
    subCategories: ['Bridal Makeup', 'Groom Styling', 'Hair Styling', 'Mehendi', 'Family Makeup'],
  ),
  PartnerCategoryOption(
    id: 'cat_entertainment',
    name: 'Entertainment & Artists',
    kind: 'vendor',
    subCategories: ['Anchor', 'Band', 'Dancer', 'Singer', 'Magician', 'Live Musician'],
  ),
  PartnerCategoryOption(
    id: 'cat_security',
    name: 'Security & Bouncers',
    kind: 'vendor',
    subCategories: ['Bouncers', 'Security Guards', 'Female Security', 'Crowd Management'],
  ),
  PartnerCategoryOption(
    id: 'cat_transport',
    name: 'Transport & Vehicles',
    kind: 'vendor',
    subCategories: ['Luxury Cars', 'Vintage Car', 'Bus', 'Tempo', 'Drone', 'Horse Buggy'],
  ),
  PartnerCategoryOption(
    id: 'cat_planning',
    name: 'Event Planning & Coordination',
    kind: 'vendor',
    subCategories: ['Wedding Planner', 'Corporate Planner', 'On-site Coordinator', 'Hospitality'],
  ),
  PartnerCategoryOption(
    id: 'cat_invitations',
    name: 'Invitations & Gifting',
    kind: 'vendor',
    subCategories: ['Digital Invites', 'Printed Cards', 'Hampers', 'Return Gifts'],
  ),
  PartnerCategoryOption(
    id: 'cat_priest',
    name: 'Priest & Rituals',
    kind: 'vendor',
    subCategories: ['Pandit', 'Havan', 'Pooja Samagri', 'Ritual Coordinator'],
  ),
  PartnerCategoryOption(
    id: 'cat_other',
    name: 'Other Event Services',
    kind: 'vendor',
    subCategories: ['Housekeeping', 'Valet', 'Medical', 'Childcare', 'Custom'],
  ),
];

class PartnerDocumentModel {
  final String documentId;
  final String type;
  final String label;
  final String fileName;
  final String? url;
  final String status;
  final DateTime? uploadedAt;

  const PartnerDocumentModel({
    required this.documentId,
    required this.type,
    this.label = '',
    this.fileName = '',
    this.url,
    this.status = 'uploaded',
    this.uploadedAt,
  });

  factory PartnerDocumentModel.fromMap(Map<String, dynamic> map) {
    return PartnerDocumentModel(
      documentId:
          (map['documentId'] ?? map['id'] ?? map['fileId'] ?? '').toString(),
      type: (map['type'] ?? map['documentType'] ?? '').toString(),
      label: (map['label'] ?? map['name'] ?? '').toString(),
      fileName: (map['fileName'] ?? map['filename'] ?? map['name'] ?? '')
          .toString(),
      url: map['url']?.toString() ?? map['downloadUrl']?.toString(),
      status: (map['status'] ?? 'uploaded').toString(),
      uploadedAt: _parseDate(map['uploadedAt'] ?? map['createdAt']),
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'documentId': documentId,
      'type': type,
      'label': label,
      'fileName': fileName,
      if (url != null) 'url': url,
      'status': status,
      if (uploadedAt != null) 'uploadedAt': uploadedAt!.toIso8601String(),
    };
  }
}

DateTime? _parseDate(dynamic raw) {
  if (raw == null) return null;
  if (raw is DateTime) return raw;
  if (raw is String) return DateTime.tryParse(raw);
  if (raw is int) return DateTime.fromMillisecondsSinceEpoch(raw);
  if (raw is Map && raw['_seconds'] is num) {
    return DateTime.fromMillisecondsSinceEpoch(
      (raw['_seconds'] as num).toInt() * 1000,
    );
  }
  return null;
}

class PartnerDigiLockerStatusModel {
  final bool configured;
  final bool verified;
  final String status;
  final String? statusMessage;
  final String? startUrl;

  const PartnerDigiLockerStatusModel({
    required this.configured,
    this.verified = false,
    this.status = 'not_connected',
    this.statusMessage,
    this.startUrl,
  });

  factory PartnerDigiLockerStatusModel.notConfigured() {
    return const PartnerDigiLockerStatusModel(
      configured: false,
      verified: false,
      status: 'not_configured',
      statusMessage: digiLockerNotConfiguredMessage,
    );
  }

  factory PartnerDigiLockerStatusModel.fromMap(Map<String, dynamic> map) {
    final rawConfigured =
        map['configured'] ?? map['keysConfigured'] ?? map['enabled'];
    final configured =
        rawConfigured is bool
            ? rawConfigured
            : !(map['status']?.toString() == 'not_configured');
    if (!configured) return PartnerDigiLockerStatusModel.notConfigured();
    final rawStatus = (map['status'] ?? 'not_connected').toString();
    final verified = map['verified'] == true || rawStatus == 'verified';
    return PartnerDigiLockerStatusModel(
      configured: true,
      verified: verified,
      status: rawStatus,
      statusMessage:
          map['message']?.toString() ??
          map['statusMessage']?.toString() ??
          (verified ? 'DigiLocker verified' : 'DigiLocker ready to connect'),
      startUrl:
          map['url']?.toString() ??
          map['startUrl']?.toString() ??
          map['redirectUrl']?.toString() ??
          map['authUrl']?.toString(),
    );
  }

  String get displayMessage =>
      statusMessage ??
      (configured
          ? (verified ? 'DigiLocker verified' : 'DigiLocker ready to connect')
          : digiLockerNotConfiguredMessage);
}

class PartnerProfileModel {
  final String uid;
  final String partnerId;
  final String partnerType; // vendor | venue
  final String status; // draft | submitted | under_review | approved | rejected

  final String fullName;
  final String email;
  final String entityType; // individual | company
  final String cin;
  final String pan;
  final String gstin;
  final String primaryPhone;
  final String secondaryPhone;
  final String backupPhone;
  final String whatsapp;
  final String businessName;
  final String address;
  final String city;
  final String state;
  final String pincode;
  final String website;
  final int yearsExperience;
  final List<String> serviceCities;
  final List<String> eventTypes;
  final String bookingTerms;
  final String cancellationPolicy;
  final Map<String, String> socialLinks;

  final String primaryCategoryId;
  final String primaryCategoryName;
  final List<String> secondaryCategoryIds;
  final List<String> services;
  final List<String> keywords;

  final bool verified;
  final bool listed;
  final bool digiLockerVerified;
  final PartnerDigiLockerStatusModel? digiLocker;
  final List<PartnerDocumentModel> documents;
  final String? rejectionReason;
  final DateTime? submittedAt;
  final DateTime? updatedAt;

  const PartnerProfileModel({
    this.uid = '',
    this.partnerId = '',
    this.partnerType = 'vendor',
    this.status = 'draft',
    this.fullName = '',
    this.email = '',
    this.entityType = 'individual',
    this.cin = '',
    this.pan = '',
    this.gstin = '',
    this.primaryPhone = '',
    this.secondaryPhone = '',
    this.backupPhone = '',
    this.whatsapp = '',
    this.businessName = '',
    this.address = '',
    this.city = '',
    this.state = '',
    this.pincode = '',
    this.website = '',
    this.yearsExperience = 0,
    this.serviceCities = const [],
    this.eventTypes = const [],
    this.bookingTerms = '',
    this.cancellationPolicy = '',
    this.socialLinks = const {},
    this.primaryCategoryId = '',
    this.primaryCategoryName = '',
    this.secondaryCategoryIds = const [],
    this.services = const [],
    this.keywords = const [],
    this.verified = false,
    this.listed = false,
    this.digiLockerVerified = false,
    this.digiLocker,
    this.documents = const [],
    this.rejectionReason,
    this.submittedAt,
    this.updatedAt,
  });

  factory PartnerProfileModel.fromMap(Map<String, dynamic> map) {
    final source = map['partner'] is Map
        ? Map<String, dynamic>.from(map['partner'] as Map)
        : (map['profile'] is Map
              ? Map<String, dynamic>.from(map['profile'] as Map)
              : map);
    final rawDocs = source['documents'];
    final docs = rawDocs is List
        ? rawDocs
              .whereType<Map>()
              .map(
                (e) => PartnerDocumentModel.fromMap(Map<String, dynamic>.from(e)),
              )
              .toList()
        : <PartnerDocumentModel>[];
    Map<String, String> social = {};
    if (source['socialLinks'] is Map) {
      (source['socialLinks'] as Map).forEach((key, value) {
        if (value != null && value.toString().trim().isNotEmpty) {
          social[key.toString()] = value.toString();
        }
      });
    }
    final digiMap = source['digiLocker'] ?? source['digilocker'];
    PartnerDigiLockerStatusModel? digi;
    if (digiMap is Map) {
      digi = PartnerDigiLockerStatusModel.fromMap(
        Map<String, dynamic>.from(digiMap),
      );
    }
    final verified = source['verified'] == true || source['adminVerified'] == true;
    final status = (source['status'] ?? 'draft').toString().toLowerCase();
    return PartnerProfileModel(
      uid: (source['uid'] ?? source['userId'] ?? map['uid'] ?? '').toString(),
      partnerId:
          (source['partnerId'] ??
                  source['id'] ??
                  map['partnerId'] ??
                  source['vendorId'] ??
                  '')
              .toString(),
      partnerType: (source['partnerType'] ?? 'vendor').toString(),
      status: status == 'pending' ? 'under_review' : status,
      fullName:
          (source['fullName'] ??
                  source['contactPerson'] ??
                  source['ownerName'] ??
                  '')
              .toString(),
      email: (source['email'] ?? '').toString(),
      entityType: (source['entityType'] ?? 'individual').toString(),
      cin: (source['cin'] ?? source['cinNumber'] ?? '').toString(),
      pan: (source['pan'] ?? source['panNumber'] ?? '').toString(),
      gstin:
          (source['gstin'] ?? source['gstNumber'] ?? source['gst'] ?? '')
              .toString(),
      primaryPhone:
          (source['primaryPhone'] ??
                  source['phonePrimary'] ??
                  source['phone'] ??
                  source['mobile'] ??
                  '')
              .toString(),
      secondaryPhone:
          (source['secondaryPhone'] ??
                  source['phoneSecondary'] ??
                  source['alternatePhone'] ??
                  '')
              .toString(),
      backupPhone:
          (source['backupPhone'] ??
                  source['phoneBackup'] ??
                  source['emergencyPhone'] ??
                  '')
              .toString(),
      whatsapp: (source['whatsapp'] ?? source['whatsappNumber'] ?? '')
          .toString(),
      businessName:
          (source['businessName'] ?? source['legalEntityName'] ?? '').toString(),
      address: _parseAddress(source),
      city: (source['city'] ?? '').toString(),
      state: (source['state'] ?? '').toString(),
      pincode: (source['pincode'] ?? source['pinCode'] ?? '').toString(),
      website: (source['website'] ?? social['website'] ?? '').toString(),
      yearsExperience:
          int.tryParse((source['yearsExperience'] ?? '0').toString()) ?? 0,
      serviceCities: _parseStringList(source['serviceCities']),
      eventTypes: _parseStringList(source['eventTypes']),
      bookingTerms:
          (source['bookingTerms'] ?? source['terms'] ?? '').toString(),
      cancellationPolicy:
          (source['cancellationPolicy'] ?? source['cancellationTerms'] ?? '')
              .toString(),
      socialLinks: social,
      primaryCategoryId:
          (source['primaryCategoryId'] ?? source['primaryCategory'] ?? '')
              .toString(),
      primaryCategoryName:
          (source['primaryCategoryName'] ??
                  source['primaryCategoryLabel'] ??
                  '')
              .toString(),
      secondaryCategoryIds: _parseStringList(
        source['secondaryCategoryIds'] ?? source['secondaryCategories'],
      ),
      services: _parseStringList(source['services']),
      keywords: _parseStringList(
        source['keywords'] ?? source['subCategories'] ?? source['serviceKeywords'],
      ),
      verified: verified,
      listed: source['listed'] == true || source['publicListing'] == true,
      digiLockerVerified:
          source['digiLockerVerified'] == true ||
          (digi?.verified ?? false),
      digiLocker: digi,
      documents: docs,
      rejectionReason: source['rejectionReason']?.toString(),
      submittedAt: _parseDate(source['submittedAt']),
      updatedAt: _parseDate(source['updatedAt']),
    );
  }

  Map<String, dynamic> toRegisterPayload() {
    return {
      'partnerType': partnerType,
      'businessName': businessName,
      'ownerName': fullName,
      'fullName': fullName,
      'contactPerson': fullName,
      'email': email,
      'entityType': entityType,
      if (entityType == 'company') 'cin': cin,
      'pan': pan,
      'gstin': gstin,
      'phonePrimary': primaryPhone,
      'primaryPhone': primaryPhone,
      'phoneSecondary': secondaryPhone,
      'secondaryPhone': secondaryPhone,
      'phoneBackup': backupPhone,
      'backupPhone': backupPhone,
      if (whatsapp.isNotEmpty) 'whatsapp': whatsapp,
      'address': address,
      'city': city,
      'state': state,
      'pincode': pincode,
      if (website.isNotEmpty) 'website': website,
      'yearsExperience': yearsExperience,
      'serviceCities': serviceCities,
      'eventTypes': eventTypes,
      'bookingTerms': bookingTerms,
      'cancellationPolicy': cancellationPolicy,
      if (socialLinks.isNotEmpty) 'socialLinks': socialLinks,
      'primaryCategoryId': primaryCategoryId,
      if (primaryCategoryName.isNotEmpty)
        'primaryCategoryName': primaryCategoryName,
      'secondaryCategoryIds': secondaryCategoryIds,
      'services': services,
      'keywords': keywords,
    };
  }

  bool get isApproved => status == 'approved';
  bool get isRejected => status == 'rejected';
  bool get isSubmittedLike =>
      status == 'submitted' || status == 'under_review';
  bool get isDraft => status == 'draft';
  bool get canResubmit => isRejected || isDraft;

  /// Only approved, admin-verified partners may show the verified badge and
  /// appear in public listings.
  bool get showVerifiedBadge => status == 'approved' && verified;

  String get statusLabel {
    switch (status) {
      case 'draft':
        return 'Draft';
      case 'submitted':
        return 'Submitted';
      case 'under_review':
        return 'Under Review';
      case 'approved':
        return 'Approved';
      case 'rejected':
        return 'Rejected';
      default:
        return status.replaceAll('_', ' ').toUpperCase();
    }
  }
}

String _parseAddress(Map<String, dynamic> source) {
  final raw = source['address'] ?? source['registeredAddress'];
  if (raw is String) return raw;
  if (raw is Map) {
    final parts = [
      raw['line1'],
      raw['line2'],
      raw['street'],
      raw['city'],
      raw['state'],
      raw['pincode'],
    ].where((e) => e != null && e.toString().trim().isNotEmpty);
    return parts.join(', ');
  }
  return '';
}

List<String> _parseStringList(dynamic raw) {
  if (raw == null) return const [];
  if (raw is List) {
    return raw
        .map((e) => e.toString().trim())
        .where((e) => e.isNotEmpty)
        .toList();
  }
  if (raw is String && raw.trim().isNotEmpty) {
    return raw
        .split(',')
        .map((e) => e.trim())
        .where((e) => e.isNotEmpty)
        .toList();
  }
  return const [];
}
