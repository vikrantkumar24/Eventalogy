import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:firebase_auth/firebase_auth.dart';
import '../core/config/api_config.dart';
import '../models/group_chat_model.dart';

class GroupChatApiService {
  final http.Client _client;
  final String _baseUrl;
  final Future<String?> Function()? tokenProvider;

  GroupChatApiService({
    http.Client? client,
    String? baseUrl,
    this.tokenProvider,
  })  : _client = client ?? http.Client(),
        _baseUrl = baseUrl ?? '${ApiConfig.baseUrl}/api/group-chat';

  Future<String?> _getToken() async {
    final provider = tokenProvider;
    if (provider != null) return provider();
    try {
      return await FirebaseAuth.instance.currentUser?.getIdToken();
    } catch (_) {
      return null;
    }
  }

  Map<String, String> _buildHeaders(String? token) {
    return {
      'Content-Type': 'application/json',
      if (token != null) 'Authorization': 'Bearer $token',
    };
  }

  String _parseErrorMessage(http.Response response, String fallback) {
    try {
      final body = jsonDecode(response.body);
      if (body is Map && body.containsKey('error')) {
        return body['error'].toString();
      }
    } catch (_) {}
    return '$fallback (HTTP ${response.statusCode})';
  }

  /// Lists event group chat rooms the authenticated user/vendor belongs to.
  Future<List<GroupChatRoomModel>> fetchRooms() async {
    final token = await _getToken();
    final response = await _client.get(
      Uri.parse(_baseUrl),
      headers: _buildHeaders(token),
    );
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(_parseErrorMessage(response, 'Failed to load event chats'));
    }
    final body = jsonDecode(response.body);
    if (body is Map && body['rooms'] is List) {
      return (body['rooms'] as List)
          .whereType<Map>()
          .map(
            (item) => GroupChatRoomModel.fromMap(
              Map<String, dynamic>.from(item),
            ),
          )
          .toList();
    }
    return [];
  }

  /// Opens an event chat room.
  Future<GroupChatRoomModel> fetchRoom(String eventId) async {
    final token = await _getToken();
    final response = await _client.get(
      Uri.parse('$_baseUrl/${Uri.encodeComponent(eventId)}'),
      headers: _buildHeaders(token),
    );
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(_parseErrorMessage(response, 'Failed to open event chat'));
    }
    final body = jsonDecode(response.body);
    if (body is Map && body['room'] is Map) {
      return GroupChatRoomModel.fromMap(
        Map<String, dynamic>.from(body['room'] as Map),
      );
    }
    throw Exception('Malformed response from server');
  }

  /// Lists chronological messages for an event chat room.
  Future<List<GroupChatMessageModel>> fetchMessages(
    String eventId, {
    int? limit,
  }) async {
    final token = await _getToken();
    final uri = Uri.parse(
      '$_baseUrl/${Uri.encodeComponent(eventId)}/messages',
    ).replace(
      queryParameters: limit != null ? {'limit': limit.toString()} : null,
    );
    final response = await _client.get(uri, headers: _buildHeaders(token));
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(
        _parseErrorMessage(response, 'Failed to load event chat messages'),
      );
    }
    final body = jsonDecode(response.body);
    if (body is Map && body['messages'] is List) {
      return (body['messages'] as List)
          .whereType<Map>()
          .map(
            (item) => GroupChatMessageModel.fromMap(
              Map<String, dynamic>.from(item),
            ),
          )
          .toList();
    }
    return [];
  }

  /// Sends a message as the authenticated vendor/host/coordinator participant.
  Future<GroupChatMessageModel> sendMessage(
    String eventId,
    String text,
  ) async {
    final token = await _getToken();
    final response = await _client.post(
      Uri.parse('$_baseUrl/${Uri.encodeComponent(eventId)}/messages'),
      headers: _buildHeaders(token),
      body: jsonEncode({'text': text.trim()}),
    );
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(
        _parseErrorMessage(response, 'Failed to send event chat message'),
      );
    }
    final body = jsonDecode(response.body);
    if (body is Map && body['message'] is Map) {
      return GroupChatMessageModel.fromMap(
        Map<String, dynamic>.from(body['message'] as Map),
      );
    }
    throw Exception('Malformed response from server');
  }
}
