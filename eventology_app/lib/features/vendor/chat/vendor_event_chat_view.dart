import 'dart:async';

import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../../../core/theme/app_colors.dart';
import '../../../models/group_chat_model.dart';
import '../../../services/group_chat_api_service.dart';

/// Vendor Event Chat screen: lists event group chats the vendor belongs to,
/// reads messages and sends vendor messages. Uses polling for updates.
class VendorEventChatView extends StatefulWidget {
  final GroupChatApiService? apiService;
  final Duration pollInterval;

  const VendorEventChatView({
    super.key,
    this.apiService,
    this.pollInterval = const Duration(seconds: 5),
  });

  @override
  State<VendorEventChatView> createState() => _VendorEventChatViewState();
}

class _VendorEventChatViewState extends State<VendorEventChatView> {
  late final GroupChatApiService _apiService;
  List<GroupChatRoomModel> _rooms = [];
  bool _loadingRooms = true;
  String? _roomsError;

  GroupChatRoomModel? _selectedRoom;
  List<GroupChatMessageModel> _messages = [];
  bool _loadingMessages = false;
  String? _messagesError;
  bool _sending = false;

  final TextEditingController _messageController = TextEditingController();
  final ScrollController _scrollController = ScrollController();
  Timer? _pollTimer;

  static final DateFormat _timeFormat = DateFormat('hh:mm a');

