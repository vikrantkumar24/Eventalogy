import 'partner_inventory_model.dart';
import 'partner_models.dart';

/// Full partner application payload shown in the admin approval console.
class PartnerApplicationAdminModel {
  final PartnerProfileModel profile;
  final List<PartnerDocumentModel> documents;
  final List<PartnerInventoryItemModel> inventory;
  final PartnerDigiLockerStatusModel digiLocker;

  const PartnerApplicationAdminModel({
    required this.profile,
    this.documents = const [],
    this.inventory = const [],
    this.digiLocker = const PartnerDigiLockerStatusModel(
      configured: false,
      statusMessage: digiLockerNotConfiguredMessage,
    ),
  });

  factory PartnerApplicationAdminModel.fromMap(Map<String, dynamic> map) {
    final partnerSource = map['partner'] is Map
        ? Map<String, dynamic>.from(map['partner'] as Map)
        : (map['profile'] is Map
              ? Map<String, dynamic>.from(map['profile'] as Map)
              : map);
    final rawDocs = map['documents'] ?? partnerSource['documents'];
    final documents = rawDocs is List
        ? rawDocs
              .whereType<Map>()
              .map(
                (e) => PartnerDocumentModel.fromMap(Map<String, dynamic>.from(e)),
              )
              .toList()
        : <PartnerDocumentModel>[];
    final rawInventory =
        map['inventory'] ?? map['inventoryItems'] ?? partnerSource['inventory'];
    final inventory = rawInventory is List
        ? rawInventory
              .whereType<Map>()
              .map(
                (e) => PartnerInventoryItemModel.fromMap(
                  Map<String, dynamic>.from(e),
                ),
              )
              .toList()
        : <PartnerInventoryItemModel>[];
    final rawDigi =
        map['digiLocker'] ?? map['digilocker'] ?? partnerSource['digiLocker'];
    final digiLocker = rawDigi is Map
        ? PartnerDigiLockerStatusModel.fromMap(
            Map<String, dynamic>.from(rawDigi),
          )
        : PartnerDigiLockerStatusModel.notConfigured();
    final profile = PartnerProfileModel.fromMap({
      ...partnerSource,
      'documents': rawDocs is List ? rawDocs : partnerSource['documents'],
      'digiLocker': rawDigi is Map
          ? Map<String, dynamic>.from(rawDigi)
          : partnerSource['digiLocker'],
    });
    return PartnerApplicationAdminModel(
      profile: profile,
      documents: documents.isNotEmpty ? documents : profile.documents,
      inventory: inventory,
      digiLocker: digiLocker,
    );
  }

  String get id =>
      profile.partnerId.isNotEmpty ? profile.partnerId : profile.uid;
}

const List<String> partnerLeadStatuses = [
  'new',
  'contacted',
  'interested',
  'onboarding',
  'onboarded',
  'not_interested',
];

String partnerLeadStatusLabel(String status) {
  switch (status) {
    case 'new':
      return 'New';
    case 'contacted':
      return 'Contacted';
    case 'interested':
      return 'Interested';
    case 'onboarding':
      return 'Onboarding';
    case 'onboarded':
      return 'Onboarded';
    case 'not_interested':
      return 'Not interested';
    default:
      return status.replaceAll('_', ' ');
  }
}

class PartnerLeadModel {
  final String leadId;
  final String businessName;
  final String contactName;
  final String phone;
  final String email;
  final String city;
  final String partnerType;
  final String status;
  final String note;
  final String? source;
  final List<String> categories;
  final DateTime? createdAt;
  final DateTime? updatedAt;

  const PartnerLeadModel({
    required this.leadId,
    this.businessName = '',
    this.contactName = '',
    this.phone = '',
    this.email = '',
    this.city = '',
    this.partnerType = 'vendor',
    this.status = 'new',
    this.note = '',
    this.source,
    this.categories = const [],
    this.createdAt,
    this.updatedAt,
  });

  factory PartnerLeadModel.fromMap(Map<String, dynamic> map) {
    final rawCats = map['categories'] ?? map['categoryIds'] ?? [];
    final singleCategory = map['category'] ?? map['categoryId'];
    return PartnerLeadModel(
      leadId: (map['leadId'] ?? map['id'] ?? '').toString(),
      businessName:
          (map['businessName'] ?? map['name'] ?? map['venueName'] ?? '')
              .toString(),
      contactName: (map['contactName'] ??
              map['contactPerson'] ??
              map['fullName'] ??
              map['ownerName'] ??
              '')
          .toString(),
      phone: (map['phone'] ?? map['primaryPhone'] ?? map['mobile'] ?? '')
          .toString(),
      email: (map['email'] ?? '').toString(),
      city: (map['city'] ?? map['location'] ?? '').toString(),
      partnerType: (map['partnerType'] ?? map['type'] ?? 'vendor').toString(),
      status: (map['status'] ?? 'new').toString(),
      note: (map['note'] ?? map['lastNote'] ?? map['notes'] ?? '').toString(),
      source: map['source']?.toString(),
      categories: rawCats is List
          ? rawCats.map((e) => e.toString()).toList()
          : singleCategory != null && singleCategory.toString().trim().isNotEmpty
              ? [singleCategory.toString()]
              : const [],
      createdAt: _parseDate(map['createdAt']),
      updatedAt: _parseDate(map['updatedAt']),
    );
  }

  static DateTime? _parseDate(dynamic raw) {
    if (raw == null) return null;
    if (raw is DateTime) return raw;
    if (raw is String) return DateTime.tryParse(raw)?.toLocal();
    if (raw is int) return DateTime.fromMillisecondsSinceEpoch(raw);
    if (raw is Map && raw['_seconds'] is num) {
      return DateTime.fromMillisecondsSinceEpoch(
        (raw['_seconds'] as num).toInt() * 1000,
      );
    }
    return null;
  }
}
