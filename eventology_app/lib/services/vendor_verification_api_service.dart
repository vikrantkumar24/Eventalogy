import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:firebase_auth/firebase_auth.dart';
import '../core/config/api_config.dart';
import '../models/vendor_verification_model.dart';

class VendorVerificationApiService {
  final http.Client _client;
  final String _baseUrl;
  final Future<String?> Function()? tokenProvider;

  VendorVerificationApiService({
    http.Client? client,
    String? baseUrl,
    this.tokenProvider,
  })  : _client = client ?? http.Client(),
        _baseUrl = baseUrl ?? '${ApiConfig.baseUrl}/api/rfq';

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

  /// Lists all verification/work-order requests addressed to this vendor.
  Future<List<VendorVerificationRequestModel>> fetchVendorVerifications(
    String vendorId,
  ) async {
    final token = await _getToken();
    final uri = Uri.parse('$_baseUrl/vendor/$vendorId/verifications');
    final response = await _client.get(uri, headers: _buildHeaders(token));
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(
        _parseErrorMessage(
          response,
          'Failed to load verification requests for vendor $vendorId',
        ),
      );
    }
    final body = jsonDecode(response.body);
    if (body is Map && body['requests'] is List) {
      return (body['requests'] as List)
          .whereType<Map>()
          .map(
            (item) => VendorVerificationRequestModel.fromMap(
              Map<String, dynamic>.from(item),
            ),
          )
          .toList();
    }
    return [];
  }

  /// Vendor verifies (accepts) a pending verification request with optional note.
  Future<VendorVerificationRequestModel> verifyRequest(
    String requestId, {
    String? note,
  }) async {
    final token = await _getToken();
    final uri = Uri.parse('$_baseUrl/verifications/$requestId/verify');
    final response = await _client.post(
      uri,
      headers: _buildHeaders(token),
      body: jsonEncode({
        if (note != null && note.trim().isNotEmpty) 'note': note.trim(),
      }),
    );
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(
        _parseErrorMessage(response, 'Failed to verify request $requestId'),
      );
    }
    final body = jsonDecode(response.body);
    if (body is Map && body['request'] is Map) {
      return VendorVerificationRequestModel.fromMap(
        Map<String, dynamic>.from(body['request'] as Map),
      );
    }
    throw Exception('Malformed response from server');
  }

  /// Vendor denies a pending verification request with reason. The server
  /// computes backup vendor recommendations for the organizer.
  Future<VendorVerificationRequestModel> denyRequest(
    String requestId, {
    String? reason,
  }) async {
    final token = await _getToken();
    final uri = Uri.parse('$_baseUrl/verifications/$requestId/deny');
    final response = await _client.post(
      uri,
      headers: _buildHeaders(token),
      body: jsonEncode({
        if (reason != null && reason.trim().isNotEmpty) 'reason': reason.trim(),
      }),
    );
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(
        _parseErrorMessage(response, 'Failed to deny request $requestId'),
      );
    }
    final body = jsonDecode(response.body);
    if (body is Map && body['request'] is Map) {
      final map = Map<String, dynamic>.from(body['request'] as Map);
      final requestBackups = map['backupRecommendations'];
      final topLevelBackups = body['backupRecommendations'];
      if (topLevelBackups is List &&
          topLevelBackups.isNotEmpty &&
          (requestBackups is! List || requestBackups.isEmpty)) {
        map['backupRecommendations'] = topLevelBackups;
      }
      if (map['swapTriggered'] == null && body['swapTriggered'] != null) {
        map['swapTriggered'] = body['swapTriggered'];
      }
      return VendorVerificationRequestModel.fromMap(map);
    }
    throw Exception('Malformed response from server');
  }
}
