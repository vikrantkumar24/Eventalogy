/// VL-01 partner inventory item model.
///
/// Shared by the in-app inventory table, CSV/XLSX template import and the
/// `/api/partner/inventory` endpoints.
class PartnerInventoryItemModel {
  final String itemId;
  final String categoryId;
  final String itemName;
  final String specification;
  final String unit;
  final int quantity;
  final String rateType; // rental | one_time | both
  final double? rentalRate;
  final double? oneTimeRate;
  final String rateCover;
  final double extraCharge;
  final bool manpowerIncluded;
  final double manpowerCharge;
  final double transportIncludedKm;
  final double transportCharge;
  final String setupTime;
  final String strikeTime;
  final String stagesIncluded;
  final String photoUrl;
  final String licenseRef;
  final String notes;

  const PartnerInventoryItemModel({
    this.itemId = '',
    this.categoryId = '',
    this.itemName = '',
    this.specification = '',
    this.unit = '',
    this.quantity = 0,
    this.rateType = 'rental',
    this.rentalRate,
    this.oneTimeRate,
    this.rateCover = '',
    this.extraCharge = 0,
    this.manpowerIncluded = false,
    this.manpowerCharge = 0,
    this.transportIncludedKm = 0,
    this.transportCharge = 0,
    this.setupTime = '',
    this.strikeTime = '',
    this.stagesIncluded = '',
    this.photoUrl = '',
    this.licenseRef = '',
    this.notes = '',
  });

  static double? _toDouble(dynamic raw) {
    if (raw == null) return null;
    if (raw is num) return raw.toDouble();
    final text = raw.toString().trim().replaceAll(',', '').replaceAll('₹', '');
    if (text.isEmpty) return null;
    return double.tryParse(text);
  }

  static int _toInt(dynamic raw) {
    if (raw == null) return 0;
    if (raw is int) return raw;
    if (raw is num) return raw.round();
    return int.tryParse(raw.toString().trim()) ??
        (double.tryParse(raw.toString().trim())?.round() ?? 0);
  }

  static bool _toBool(dynamic raw) {
    if (raw is bool) return raw;
    final text = raw?.toString().trim().toLowerCase() ?? '';
    return text == 'true' || text == 'yes' || text == '1' || text == 'y';
  }

  static String _normalizeRateType(dynamic raw) {
    final text = raw?.toString().trim().toLowerCase() ?? '';
    if (text == 'one_time' ||
        text == 'one-time' ||
        text == 'onetime' ||
        text == 'one time') {
      return 'one_time';
    }
    if (text == 'both' || text == 'rental_and_one_time') return 'both';
    if (text == 'rental' || text == 'per_day' || text == 'daily') {
      return 'rental';
    }
    return text.isEmpty ? 'rental' : text;
  }

  factory PartnerInventoryItemModel.fromMap(Map<String, dynamic> map) {
    return PartnerInventoryItemModel(
      itemId:
          (map['itemId'] ?? map['id'] ?? map['inventoryId'] ?? '').toString(),
      categoryId: (map['categoryId'] ?? map['category'] ?? '').toString(),
      itemName: (map['itemName'] ?? map['name'] ?? '').toString(),
      specification: (map['specification'] ?? map['spec'] ?? '').toString(),
      unit: (map['unit'] ?? '').toString(),
      quantity: _toInt(map['quantity'] ?? map['qty']),
      rateType: _normalizeRateType(map['rateType']),
      rentalRate: _toDouble(map['rentalRate']),
      oneTimeRate: _toDouble(map['oneTimeRate']),
      rateCover: (map['rateCover'] ?? '').toString(),
      extraCharge: _toDouble(map['extraCharge']) ?? 0,
      manpowerIncluded: _toBool(map['manpowerIncluded']),
      manpowerCharge: _toDouble(map['manpowerCharge']) ?? 0,
      transportIncludedKm: _toDouble(map['transportIncludedKm']) ?? 0,
      transportCharge: _toDouble(map['transportCharge']) ?? 0,
      setupTime: (map['setupTime'] ?? '').toString(),
      strikeTime: (map['strikeTime'] ?? '').toString(),
      stagesIncluded: map['stagesIncluded'] is List
          ? (map['stagesIncluded'] as List).join(', ')
          : (map['stagesIncluded'] ?? '').toString(),
      photoUrl: (map['photoUrl'] ?? map['photo'] ?? '').toString(),
      licenseRef: (map['licenseRef'] ?? '').toString(),
      notes: (map['notes'] ?? '').toString(),
    );
  }

