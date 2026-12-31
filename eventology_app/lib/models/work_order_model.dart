// Work order models for the Partner app (vendors + venues).
//
// Work orders are issued by Eventalogy owners/admins to a partner. A partner
// can accept with an itemised quote or decline with a reason, and respond to
// change requests with a revised quotation.

class WorkOrderQuoteItemModel {
  final String description;
  final double quantity;
  final String unit;
  final double unitRate;

  const WorkOrderQuoteItemModel({
    this.description = '',
    this.quantity = 1,
    this.unit = 'unit',
    this.unitRate = 0,
  });

  double get amount => quantity * unitRate;

  factory WorkOrderQuoteItemModel.fromMap(Map<String, dynamic> map) {
    return WorkOrderQuoteItemModel(
      description: (map['description'] ??
              map['specification'] ??
              map['itemName'] ??
              map['item'] ??
              map['name'] ??
              map['title'] ??
              '')
          .toString(),
      quantity: _parseDouble(map['quantity'] ?? map['qty']) ?? 1,
      unit: (map['unit'] ?? 'unit').toString(),
      unitRate:
          _parseDouble(
            map['unitRate'] ??
                map['rate'] ??
                map['unitPrice'] ??
                map['price'],
          ) ??
          0,
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'description': description,
      'quantity': quantity,
      'unit': unit,
      'unitRate': unitRate,
      'amount': amount,
    };
  }
}

double? _parseDouble(dynamic raw) {
  if (raw == null) return null;
  if (raw is num) return raw.toDouble();
  return double.tryParse(raw.toString().replaceAll(',', '').trim());
}

bool _parseBool(dynamic raw) {
  if (raw is bool) return raw;
  final text = raw?.toString().toLowerCase().trim() ?? '';
  return text == 'true' || text == 'yes' || text == '1';
}

