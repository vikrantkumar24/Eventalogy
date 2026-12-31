import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'package:eventology_app/features/vendor/chat/vendor_event_chat_view.dart';
import 'package:eventology_app/models/group_chat_model.dart';
import 'package:eventology_app/services/group_chat_api_service.dart';

class FakeGroupChatApiService extends GroupChatApiService {
  List<GroupChatRoomModel> rooms;
  final Map<String, List<GroupChatMessageModel>> messagesByEvent;
  final List<Map<String, dynamic>> calls = [];

  FakeGroupChatApiService({
    required this.rooms,
    required this.messagesByEvent,
  });

  @override
  Future<List<GroupChatRoomModel>> fetchRooms() async {
    calls.add({'action': 'fetchRooms'});
    return List.of(rooms);
  }

  @override
  Future<List<GroupChatMessageModel>> fetchMessages(
    String eventId, {
    int? limit,
  }) async {
    calls.add({'action': 'fetchMessages', 'eventId': eventId});
    return List.of(messagesByEvent[eventId] ?? const []);
  }

  @override
  Future<GroupChatMessageModel> sendMessage(
    String eventId,
    String text,
  ) async {
    calls.add({'action': 'sendMessage', 'eventId': eventId, 'text': text});
    final message = GroupChatMessageModel(
      messageId: 'msg_sent_${calls.length}',
      eventId: eventId,
      senderRole: 'vendor',
      senderId: 'vnd_1',
      senderName: 'Royal Catering',
      text: text,
      createdAt: DateTime.utc(2026, 12, 31, 12),
    );
    messagesByEvent.putIfAbsent(eventId, () => []).add(message);
    return message;
  }
}

GroupChatRoomModel _sampleRoom({
  String eventId = 'evt_1',
  String eventTitle = 'Grand Gala',
}) {
  return GroupChatRoomModel(
    eventId: eventId,
    eventTitle: eventTitle,
    createdBy: 'host_1',
    createdAt: DateTime.utc(2026, 12, 31, 9),
    updatedAt: DateTime.utc(2026, 12, 31, 11),
    participants: const [
      GroupChatParticipantModel(
        participantId: 'host_host_1',
        role: 'host',
        displayName: 'Aarav Host',
        userId: 'host_1',
      ),
      GroupChatParticipantModel(
        participantId: 'vendor_vnd_1',
        role: 'vendor',
        displayName: 'Royal Catering',
        vendorId: 'vnd_1',
      ),
      GroupChatParticipantModel(
        participantId: 'coordinator',
        role: 'coordinator',
        displayName: 'Eventalogy Coordinator',
      ),
    ],
  );
}