  Map<String, dynamic> toMap() {
    return {
      if (itemId.isNotEmpty) 'itemId': itemId,
      'categoryId': categoryId,
      'itemName': itemName,
      'specification': specification,
      'unit': unit,
      'quantity': quantity,
      'rateType': rateType,
      if (rentalRate != null) 'rentalRate': rentalRate,
      if (oneTimeRate != null) 'oneTimeRate': oneTimeRate,
      'rateCover': rateCover,
      'extraCharge': extraCharge,
      'manpowerIncluded': manpowerIncluded,
      'manpowerCharge': manpowerCharge,
      'transportIncludedKm': transportIncludedKm,
      'transportCharge': transportCharge,
      'setupTime': setupTime,
      'strikeTime': strikeTime,
      'stagesIncluded': stagesIncluded,
      'photoUrl': photoUrl,
      'licenseRef': licenseRef,
      'notes': notes,
    };
  }

  PartnerInventoryItemModel copyWith({
    String? itemId,
    String? categoryId,
    String? itemName,
    String? specification,
    String? unit,
    int? quantity,
    String? rateType,
    double? rentalRate,
    double? oneTimeRate,
    String? rateCover,
    double? extraCharge,
    bool? manpowerIncluded,
    double? manpowerCharge,
    double? transportIncludedKm,
    double? transportCharge,
    String? setupTime,
    String? strikeTime,
    String? stagesIncluded,
    String? photoUrl,
    String? licenseRef,
    String? notes,
  }) {
    return PartnerInventoryItemModel(
      itemId: itemId ?? this.itemId,
      categoryId: categoryId ?? this.categoryId,
      itemName: itemName ?? this.itemName,
      specification: specification ?? this.specification,
      unit: unit ?? this.unit,
      quantity: quantity ?? this.quantity,
      rateType: rateType ?? this.rateType,
      rentalRate: rentalRate ?? this.rentalRate,
      oneTimeRate: oneTimeRate ?? this.oneTimeRate,
      rateCover: rateCover ?? this.rateCover,
      extraCharge: extraCharge ?? this.extraCharge,
      manpowerIncluded: manpowerIncluded ?? this.manpowerIncluded,
      manpowerCharge: manpowerCharge ?? this.manpowerCharge,
      transportIncludedKm: transportIncludedKm ?? this.transportIncludedKm,
      transportCharge: transportCharge ?? this.transportCharge,
      setupTime: setupTime ?? this.setupTime,
      strikeTime: strikeTime ?? this.strikeTime,
      stagesIncluded: stagesIncluded ?? this.stagesIncluded,
      photoUrl: photoUrl ?? this.photoUrl,
      licenseRef: licenseRef ?? this.licenseRef,
      notes: notes ?? this.notes,
    );
  }

  /// Returns readable validation errors keyed by field name.
  Map<String, String> validate() {
    final errors = <String, String>{};
    if (categoryId.trim().isEmpty) {
      errors['categoryId'] = 'Category is required';
    }
    if (itemName.trim().isEmpty) {
      errors['itemName'] = 'Item name is required';
    }
    if (unit.trim().isEmpty) {
      errors['unit'] = 'Unit is required';
    }
    if (quantity <= 0) {
      errors['quantity'] = 'Quantity is required and must be greater than 0';
    }
    final isRental = rateType == 'rental' || rateType == 'both';
    final isOneTime = rateType == 'one_time' || rateType == 'both';
    if (isRental && (rentalRate == null || rentalRate! <= 0)) {
      errors['rentalRate'] = 'Rental rate is required';
    }
    if (isOneTime && (oneTimeRate == null || oneTimeRate! <= 0)) {
      errors['oneTimeRate'] = 'One-time rate is required';
    }
    if (!isRental && !isOneTime) {
      errors['rateType'] = 'Choose rental, one-time or both';
    }
    if (photoUrl.trim().isEmpty) {
      errors['photoUrl'] = 'Photo URL is required';
    } else if (!photoUrl.trim().startsWith('http')) {
      errors['photoUrl'] = 'Photo URL must start with http(s)://';
    }
    return errors;
  }

  String get rateTypeLabel {
    switch (rateType) {
      case 'one_time':
        return 'One-time';
      case 'both':
        return 'Rental & one-time';
      default:
        return 'Rental';
    }
  }