DateTime? _parseDate(dynamic raw) {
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

List<String> _parseStringList(dynamic raw) {
  if (raw == null) return const [];
  if (raw is List) {
    return raw
        .map((e) {
          if (e is Map) {
            return (e['label'] ??
                    e['title'] ??
                    e['name'] ??
                    e['itemName'] ??
                    e['description'] ??
                    '')
                .toString();
          }
          return e.toString();
        })
        .map((e) => e.trim())
        .where((e) => e.isNotEmpty)
        .toList();
  }
  if (raw is String && raw.trim().isNotEmpty) {
    return raw
        .split(RegExp(r'[\n,;]'))
        .map((e) => e.trim())
        .where((e) => e.isNotEmpty)
        .toList();
  }
  return const [];
}

Map<String, String> _parseStringMap(dynamic raw) {
  if (raw == null) return const {};
  if (raw is Map) {
    final result = <String, String>{};
    raw.forEach((key, value) {
      if (value == null) return;
      if (value is List) {
        final joined = value
            .map((e) => e.toString().trim())
            .where((e) => e.isNotEmpty)
            .join(', ');
        if (joined.isNotEmpty) result[key.toString()] = joined;
      } else if (value is Map) {
        final nested = value.entries
            .where((e) => e.value != null && e.value.toString().trim().isNotEmpty)
            .map((e) => '${e.key}: ${e.value}')
            .join(', ');
        if (nested.isNotEmpty) result[key.toString()] = nested;
      } else {
        final text = value.toString().trim();
        if (text.isNotEmpty) result[key.toString()] = text;
      }
    });
    return result;
  }
  if (raw is String && raw.trim().isNotEmpty) {
    return {'details': raw.trim()};
  }
  return const {};
}

String _parseText(dynamic raw) {
  if (raw == null) return '';
  if (raw is String) return raw;
  if (raw is List) return raw.map((e) => e.toString()).join('\n');
  if (raw is Map) {
    return raw.entries
        .where((e) => e.value != null && e.value.toString().trim().isNotEmpty)
        .map((e) => '${_humanizeKey(e.key.toString())}: ${e.value}')
        .join('\n');
  }
  return raw.toString();
}

String _humanizeKey(String key) {
  final cleaned = key.replaceAll(RegExp(r'[_-]+'), ' ').trim();
  if (cleaned.isEmpty) return key;
  return cleaned
      .split(' ')
      .where((p) => p.isNotEmpty)
      .map((p) => '${p[0].toUpperCase()}${p.substring(1)}')
      .join(' ');
}

class WorkOrderChangeRequestModel {
  final String changeId;
  final String title;
  final String description;
  final String requestedBy;
  final String status; // pending | revised | submitted | accepted | rejected
  final DateTime? createdAt;
  final List<WorkOrderQuoteItemModel> revisedItems;
  final double? revisedTotal;
  final String? notes;
  final String? rejectionReason;
  final bool awaitingPartnerAcceptance;

  const WorkOrderChangeRequestModel({
    required this.changeId,
    this.title = '',
    this.description = '',
    this.requestedBy = 'owner',
    this.status = 'pending',
    this.createdAt,
    this.revisedItems = const [],
    this.revisedTotal,
    this.notes,
    this.rejectionReason,
    this.awaitingPartnerAcceptance = false,
  });

  factory WorkOrderChangeRequestModel.fromMap(Map<String, dynamic> map) {
    final revisionRaw = map['vendorRevision'];
    final revision = revisionRaw is Map
        ? Map<String, dynamic>.from(revisionRaw)
        : <String, dynamic>{};
    final rawItems = map['revisedItems'] ??
        map['items'] ??
        revision['scopeItems'] ??
        map['updatedScopeItems'] ??
        map['deltaItems'] ??
        [];
    final items = rawItems is List
        ? rawItems
              .whereType<Map>()
              .map(
                (e) => WorkOrderQuoteItemModel.fromMap(
                  Map<String, dynamic>.from(e),
                ),
              )
              .toList()
        : <WorkOrderQuoteItemModel>[];
    final status = (map['status'] ?? 'pending').toString();
    final awaiting =
        map['awaitingPartnerAcceptance'] == true ||
        status == 'awaiting_acceptance' ||
        status == 'revised_by_owner';
    return WorkOrderChangeRequestModel(
      changeId: (map['changeId'] ?? map['id'] ?? '').toString(),
      title: (map['title'] ??
              map['subject'] ??
              map['description'] ??
              'Change request')
          .toString(),
      description: _parseText(
        map['description'] ?? map['details'] ?? map['message'],
      ),
      requestedBy: (map['requestedBy'] ??
              map['requestedByRole'] ??
              revision['revisedBy'] ??
              'owner')
          .toString(),
      status: status,
      createdAt: _parseDate(
        map['createdAt'] ?? map['requestedAt'] ?? revision['revisedAt'],
      ),
      revisedItems: items,
      revisedTotal: _parseDouble(
        map['revisedTotal'] ??
            map['total'] ??
            revision['revisedTotal'] ??
            map['delta'],
      ),
      notes: (map['notes'] ?? revision['notes'])?.toString(),
      rejectionReason:
          (map['rejectionReason'] ?? map['rejectReason'])?.toString(),
      awaitingPartnerAcceptance: awaiting,
    );
  }

  bool get isPendingPartnerAction =>
      status == 'pending' ||
      status == 'pending_vendor' ||
      status == 'open' ||
      status == 'requested' ||
      awaitingPartnerAcceptance;

  String get statusLabel {
    switch (status) {
      case 'pending':
      case 'pending_vendor':
      case 'open':
      case 'requested':
        return 'Action needed';
      case 'revised':
      case 'submitted':
      case 'pending_owner':
        return 'Revised quote waiting for owner/admin';
      case 'awaiting_acceptance':
      case 'revised_by_owner':
        return 'Revised quote waiting for your acceptance';
      case 'accepted':
      case 'approved':
        return 'Accepted';
      case 'rejected':
        return 'Rejected';
      default:
        return status.replaceAll('_', ' ').toUpperCase();
    }
  }
}

class WorkOrderModel {
  final String workOrderId;
  final String eventId;
  final String eventTitle;
  final String vendorId;
  final String vendorName;
  final String venueId;
  final String venueName;
  final String partnerType; // vendor | venue
  final String status;
  final String title;

  final List<String> scopeItems;
  final List<String> vendorRequirements;
  final Map<String, String> venueDetails;
  final String paymentTerms;

  final String loadIn;
  final String setup;
  final String show;
  final String strike;

  final bool isOnboardedPartner;
  final DateTime? sentAt;
  final DateTime? deadlineAt;
  final DateTime? createdAt;

  final List<WorkOrderQuoteItemModel> quoteItems;
  final double? quoteTotal;
  final String? quoteNotes;
  final bool accepted;
  final bool declined;
  final String? declineReason;
  final String? pendingWith;
  final List<WorkOrderChangeRequestModel> changeRequests;

  const WorkOrderModel({
    required this.workOrderId,
    this.eventId = '',
    this.eventTitle = '',
    this.vendorId = '',
    this.vendorName = '',
    this.venueId = '',
    this.venueName = '',
    this.partnerType = 'vendor',
    this.status = 'sent',
    this.title = '',
    this.scopeItems = const [],
    this.vendorRequirements = const [],
    this.venueDetails = const {},
    this.paymentTerms = '',
    this.loadIn = '',
    this.setup = '',
    this.show = '',
    this.strike = '',
    this.isOnboardedPartner = false,
    this.sentAt,
    this.deadlineAt,
    this.createdAt,
    this.quoteItems = const [],
    this.quoteTotal,
    this.quoteNotes,
    this.accepted = false,
    this.declined = false,
    this.declineReason,
    this.pendingWith,
    this.changeRequests = const [],
  });

  factory WorkOrderModel.fromMap(Map<String, dynamic> map) {
    final scheduleRaw = map['schedule'];
    final schedule = scheduleRaw is Map
        ? Map<String, dynamic>.from(scheduleRaw)
        : <String, dynamic>{};
    final quoteRaw = map['quotation'] ?? map['quote'];
    final quote = quoteRaw is Map
        ? Map<String, dynamic>.from(quoteRaw)
        : <String, dynamic>{};
    final vendorQuoteRaw = map['vendorQuote'];
    final vendorQuote = vendorQuoteRaw is Map
        ? Map<String, dynamic>.from(vendorQuoteRaw)
        : <String, dynamic>{};
    final rawQuoteItems = quote['items'] ??
        vendorQuote['scopeItems'] ??
        vendorQuote['items'] ??
        map['quoteItems'] ??
        [];
    final quoteItems = rawQuoteItems is List
        ? rawQuoteItems
              .whereType<Map>()
              .map(
                (e) => WorkOrderQuoteItemModel.fromMap(
                  Map<String, dynamic>.from(e),
                ),
              )
              .toList()
        : <WorkOrderQuoteItemModel>[];
    final rawChanges = map['changeRequests'] ?? map['changes'] ?? [];
    final changes = rawChanges is List
        ? rawChanges
              .whereType<Map>()
              .map(
                (e) => WorkOrderChangeRequestModel.fromMap(
                  Map<String, dynamic>.from(e),
                ),
              )
              .toList()
        : <WorkOrderChangeRequestModel>[];
    final status = (map['status'] ?? 'sent').toString();
    final accepted =
        map['accepted'] == true ||
        status == 'accepted' ||
        status == 'in_progress' ||
        status == 'completed';
    final declined = map['declined'] == true || status == 'declined';
    final onboarded =
        _parseBool(map['isOnboardedPartner']) ||
        _parseBool(map['onboarded']) ||
        _parseBool(map['partnerOnboarded']) ||
        map['source']?.toString() == 'onboarded' ||
        map['partnerSource']?.toString() == 'onboarded' ||
        _parseDouble(map['responseWindowHours']) == 24 ||
        (map['partnerId'] != null &&
            map['partnerId'].toString().trim().isNotEmpty);
    final sentAt = _parseDate(
      map['sentAt'] ?? map['issuedAt'] ?? map['createdAt'],
    );
    return WorkOrderModel(
      workOrderId:
          (map['workOrderId'] ?? map['id'] ?? map['orderId'] ?? '').toString(),
      eventId: (map['eventId'] ?? '').toString(),
      eventTitle:
          (map['eventTitle'] ?? map['eventName'] ?? map['title'] ?? '')
              .toString(),
      vendorId: (map['vendorId'] ?? '').toString(),
      vendorName: (map['vendorName'] ?? '').toString(),
      venueId: (map['venueId'] ?? '').toString(),
      venueName: (map['venueName'] ?? '').toString(),
      partnerType: (map['partnerType'] ?? map['type'] ?? 'vendor').toString(),
      status: status,
      title: (map['title'] ?? map['scopeTitle'] ?? '').toString(),
      scopeItems: _parseStringList(
        map['scopeItems'] ?? map['scope'] ?? map['deliverables'],
      ),
      vendorRequirements: _parseStringList(
        map['vendorRequirements'] ??
            map['requirements'] ??
            map['vendorDeliverables'],
      ),
      venueDetails: _parseStringMap(
        map['venueDetails'] ?? map['venue'] ?? map['venueRequirements'],
      ),
      paymentTerms: _parseText(
        map['paymentTerms'] ?? map['paymentSchedule'] ?? map['terms'],
      ),
      loadIn: _parseText(
        schedule['loadIn'] ?? schedule['load_in'] ?? map['loadIn'],
      ),
      setup: _parseText(
        schedule['setup'] ?? schedule['setupTime'] ?? map['setup'],
      ),
      show: _parseText(schedule['show'] ?? schedule['showTime'] ?? map['show']),
      strike: _parseText(
        schedule['strike'] ?? schedule['strikeTime'] ?? map['strike'],
      ),
      isOnboardedPartner: onboarded,
      sentAt: sentAt,
      deadlineAt: _parseDate(
        map['deadlineAt'] ?? map['respondBy'] ?? map['responseDueAt'],
      ),
      createdAt: _parseDate(map['createdAt']),
      quoteItems: quoteItems,
      quoteTotal:
          _parseDouble(
            quote['total'] ??
                quote['totalAmount'] ??
                map['quoteTotal'] ??
                map['quotedTotal'] ??
                vendorQuote['quotedTotal'],
          ) ??
          (quoteItems.isEmpty
              ? null
              : quoteItems.fold<double>(0, (sum, i) => sum + i.amount)),
      quoteNotes:
          (quote['notes'] ?? map['quoteNotes'] ?? vendorQuote['notes'])
              ?.toString(),
      accepted: accepted,
      declined: declined,
      declineReason: map['declineReason']?.toString(),
      pendingWith:
          map['pendingWith']?.toString() ??
          (status == 'quoted' ||
                  status == 'pending_owner' ||
                  status == 'pending_admin' ||
                  status == 'change_pending_owner'
              ? 'owner/admin'
              : null),
      changeRequests: changes,
    );
  }

  /// Onboarded partners get a 24-hour response window; external contacts get
  /// 36 hours.
  Duration get responseWindow =>
      isOnboardedPartner ? const Duration(hours: 24) : const Duration(hours: 36);

  DateTime get effectiveDeadline =>
      deadlineAt ?? (sentAt ?? createdAt ?? DateTime.now()).add(responseWindow);

  DateTime? get _deadlineStart => sentAt ?? createdAt;

  String get deadlineWindowLabel =>
      isOnboardedPartner ? '24h (onboarded partner)' : '36h (external contact)';

  Duration remainingAt(DateTime now) {
    final start = _deadlineStart;
    final deadline = deadlineAt ?? (start ?? now).add(responseWindow);
    final diff = deadline.difference(now);
    return diff.isNegative ? Duration.zero : diff;
  }

  bool isExpiredAt(DateTime now) {
    if (declined || accepted) return false;
    final start = _deadlineStart;
    if (start == null && deadlineAt == null) return false;
    return remainingAt(now) <= Duration.zero;
  }

  String formatRemaining(Duration remaining) {
    if (remaining <= Duration.zero) return 'Expired';
    final hours = remaining.inHours;
    final minutes = remaining.inMinutes.remainder(60);
    if (hours > 0) return '${hours}h ${minutes}m left';
    final seconds = remaining.inSeconds.remainder(60);
    return '${minutes}m ${seconds}s left';
  }

  bool get isWaitingOnOwnerAdmin =>
      pendingWith == 'owner/admin' ||
      status == 'quoted' ||
      status == 'pending_owner' ||
      status == 'pending_admin';

  String get statusLabel {
    if (accepted) return 'Accepted';
    if (declined) return 'Declined';
    switch (status) {
      case 'sent':
      case 'issued':
        return 'Awaiting your response';
      case 'quoted':
      case 'quotation_submitted':
        return 'Quote submitted · Pending owner/admin';
      case 'pending_owner':
      case 'pending_admin':
        return 'Pending owner/admin';
      case 'revised':
        return 'Revised quote pending owner/admin';
      case 'in_progress':
        return 'In progress';
      case 'completed':
        return 'Completed';
      case 'cancelled':
        return 'Cancelled';
      default:
        return status.replaceAll('_', ' ').toUpperCase();
    }
  }

  bool get canRespond => !accepted && !declined && status != 'cancelled';
}

class WorkOrderListResponse {
  final List<WorkOrderModel> workOrders;
  const WorkOrderListResponse(this.workOrders);
}
