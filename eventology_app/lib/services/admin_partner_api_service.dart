import 'dart:convert';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:http/http.dart' as http;

import '../core/config/api_config.dart';
import '../models/partner_admin_models.dart';

/// Admin API service for partner approvals and partner leads.
class AdminPartnerApiService {
  final http.Client _client;
  final String _baseUrl;
  final Future<String?> Function()? tokenProvider;

  AdminPartnerApiService({
    http.Client? client,
    String? baseUrl,
    this.tokenProvider,
  }) : _client = client ?? http.Client(),
       _baseUrl = baseUrl ?? '${ApiConfig.baseUrl}/api/admin';

  Future<String?> _getToken() async {
    if (tokenProvider != null) return tokenProvider!();
    try {
      return await FirebaseAuth.instance.currentUser?.getIdToken();
    } catch (_) {
      return null;
    }
  }

  Map<String, String> _headers(String? token) {
    return {
      'Content-Type': 'application/json',
      if (token != null) 'Authorization': 'Bearer $token',
    };
  }

  Map<String, dynamic> _extractMap(dynamic body) {
    if (body is Map<String, dynamic>) return body;
    if (body is Map) return Map<String, dynamic>.from(body);
    return const {};
  }

  String _error(http.Response response, String fallback) {
    try {
      final decoded = jsonDecode(response.body);
      if (decoded is Map) {
        final msg = decoded['error'] ?? decoded['message'];
        if (msg != null && msg.toString().trim().isNotEmpty) {
          return msg.toString();
        }
      }
    } catch (_) {}
    return '$fallback (HTTP ${response.statusCode})';
  }

  Future<List<PartnerApplicationAdminModel>> listPartners({
    String? status,
  }) async {
    final token = await _getToken();
    final uri = Uri.parse('$_baseUrl/partners').replace(
      queryParameters: {
        if (status != null && status.trim().isNotEmpty) 'status': status.trim(),
      },
    );
    final response = await _client
        .get(uri, headers: _headers(token))
        .timeout(const Duration(seconds: 25));
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(_error(response, 'Could not load partner applications'));
    }
    final decoded = jsonDecode(response.body);
    final body = _extractMap(decoded);
    final rawList = body['partners'] ?? body['applications'] ?? body['items'] ?? decoded;
    if (rawList is List) {
      return rawList
          .whereType<Map>()
          .map(
            (e) => PartnerApplicationAdminModel.fromMap(
              Map<String, dynamic>.from(e),
            ),
          )
          .toList();
    }
    return [];
  }

  Future<PartnerApplicationAdminModel> getPartner(String partnerId) async {
    final token = await _getToken();
    final response = await _client
        .get(
          Uri.parse('$_baseUrl/partners/$partnerId'),
          headers: _headers(token),
        )
        .timeout(const Duration(seconds: 25));
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(_error(response, 'Could not load partner application'));
    }
    final decoded = jsonDecode(response.body);
    final body = _extractMap(decoded);
    final raw = body['partner'] is Map || body['application'] is Map
        ? {
            ...body,
            if (body['partner'] is Map) ...Map<String, dynamic>.from(body['partner'] as Map),
          }
        : body;
    return PartnerApplicationAdminModel.fromMap(raw);
  }

  Future<void> approvePartner(String partnerId, {String? note}) async {
    final token = await _getToken();
    final response = await _client
        .post(
          Uri.parse('$_baseUrl/partners/$partnerId/approve'),
          headers: _headers(token),
          body: jsonEncode({
            if (note != null && note.trim().isNotEmpty) 'note': note.trim(),
          }),
        )
        .timeout(const Duration(seconds: 25));
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(_error(response, 'Could not approve partner'));
    }
  }

  Future<void> rejectPartner(String partnerId, {required String reason}) async {
    if (reason.trim().isEmpty) {
      throw ArgumentError('Rejection reason is required.');
    }
    final token = await _getToken();
    final response = await _client
        .post(
          Uri.parse('$_baseUrl/partners/$partnerId/reject'),
          headers: _headers(token),
          body: jsonEncode({'reason': reason.trim()}),
        )
        .timeout(const Duration(seconds: 25));
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(_error(response, 'Could not reject partner'));
    }
  }

  Future<List<PartnerLeadModel>> listLeads({String? status}) async {
    final token = await _getToken();
    final uri = Uri.parse('$_baseUrl/partner-leads').replace(
      queryParameters: {
        if (status != null &&
            status.trim().isNotEmpty &&
            status != 'all')
          'status': status.trim(),
      },
    );
    final response = await _client
        .get(uri, headers: _headers(token))
        .timeout(const Duration(seconds: 25));
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(_error(response, 'Could not load partner leads'));
    }
    final decoded = jsonDecode(response.body);
    final body = _extractMap(decoded);
    final rawList = body['leads'] ?? body['partnerLeads'] ?? body['items'] ?? decoded;
    if (rawList is List) {
      return rawList
          .whereType<Map>()
          .map((e) => PartnerLeadModel.fromMap(Map<String, dynamic>.from(e)))
          .toList();
    }
    return [];
  }

  Future<PartnerLeadModel?> updateLead(
    String leadId, {
    required String status,
    String? note,
  }) async {
    if (!partnerLeadStatuses.contains(status)) {
      throw ArgumentError('Unsupported partner lead status: $status');
    }
    final token = await _getToken();
    final response = await _client
        .patch(
          Uri.parse('$_baseUrl/partner-leads/$leadId'),
          headers: _headers(token),
          body: jsonEncode({
            'status': status,
            if (note != null) 'note': note.trim(),
          }),
        )
        .timeout(const Duration(seconds: 25));
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(_error(response, 'Could not update partner lead'));
    }
    if (response.body.trim().isEmpty) return null;
    try {
      final decoded = jsonDecode(response.body);
      final body = _extractMap(decoded);
      final raw = body['lead'] is Map ? body['lead'] : body;
      final map = _extractMap(raw);
      if (map.containsKey('leadId') || map.containsKey('id')) {
        return PartnerLeadModel.fromMap(map);
      }
    } catch (_) {}
    return null;
  }
}