  @override
  void initState() {
    super.initState();
    _apiService = widget.apiService ?? GroupChatApiService();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _loadRooms();
    });
  }

  @override
  void dispose() {
    _pollTimer?.cancel();
    _messageController.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  Future<void> _loadRooms({bool silent = false}) async {
    if (!silent) {
      setState(() {
        _loadingRooms = true;
        _roomsError = null;
      });
    }
    try {
      final rooms = await _apiService.fetchRooms();
      if (!mounted) return;
      setState(() {
        _rooms = rooms;
        _loadingRooms = false;
        _roomsError = null;
      });
    } catch (err) {
      if (!mounted) return;
      if (!silent) {
        setState(() {
          _loadingRooms = false;
          _roomsError = err.toString().replaceAll('Exception: ', '');
        });
      }
    }
  }

  void _selectRoom(GroupChatRoomModel room) {
    setState(() {
      _selectedRoom = room;
      _messages = [];
      _loadingMessages = true;
      _messagesError = null;
    });
    _pollTimer?.cancel();
    _loadMessages(room.eventId);
    if (widget.pollInterval > Duration.zero) {
      _pollTimer = Timer.periodic(widget.pollInterval, (_) {
        _pollMessages();
      });
    }
  }

  void _closeRoom() {
    _pollTimer?.cancel();
    _pollTimer = null;
    setState(() {
      _selectedRoom = null;
      _messages = [];
      _messagesError = null;
      _loadingMessages = false;
    });
    _loadRooms(silent: true);
  }

  Future<void> _loadMessages(String eventId, {bool silent = false}) async {
    if (!silent) {
      setState(() {
        _loadingMessages = true;
        _messagesError = null;
      });
    }
    try {
      final messages = await _apiService.fetchMessages(eventId, limit: 100);
      if (!mounted || _selectedRoom?.eventId != eventId) return;
      setState(() {
        _messages = messages;
        _loadingMessages = false;
        _messagesError = null;
      });
      _scrollToBottom();
    } catch (err) {
      if (!mounted || _selectedRoom?.eventId != eventId) return;
      if (!silent) {
        setState(() {
          _loadingMessages = false;
          _messagesError = err.toString().replaceAll('Exception: ', '');
        });
      }
    }
  }

  Future<void> _pollMessages() async {
    final room = _selectedRoom;
    if (room == null || _loadingMessages) return;
    try {
      final messages = await _apiService.fetchMessages(room.eventId, limit: 100);
      if (!mounted || _selectedRoom?.eventId != room.eventId) return;
      final changed = messages.length != _messages.length ||
          (messages.isNotEmpty &&
              _messages.isNotEmpty &&
              messages.last.messageId != _messages.last.messageId);
      if (changed) {
        setState(() => _messages = messages);
        _scrollToBottom();
      }
    } catch (_) {
      // Silent polling failure; manual refresh or next poll retries.
    }
  }

  Future<void> _sendMessage() async {
    final room = _selectedRoom;
    final text = _messageController.text.trim();
    if (room == null || text.isEmpty || _sending) return;
    setState(() => _sending = true);
    try {
      final message = await _apiService.sendMessage(room.eventId, text);
      if (!mounted) return;
      setState(() {
        if (!_messages.any((m) => m.messageId == message.messageId)) {
          _messages = [..._messages, message];
        }
        _sending = false;
      });
      _messageController.clear();
      _scrollToBottom();
    } catch (err) {
      if (!mounted) return;
      setState(() => _sending = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            err.toString().replaceAll('Exception: ', ''),
          ),
        ),
      );
    }
  }

  void _scrollToBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!_scrollController.hasClients) return;
      _scrollController.animateTo(
        _scrollController.position.maxScrollExtent,
        duration: const Duration(milliseconds: 200),
        curve: Curves.easeOut,
      );
    });
  }

  @override
  Widget build(BuildContext context) {
    final room = _selectedRoom;
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        backgroundColor: AppColors.background,
        elevation: 0,
        leading: room != null
            ? IconButton(
                key: const Key('chat_back_button'),
                icon: const Icon(Icons.arrow_back_rounded),
                tooltip: 'All event chats',
                onPressed: _closeRoom,
              )
            : null,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              room != null ? room.displayTitle : 'Event chat',
              style: const TextStyle(
                color: AppColors.textPrimary,
                fontSize: 16,
                fontWeight: FontWeight.w600,
              ),
            ),
            const SizedBox(height: 2),
            Text(
              room != null
                  ? '${room.eventId} • ${room.participantCount} participants'
                  : 'Chat with the host, coordinator & Stud',
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                color: AppColors.textSecondary,
                fontSize: 12.5,
              ),
            ),
          ],
        ),
        actions: [
          IconButton(
            key: const Key('vendor_chat_refresh_button'),
            icon: const Icon(Icons.refresh_rounded, color: AppColors.textPrimary),
            tooltip: room != null ? 'Refresh messages' : 'Refresh event chats',
            onPressed: () {
              if (room != null) {
                _loadMessages(room.eventId);
              } else {
                _loadRooms();
              }
            },
          ),
        ],
      ),
      body: room != null ? _buildThread(room) : _buildRoomsList(),
    );
  }

  Widget _buildRoomsList() {
    if (_loadingRooms && _rooms.isEmpty) {
      return const Center(
        child: CircularProgressIndicator(color: AppColors.primary),
      );
    }
    if (_roomsError != null && _rooms.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(
                Icons.cloud_off_rounded,
                color: AppColors.textSecondary,
                size: 36,
              ),
              const SizedBox(height: 12),
              const Text(
                "Couldn't load event chats",
                style: TextStyle(
                  color: AppColors.textPrimary,
                  fontSize: 15,
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                _roomsError!,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  color: AppColors.textSecondary,
                  fontSize: 12.5,
                ),
              ),
              const SizedBox(height: 14),
              ElevatedButton.icon(
                onPressed: () => _loadRooms(),
                icon: const Icon(Icons.refresh_rounded, size: 17),
                label: const Text('Try again'),
              ),
            ],
          ),
        ),
      );
    }
    if (_rooms.isEmpty) {
      return RefreshIndicator(
        color: AppColors.primary,
        backgroundColor: AppColors.surface,
        onRefresh: _loadRooms,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(24),
          children: [
            const SizedBox(height: 80),
            const Icon(
              Icons.forum_outlined,
              size: 42,
              color: AppColors.textSecondary,
            ),
            const SizedBox(height: 12),
            const Text(
              'No event chats yet',
              textAlign: TextAlign.center,
              style: TextStyle(
                color: AppColors.textPrimary,
                fontSize: 15,
                fontWeight: FontWeight.w600,
              ),
            ),
            const SizedBox(height: 6),
            const Text(
              'When a host or Eventalogy coordinator adds your business to an event group chat, the room will appear here.',
              textAlign: TextAlign.center,
              style: TextStyle(
                color: AppColors.textSecondary,
                fontSize: 13,
                height: 1.4,
              ),
            ),
          ],
        ),
      );
    }

    return RefreshIndicator(
      color: AppColors.primary,
      backgroundColor: AppColors.surface,
      onRefresh: _loadRooms,
      child: ListView.builder(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
        itemCount: _rooms.length,
        itemBuilder: (context, index) {
          final room = _rooms[index];
          return Container(
            margin: const EdgeInsets.only(bottom: 10),
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: AppColors.glassBorder),
            ),
            child: Material(
              color: Colors.transparent,
              child: InkWell(
                key: Key('chat_room_${room.eventId}'),
                borderRadius: BorderRadius.circular(14),
                onTap: () => _selectRoom(room),
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Row(
                    children: [
                      Container(
                        width: 42,
                        height: 42,
                        decoration: BoxDecoration(
                          color: AppColors.primary.withValues(alpha: 0.12),
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: const Icon(
                          Icons.forum_outlined,
                          color: AppColors.primary,
                          size: 21,
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              room.displayTitle,
                              style: const TextStyle(
                                color: AppColors.textPrimary,
                                fontSize: 14,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                            const SizedBox(height: 3),
                            Text(
                              'Event ${room.eventId} • ${room.participantCount} participants',
                              style: const TextStyle(
                                color: AppColors.textSecondary,
                                fontSize: 12,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              room.participantSummary,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                color: AppColors.textSecondary,
                                fontSize: 12,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 8),
                      const Icon(
                        Icons.chevron_right_rounded,
                        color: AppColors.textSecondary,
                      ),
                    ],
                  ),
                ),
              ),
            ),
          );
        },
      ),
    );
  }

  Widget _buildThread(GroupChatRoomModel room) {
    return Column(
      children: [
        Expanded(
          child: _loadingMessages && _messages.isEmpty
              ? const Center(
                  child: CircularProgressIndicator(color: AppColors.primary),
                )
              : _messagesError != null && _messages.isEmpty
              ? Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(
                          Icons.error_outline_rounded,
                          color: AppColors.error,
                          size: 34,
                        ),
                        const SizedBox(height: 10),
                        Text(
                          _messagesError!,
                          textAlign: TextAlign.center,
                          style: const TextStyle(
                            color: AppColors.textSecondary,
                            fontSize: 13,
                          ),
                        ),
                        const SizedBox(height: 12),
                        ElevatedButton(
                          onPressed: () => _loadMessages(room.eventId),
                          child: const Text('Try again'),
                        ),
                      ],
                    ),
                  ),
                )
              : _messages.isEmpty
              ? const Center(
                  child: Text(
                    'No messages yet. Say hello to the event team.',
                    style: TextStyle(
                      color: AppColors.textSecondary,
                      fontSize: 13,
                    ),
                  ),
                )
              : ListView.builder(
                  controller: _scrollController,
                  padding: const EdgeInsets.fromLTRB(14, 14, 14, 16),
                  itemCount: _messages.length,
                  itemBuilder: (context, index) =>
                      _buildMessageBubble(_messages[index]),
                ),
        ),
        Container(
          decoration: const BoxDecoration(
            color: AppColors.surface,
            border: Border(top: BorderSide(color: AppColors.glassBorder)),
          ),
          child: SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 8, 8, 8),
              child: Row(
                children: [
                  Expanded(
                    child: TextField(
                      key: const Key('chat_message_input'),
                      controller: _messageController,
                      minLines: 1,
                      maxLines: 4,
                      style: const TextStyle(color: AppColors.textPrimary),
                      decoration: const InputDecoration(
                        hintText: 'Message event team...',
                        hintStyle: TextStyle(color: AppColors.textSecondary),
                        border: OutlineInputBorder(),
                        isDense: true,
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  IconButton.filled(
                    key: const Key('chat_send_button'),
                    onPressed: _sending ? null : _sendMessage,
                    style: IconButton.styleFrom(
                      backgroundColor: AppColors.primary,
                      foregroundColor: Colors.black,
                    ),
                    icon: _sending
                        ? const SizedBox(
                            width: 16,
                            height: 16,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              color: Colors.black,
                            ),
                          )
                        : const Icon(Icons.send_rounded, size: 19),
                    tooltip: 'Send message',
                  ),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildMessageBubble(GroupChatMessageModel message) {
    final isVendor = message.isVendor;
    final isCoordinator = message.isCoordinator;
    final isStud = message.isStud;
    final accent = isVendor
        ? AppColors.primary
        : isCoordinator
        ? AppColors.accentBlue
        : isStud
        ? AppColors.warning
        : AppColors.textSecondary;
    final bubbleColor = isVendor
        ? AppColors.primary.withValues(alpha: 0.16)
        : AppColors.surface;

    return Align(
      alignment: isVendor ? Alignment.centerRight : Alignment.centerLeft,
      child: Container(
        margin: const EdgeInsets.only(bottom: 10),
        constraints: const BoxConstraints(maxWidth: 520),
        padding: const EdgeInsets.all(11),
        decoration: BoxDecoration(
          color: bubbleColor,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: isVendor
                ? AppColors.primary.withValues(alpha: 0.35)
                : AppColors.glassBorder,
          ),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Wrap(
              spacing: 6,
              runSpacing: 2,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Text(
                  message.senderName,
                  style: TextStyle(
                    color: accent,
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                Text(
                  message.senderRoleLabel,
                  style: const TextStyle(
                    color: AppColors.textSecondary,
                    fontSize: 11,
                  ),
                ),
                if (message.createdAt != null)
                  Text(
                    _timeFormat.format(message.createdAt!.toLocal()),
                    style: const TextStyle(
                      color: AppColors.textSecondary,
                      fontSize: 10.5,
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 5),
            Text(
              message.text,
              style: const TextStyle(
                color: AppColors.textPrimary,
                fontSize: 13.5,
                height: 1.35,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
