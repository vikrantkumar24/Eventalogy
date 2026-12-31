/// Vendor 24-hour verification / deny-and-swap request models.
class BackupVendorRecommendationModel {
  final String vendorId;
  final String name;
  final String? category;
  final String? city;
  final double? rating;
  final bool? verified;
  final double? score;
  final String? reason;

  const BackupVendorRecommendationModel({
    required this.vendorId,
    required this.name,
    this.category,
    this.city,
    this.rating,
    this.verified,
    this.score,
    this.reason,
  });

  factory BackupVendorRecommendationModel.fromMap(Map<String, dynamic> map) {
    return BackupVendorRecommendationModel(
      vendorId: map['vendorId']?.toString() ?? '',
      name: map['name']?.toString() ??
          map['businessName']?.toString() ??
          map['vendorId']?.toString() ??
          'Backup vendor',
      category: map['category']?.toString(),
      city: map['city']?.toString(),
      rating: (map['rating'] as num?)?.toDouble(),
      verified: map['verified'] is bool ? map['verified'] as bool : null,
      score: (map['score'] as num?)?.toDouble(),
      reason: map['reason']?.toString(),
    );
  }
}

class VendorVerificationRequestModel {
  final String requestId;
  final String vendorId;
  final String? vendorName;
  final String? workflowId;
  final String? eventId;
  final String? packageId;
  final String? category;
  final String? city;
  final String requestedBy;
  final String? requestedByRole;
  final bool preferredByUser;
  final DateTime? requestedAt;
  final DateTime? expiresAt;
  final String status; // pending | verified | denied | expired
  final DateTime? decidedAt;
  final String? decidedBy;
  final String? decisionNote;
  final String? denyReason;
  final List<BackupVendorRecommendationModel> backupRecommendations;
  final bool swapTriggered;
  final DateTime? updatedAt;

  const VendorVerificationRequestModel({
    required this.requestId,
    required this.vendorId,
    this.vendorName,
    this.workflowId,
    this.eventId,
    this.packageId,
    this.category,
    this.city,
    required this.requestedBy,
    this.requestedByRole,
    this.preferredByUser = false,
    this.requestedAt,
    this.expiresAt,
    required this.status,
    this.decidedAt,
    this.decidedBy,
    this.decisionNote,
    this.denyReason,
    this.backupRecommendations = const [],
    this.swapTriggered = false,
    this.updatedAt,
  });

  static DateTime? _parseDate(dynamic value) {
    if (value == null) return null;
    if (value is DateTime) return value;
    if (value is String) return DateTime.tryParse(value);
    if (value is int) return DateTime.fromMillisecondsSinceEpoch(value);
    if (value is Map && value['_seconds'] is num) {
      final seconds = (value['_seconds'] as num).toInt();
      final nanos = (value['_nanoseconds'] as num?)?.toInt() ?? 0;
      return DateTime.fromMillisecondsSinceEpoch(seconds * 1000 + nanos ~/ 1000000);
    }
    return null;
  }

  factory VendorVerificationRequestModel.fromMap(Map<String, dynamic> map) {
    final rawBackups = map['backupRecommendations'];
    final backups = <BackupVendorRecommendationModel>[];
    if (rawBackups is List) {
      for (final item in rawBackups) {
        if (item is Map) {
          backups.add(
            BackupVendorRecommendationModel.fromMap(
              Map<String, dynamic>.from(item),
            ),
          );
        }
      }
    }
    return VendorVerificationRequestModel(
      requestId: map['requestId']?.toString() ?? '',
      vendorId: map['vendorId']?.toString() ?? '',
      vendorName: map['vendorName']?.toString(),
      workflowId: map['workflowId']?.toString(),
      eventId: map['eventId']?.toString(),
      packageId: map['packageId']?.toString(),
      category: map['category']?.toString(),
      city: map['city']?.toString(),
      requestedBy: map['requestedBy']?.toString() ?? '',
      requestedByRole: map['requestedByRole']?.toString(),
      preferredByUser: map['preferredByUser'] == true,
      requestedAt: _parseDate(map['requestedAt']),
      expiresAt: _parseDate(map['expiresAt']),
      status: map['status']?.toString() ?? 'pending',
      decidedAt: _parseDate(map['decidedAt']),
      decidedBy: map['decidedBy']?.toString(),
      decisionNote: map['decisionNote']?.toString(),
      denyReason: map['denyReason']?.toString(),
      backupRecommendations: backups,
      swapTriggered: map['swapTriggered'] == true,
      updatedAt: _parseDate(map['updatedAt']),
    );
  }

  bool get isPending => status == 'pending';
  bool get isVerified => status == 'verified';
  bool get isDenied => status == 'denied';
  bool get isExpired => status == 'expired';

  bool isExpiredAt(DateTime now) {
    if (!isPending || expiresAt == null) return false;
    return !now.isBefore(expiresAt!);
  }

  Duration remainingAt(DateTime now) {
    if (expiresAt == null) return Duration.zero;
    final diff = expiresAt!.difference(now);
    return diff.isNegative ? Duration.zero : diff;
  }

  String get statusLabel {
    switch (status.toLowerCase()) {
      case 'pending':
        return 'PENDING';
      case 'verified':
        return 'VERIFIED';
      case 'denied':
        return 'DENIED';
      case 'expired':
        return 'EXPIRED';
      default:
        return status.toUpperCase();
    }
  }
}