void main() {
  group('Event group chat models', () {
    test('parses room with event title and participants', () {
      final room = GroupChatRoomModel.fromMap({
        'eventId': 'evt_1',
        'eventTitle': 'Grand Gala',
        'createdBy': 'host_1',
        'createdAt': '2026-12-31T09:00:00.000Z',
        'updatedAt': '2026-12-31T11:00:00.000Z',
        'participants': [
          {
            'participantId': 'host_host_1',
            'role': 'host',
            'displayName': 'Aarav Host',
            'userId': 'host_1',
          },
          {
            'participantId': 'vendor_vnd_1',
            'role': 'vendor',
            'displayName': 'Royal Catering',
            'vendorId': 'vnd_1',
          },
        ],
      });
      expect(room.eventId, 'evt_1');
      expect(room.displayTitle, 'Grand Gala');
      expect(room.participantCount, 2);
      expect(room.participants[1].roleLabel, 'Vendor');
      expect(room.createdAt, DateTime.utc(2026, 12, 31, 9));
    });

    test('parses messages with sender roles', () {
      final message = GroupChatMessageModel.fromMap({
        'messageId': 'msg_1',
        'eventId': 'evt_1',
        'senderRole': 'vendor',
        'senderId': 'vnd_1',
        'senderName': 'Royal Catering',
        'text': 'Load-in at 6 AM',
        'createdAt': '2026-12-31T10:00:00.000Z',
        'metadata': {'loadIn': '06:00'},
      });
      expect(message.messageId, 'msg_1');
      expect(message.isVendor, isTrue);
      expect(message.senderRoleLabel, 'Vendor');
      expect(message.text, 'Load-in at 6 AM');
      expect(message.metadata?['loadIn'], '06:00');
    });
  });

  group('GroupChatApiService', () {
    test('fetchRooms lists rooms for current user/vendor', () async {
      final mockClient = MockClient((request) async {
        expect(request.method, 'GET');
        expect(request.url.path, '/api/group-chat');
        expect(request.headers['Authorization'], 'Bearer test-token');
        return http.Response(
          jsonEncode({
            'success': true,
            'rooms': [
              {
                'eventId': 'evt_1',
                'eventTitle': 'Grand Gala',
                'createdBy': 'host_1',
                'participants': [
                  {
                    'participantId': 'vendor_vnd_1',
                    'role': 'vendor',
                    'displayName': 'Royal Catering',
                    'vendorId': 'vnd_1',
                  },
                ],
              },
            ],
          }),
          200,
        );
      });
      final service = GroupChatApiService(
        client: mockClient,
        baseUrl: 'http://localhost:3000/api/group-chat',
        tokenProvider: () async => 'test-token',
      );
      final rooms = await service.fetchRooms();
      expect(rooms, hasLength(1));
      expect(rooms.first.eventId, 'evt_1');
      expect(rooms.first.eventTitle, 'Grand Gala');
    });

    test('fetchMessages and sendMessage call the right routes', () async {
      final mockClient = MockClient((request) async {
        if (request.method == 'GET') {
          expect(
            request.url.toString(),
            contains('/api/group-chat/evt_1/messages?limit=50'),
          );
          return http.Response(
            jsonEncode({
              'success': true,
              'messages': [
                {
                  'messageId': 'msg_1',
                  'eventId': 'evt_1',
                  'senderRole': 'host',
                  'senderId': 'host_1',
                  'senderName': 'Aarav Host',
                  'text': 'Welcome everyone',
                  'createdAt': '2026-12-31T10:00:00.000Z',
                },
              ],
            }),
            200,
          );
        }
        expect(request.method, 'POST');
        expect(request.url.path, '/api/group-chat/evt_1/messages');
        final payload = jsonDecode(request.body) as Map<String, dynamic>;
        expect(payload['text'], 'Load-in at 6 AM');
        return http.Response(
          jsonEncode({
            'success': true,
            'message': {
              'messageId': 'msg_2',
              'eventId': 'evt_1',
              'senderRole': 'vendor',
              'senderId': 'vnd_1',
              'senderName': 'Royal Catering',
              'text': 'Load-in at 6 AM',
              'createdAt': '2026-12-31T10:05:00.000Z',
            },
          }),
          201,
        );
      });
      final service = GroupChatApiService(
        client: mockClient,
        baseUrl: 'http://localhost:3000/api/group-chat',
        tokenProvider: () async => 'test-token',
      );
      final messages = await service.fetchMessages('evt_1', limit: 50);
      expect(messages, hasLength(1));
      expect(messages.first.text, 'Welcome everyone');
      expect(messages.first.isHost, isTrue);

      final sent = await service.sendMessage('evt_1', 'Load-in at 6 AM');
      expect(sent.isVendor, isTrue);
      expect(sent.text, 'Load-in at 6 AM');
    });
  });

  group('VendorEventChatView widgets', () {
    void configureViewport(WidgetTester tester) {
      tester.view.physicalSize = const Size(900, 1800);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(() {
        tester.view.resetPhysicalSize();
        tester.view.resetDevicePixelRatio();
      });
    }

    testWidgets('lists rooms, opens thread, shows messages and sends a message', (
      tester,
    ) async {
      configureViewport(tester);
      final fakeApi = FakeGroupChatApiService(
        rooms: [_sampleRoom()],
        messagesByEvent: {
          'evt_1': [
            GroupChatMessageModel(
              messageId: 'msg_1',
              eventId: 'evt_1',
              senderRole: 'host',
              senderId: 'host_1',
              senderName: 'Aarav Host',
              text: 'Welcome everyone!',
              createdAt: DateTime.utc(2026, 12, 31, 10),
            ),
            GroupChatMessageModel(
              messageId: 'msg_2',
              eventId: 'evt_1',
              senderRole: 'coordinator',
              senderId: 'eventalogy_coordinator',
              senderName: 'Eventalogy Coordinator',
              text: 'Vendor confirmed for load-in.',
              createdAt: DateTime.utc(2026, 12, 31, 10, 5),
            ),
          ],
        },
      );

      await tester.pumpWidget(
        MaterialApp(
          theme: ThemeData.dark(),
          home: VendorEventChatView(
            apiService: fakeApi,
            pollInterval: Duration.zero,
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Event chat'), findsOneWidget);
      expect(find.text('Grand Gala'), findsOneWidget);
      expect(find.text('Event evt_1 • 3 participants'), findsOneWidget);

      await tester.tap(find.byKey(const Key('chat_room_evt_1')));
      await tester.pumpAndSettle();

      expect(find.text('Welcome everyone!'), findsOneWidget);
      expect(find.text('Vendor confirmed for load-in.'), findsOneWidget);
      expect(find.text('Eventalogy Coordinator'), findsWidgets);

      await tester.enterText(
        find.byKey(const Key('chat_message_input')),
        'Confirming 6 AM load-in slot',
      );
      await tester.tap(find.byKey(const Key('chat_send_button')));
      await tester.pumpAndSettle();

      final sendCall = fakeApi.calls.firstWhere((c) => c['action'] == 'sendMessage');
      expect(sendCall['eventId'], 'evt_1');
      expect(sendCall['text'], 'Confirming 6 AM load-in slot');
      expect(find.text('Confirming 6 AM load-in slot'), findsOneWidget);

      // Back to room list
      await tester.tap(find.byKey(const Key('chat_back_button')));
      await tester.pumpAndSettle();
      expect(find.text('Grand Gala'), findsOneWidget);
      expect(find.byKey(const Key('chat_room_evt_1')), findsOneWidget);
    });

    testWidgets('shows empty state when vendor has no event chats', (
      tester,
    ) async {
      configureViewport(tester);
      final fakeApi = FakeGroupChatApiService(
        rooms: [],
        messagesByEvent: {},
      );

      await tester.pumpWidget(
        MaterialApp(
          theme: ThemeData.dark(),
          home: VendorEventChatView(
            apiService: fakeApi,
            pollInterval: Duration.zero,
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('No event chats yet'), findsOneWidget);
    });
  });
}
