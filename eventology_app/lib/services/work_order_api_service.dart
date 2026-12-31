import 'dart:convert';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:http/http.dart' as http;

import '../core/config/api_config.dart';
import '../models/work_order_model.dart';

/// API service for partner work orders (`/api/work-orders`).
class WorkOrderApiService {
  final http.Client _client;
  final String _baseUrl;
  final Future<String?> Function()? tokenProvider;

  WorkOrderApiService({
    http.Client? client,
    String? baseUrl,
    this.tokenProvider,
  }) : _client = client ?? http.Client(),
       _baseUrl = baseUrl ?? '${ApiConfig.baseUrl}/api/work-orders';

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

  WorkOrderModel _parseWorkOrder(http.Response response) {
    final decoded = jsonDecode(response.body);
    final body = _extractMap(decoded);
    final raw = body['workOrder'] is Map
        ? body['workOrder']
        : (body['order'] is Map ? body['order'] : body);
    return WorkOrderModel.fromMap(_extractMap(raw));
  }

  Future<List<WorkOrderModel>> listWorkOrders({String? status}) async {
    final token = await _getToken();
    final uri = Uri.parse(_baseUrl).replace(
      queryParameters: {
        if (status != null && status.trim().isNotEmpty) 'status': status.trim(),
      },
    );
    final response = await _client
        .get(uri, headers: _headers(token))
        .timeout(const Duration(seconds: 25));
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(_error(response, 'Could not load work orders'));
    }
    final decoded = jsonDecode(response.body);
    final body = _extractMap(decoded);
    final rawList = body['workOrders'] ?? body['orders'] ?? body['items'] ?? decoded;
    if (rawList is List) {
      return rawList
          .whereType<Map>()
          .map((e) => WorkOrderModel.fromMap(Map<String, dynamic>.from(e)))
          .toList();
    }
    return [];
  }

  Future<WorkOrderModel> getWorkOrder(String workOrderId) async {
    final token = await _getToken();
    final response = await _client
        .get(
          Uri.parse('$_baseUrl/$workOrderId'),
          headers: _headers(token),
        )
        .timeout(const Duration(seconds: 20));
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(_error(response, 'Could not load work order'));
    }
    return _parseWorkOrder(response);
  }

  Future<WorkOrderModel> acceptWorkOrder(String workOrderId) async {
    final token = await _getToken();
    final response = await _client
        .post(
          Uri.parse('$_baseUrl/$workOrderId/accept'),
          headers: _headers(token),
        )
        .timeout(const Duration(seconds: 25));
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(_error(response, 'Could not accept work order'));
    }
    if (response.body.trim().isEmpty) {
      return WorkOrderModel(workOrderId: workOrderId, status: 'accepted', accepted: true);
    }
    return _parseWorkOrder(response);
  }

  Future<WorkOrderModel> submitQuote(
    String workOrderId, {
    required List<WorkOrderQuoteItemModel> items,
    double? total,
    String? notes,
  }) async {
    if (items.isEmpty) {
      throw ArgumentError('Add at least one itemised quotation line.');
    }
    final computedTotal =
        total ?? items.fold<double>(0, (sum, item) => sum + item.amount);
    final token = await _getToken();
    final response = await _client
        .post(
          Uri.parse('$_baseUrl/$workOrderId/quote'),
          headers: _headers(token),
          body: jsonEncode({
            'items': items.map((e) => e.toMap()).toList(),
            'total': computedTotal,
            if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
          }),
        )
        .timeout(const Duration(seconds: 25));
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(_error(response, 'Could not submit quotation'));
    }
    if (response.body.trim().isEmpty) {
      return WorkOrderModel(
        workOrderId: workOrderId,
        status: 'quoted',
        quoteItems: items,
        quoteTotal: computedTotal,
        quoteNotes: notes,
      );
    }
    return _parseWorkOrder(response);
  }

  Future<WorkOrderModel> declineWorkOrder(
    String workOrderId, {
    required String reason,
  }) async {
    if (reason.trim().isEmpty) {
      throw ArgumentError('Decline reason is required.');
    }
    final token = await _getToken();
    final response = await _client
        .post(
          Uri.parse('$_baseUrl/$workOrderId/decline'),
          headers: _headers(token),
          body: jsonEncode({'reason': reason.trim()}),
        )
        .timeout(const Duration(seconds: 25));
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(_error(response, 'Could not decline work order'));
    }
    if (response.body.trim().isEmpty) {
      return WorkOrderModel(
        workOrderId: workOrderId,
        status: 'declined',
        declined: true,
        declineReason: reason.trim(),
      );
    }
    return _parseWorkOrder(response);
  }

  /// Submits a revised quotation for a change request (or accepts a revised
  /// quotation proposed by the owner/admin when [accept] is true).
  Future<WorkOrderModel> reviseChangeRequest(
    String workOrderId,
    String changeId, {
    List<WorkOrderQuoteItemModel> items = const [],
    double? total,
    String? notes,
    bool accept = false,
  }) async {
    if (!accept && items.isEmpty) {
      throw ArgumentError('Add revised quotation items.');
    }
    final computedTotal = total ?? items.fold<double>(0, (sum, i) => sum + i.amount);
    final token = await _getToken();
    final response = await _client
        .post(
          Uri.parse('$_baseUrl/$workOrderId/changes/$changeId/revise'),
          headers: _headers(token),
          body: jsonEncode({
            if (accept) 'accept': true,
            if (items.isNotEmpty)
              'items': items.map((e) => e.toMap()).toList(),
            if (!accept || total != null) 'total': computedTotal,
            if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
          }),
        )
        .timeout(const Duration(seconds: 25));
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(_error(response, 'Could not submit revised quotation'));
    }
    if (response.body.trim().isEmpty) {
      return WorkOrderModel(
        workOrderId: workOrderId,
        status: accept ? 'accepted' : 'revised',
      );
    }
    return _parseWorkOrder(response);
  }

  Future<WorkOrderModel> acceptRevisedChange(
    String workOrderId,
    String changeId, {
    String? notes,
  }) {
    return reviseChangeRequest(
      workOrderId,
      changeId,
      accept: true,
      notes: notes,
    );
  }
}