  String get displayRate {
    switch (rateType) {
      case 'one_time':
        return oneTimeRate != null
            ? '₹${oneTimeRate!.toStringAsFixed(0)} one-time'
            : 'Rate not set';
      case 'both':
        return '₹${rentalRate?.toStringAsFixed(0) ?? '-'} rental · ₹${oneTimeRate?.toStringAsFixed(0) ?? '-'} one-time';
      default:
        return rentalRate != null
            ? '₹${rentalRate!.toStringAsFixed(0)} / day'
            : 'Rate not set';
    }
  }
}

class InventoryImportRowResult {
  final int row;
  final String itemName;
  final String status; // ok | error | duplicate
  final String? message;

  const InventoryImportRowResult({
    required this.row,
    this.itemName = '',
    this.status = 'ok',
    this.message,
  });

  factory InventoryImportRowResult.fromMap(Map<String, dynamic> map) {
    return InventoryImportRowResult(
      row: (map['row'] as num?)?.toInt() ?? 0,
      itemName: (map['itemName'] ?? map['name'] ?? '').toString(),
      status: (map['status'] ?? (map['error'] != null ? 'error' : 'ok'))
          .toString(),
      message: (map['message'] ?? map['error'])?.toString(),
    );
  }

  bool get hasError => status == 'error';
}

class InventoryImportError {
  final int row;
  final String field;
  final String message;

  const InventoryImportError({
    required this.row,
    this.field = '',
    required this.message,
  });

  factory InventoryImportError.fromMap(Map<String, dynamic> map) {
    return InventoryImportError(
      row: (map['row'] as num?)?.toInt() ?? 0,
      field: (map['field'] ?? '').toString(),
      message: (map['message'] ?? map['error'] ?? 'Invalid row').toString(),
    );
  }
}

class InventoryImportResultModel {
  final bool committed;
  final bool preview;
  final List<PartnerInventoryItemModel> items;
  final List<InventoryImportRowResult> rows;
  final List<InventoryImportError> errors;
  final int importedCount;
  final String? message;

  const InventoryImportResultModel({
    this.committed = false,
    this.preview = false,
    this.items = const [],
    this.rows = const [],
    this.errors = const [],
    this.importedCount = 0,
    this.message,
  });

  bool get hasErrors => errors.isNotEmpty || rows.any((r) => r.hasError);

  factory InventoryImportResultModel.fromMap(
    Map<String, dynamic> map, {
    bool requestedCommit = false,
  }) {
    final rawItems = map['items'] ?? map['rows'] ?? [];
    final rawRows = map['results'] ?? map['rows'];
    final rawErrors = map['errors'] ?? [];

    final items = <PartnerInventoryItemModel>[];
    final rowResults = <InventoryImportRowResult>[];
    if (rawItems is List) {
      for (final entry in rawItems) {
        if (entry is Map) {
          final m = Map<String, dynamic>.from(entry);
          items.add(PartnerInventoryItemModel.fromMap(m));
          rowResults.add(
            InventoryImportRowResult.fromMap({
              'row': m['row'] ?? rowResults.length + 1,
              'itemName': m['itemName'] ?? m['name'] ?? '',
              'status': m['status'] ?? (m['error'] != null ? 'error' : 'ok'),
              'message': m['message'] ?? m['error'],
            }),
          );
        }
      }
    }
    if (rawRows is List) {
      rowResults
        ..clear()
        ..addAll(
          rawRows.whereType<Map>().map(
            (e) => InventoryImportRowResult.fromMap(
              Map<String, dynamic>.from(e),
            ),
          ),
        );
    }

    final errors = <InventoryImportError>[];
    if (rawErrors is List) {
      for (final entry in rawErrors) {
        if (entry is Map) {
          errors.add(
            InventoryImportError.fromMap(Map<String, dynamic>.from(entry)),
          );
        } else if (entry != null) {
          errors.add(InventoryImportError(row: 0, message: entry.toString()));
        }
      }
    }
    final committed =
        map['committed'] == true ||
        (requestedCommit && map['committed'] != false);
    final preview =
        map['preview'] == true ||
        map['dryRun'] == true ||
        (!committed && map['preview'] != false);
    final importedCount =
        (map['importedCount'] as num?)?.toInt() ??
        (map['createdCount'] as num?)?.toInt() ??
        (map['savedCount'] as num?)?.toInt() ??
        (committed ? items.length : 0);
    return InventoryImportResultModel(
      committed: committed,
      preview: preview,
      items: items,
      rows: rowResults,
      errors: errors,
      importedCount: importedCount,
      message: map['message']?.toString(),
    );
  }
}
