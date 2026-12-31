/// Event group chat models (host, vendors, Eventalogy coordinator, Stud).
class GroupChatParticipantModel {
  final String participantId;
  final String role;
  final String displayName;
  final String? userId;
  final String? vendorId;
  final DateTime? addedAt;

  const GroupChatParticipantModel({
    required this.participantId,
    required this.role,
    required this.displayName,
    this.userId,
    this.vendorId,
    this.addedAt,
  });

  static DateTime? _parseDate(dynamic value) {
    if (value == null) return null;
    if (value is DateTime) return value;
    if (value is String) return DateTime.tryParse(value);
    return null;
  }

  factory GroupChatParticipantModel.fromMap(Map<String, dynamic> map) {
    return GroupChatParticipantModel(
      participantId: map['participantId']?.toString() ?? '',
      role: map['role']?.toString() ?? 'vendor',
      displayName: map['displayName']?.toString() ?? 'Participant',
      userId: map['userId']?.toString(),
      vendorId: map['vendorId']?.toString(),
      addedAt: _parseDate(map['addedAt']),
    );
  }

  String get roleLabel {
    switch (role.toLowerCase()) {
      case 'host':
        return 'Host';
      case 'vendor':
        return 'Vendor';
      case 'coordinator':
        return 'Eventalogy Coordinator';
      case 'stud':
        return 'Stud';
      case 'system':
        return 'System';
      default:
        return role;
    }
  }
}

class GroupChatRoomModel {
  final String eventId;
  final String? eventTitle;
  final String createdBy;
  final DateTime? createdAt;
  final DateTime? updatedAt;
  final List<GroupChatParticipantModel> participants;

  const GroupChatRoomModel({
    required this.eventId,
    this.eventTitle,
    required this.createdBy,
    this.createdAt,
    this.updatedAt,
    this.participants = const [],
  });

  static DateTime? _parseDate(dynamic value) {
    if (value == null) return null;
    if (value is DateTime) return value;
    if (value is String) return DateTime.tryParse(value);
    return null;
  }

  factory GroupChatRoomModel.fromMap(Map<String, dynamic> map) {
    final rawParticipants = map['participants'];
    final participants = <GroupChatParticipantModel>[];
    if (rawParticipants is List) {
      for (final raw in rawParticipants) {
        if (raw is Map) {
          participants.add(
            GroupChatParticipantModel.fromMap(
              Map<String, dynamic>.from(raw),
            ),
          );
        }
      }
    }
    return GroupChatRoomModel(
      eventId: map['eventId']?.toString() ?? '',
      eventTitle: map['eventTitle']?.toString(),
      createdBy: map['createdBy']?.toString() ?? '',
      createdAt: _parseDate(map['createdAt']),
      updatedAt: _parseDate(map['updatedAt']),
      participants: participants,
    );
  }

  String get displayTitle {
    final title = eventTitle?.trim() ?? '';
    return title.isNotEmpty ? title : 'Event $eventId';
  }

  int get participantCount => participants.length;

  String get participantSummary {
    if (participants.isEmpty) return 'No participants';
    final names = participants
        .where((p) => p.role != 'stud' && p.role != 'system')
        .map((p) => p.displayName)
        .where((name) => name.trim().isNotEmpty)
        .take(3)
        .toList();
    if (names.isEmpty) return '${participants.length} participants';
    final extra = participants.length > names.length
        ? ' +${participants.length - names.length}'
        : '';
    return '${names.join(', ')}$extra';
  }
}

class GroupChatMessageModel {
  final String messageId;
  final String eventId;
  final String senderRole;
  final String senderId;
  final String senderName;
  final String text;
  final DateTime? createdAt;
  final Map<String, dynamic>? metadata;

  const GroupChatMessageModel({
    required this.messageId,
    required this.eventId,
    required this.senderRole,
    required this.senderId,
    required this.senderName,
    required this.text,
    this.createdAt,
    this.metadata,
  });

  static DateTime? _parseDate(dynamic value) {
    if (value == null) return null;
    if (value is DateTime) return value;
    if (value is String) return DateTime.tryParse(value);
    return null;
  }

  factory GroupChatMessageModel.fromMap(Map<String, dynamic> map) {
    return GroupChatMessageModel(
      messageId: map['messageId']?.toString() ?? '',
      eventId: map['eventId']?.toString() ?? '',
      senderRole: map['senderRole']?.toString() ?? 'system',
      senderId: map['senderId']?.toString() ?? '',
      senderName: map['senderName']?.toString() ?? 'Participant',
      text: map['text']?.toString() ?? '',
      createdAt: _parseDate(map['createdAt']),
      metadata: map['metadata'] is Map
          ? Map<String, dynamic>.from(map['metadata'] as Map)
          : null,
    );
  }

  bool get isVendor => senderRole.toLowerCase() == 'vendor';
  bool get isCoordinator => senderRole.toLowerCase() == 'coordinator';
  bool get isStud => senderRole.toLowerCase() == 'stud';
  bool get isHost => senderRole.toLowerCase() == 'host';

  String get senderRoleLabel {
    switch (senderRole.toLowerCase()) {
      case 'host':
        return 'Host';
      case 'vendor':
        return 'Vendor';
      case 'coordinator':
        return 'Eventalogy Coordinator';
      case 'stud':
        return 'Stud';
      case 'system':
        return 'System';
      default:
        return senderRole;
    }
  }
}
