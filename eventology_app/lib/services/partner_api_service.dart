import 'dart:convert';
import 'dart:typed_data';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:http/http.dart' as http;

import '../core/config/api_config.dart';
import '../models/partner_inventory_model.dart';
import '../models/partner_models.dart';
import 'file_pick_service.dart';

class TemplateDownload {
  final Uint8List bytes;
  final String fileName;
  final String mimeType;

  const TemplateDownload({
    required this.bytes,
    required this.fileName,
    required this.mimeType,
  });
}

/// HTTP client for partner (vendor + venue) onboarding, verification and
/// inventory endpoints.
class PartnerApiService {
  final http.Client _client;
  final String _baseUrl;
  final String _publicBaseUrl;
  final Future<String?> Function()? tokenProvider;

  PartnerApiService({
    http.Client? client,
    String? baseUrl,
    String? publicBaseUrl,
    this.tokenProvider,
  }) : _client = client ?? http.Client(),
       _baseUrl = baseUrl ?? '${ApiConfig.baseUrl}/api/partner',
       _publicBaseUrl = publicBaseUrl ?? '${ApiConfig.baseUrl}/api/public';

  Future<String?> _getToken() async {
    if (tokenProvider != null) return tokenProvider!();
    try {
      return await FirebaseAuth.instance.currentUser?.getIdToken();
    } catch (_) {
      return null;
    }
  }

  Map<String, String> _jsonHeaders(String? token) {
    return {
      'Content-Type': 'application/json',
      if (token != null) 'Authorization': 'Bearer $token',
    };
  }

  Map<String, String> _authHeaders(String? token) {
    return {if (token != null) 'Authorization': 'Bearer $token'};
  }

  String _errorMessage(http.Response response, String fallback) {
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

  bool _isNotConfiguredStatus(int code) =>
      code == 404 || code == 501 || code == 503 || code == 412;

  Map<String, dynamic> _extractMap(dynamic body) {
    if (body is Map<String, dynamic>) return body;
    if (body is Map) return Map<String, dynamic>.from(body);
    return const {};
  }

  dynamic _decode(http.Response response) {
    if (response.body.trim().isEmpty) return const {};
    try {
      return jsonDecode(response.body);
    } catch (_) {
      return const {};
    }
  }

  // ── Application lifecycle ──────────────────────────────────────────────

  Future<PartnerProfileModel> registerPartner(PartnerProfileModel profile) async {
    final token = await _getToken();
    final response = await _client
        .post(
          Uri.parse('$_baseUrl/register'),
          headers: _jsonHeaders(token),
          body: jsonEncode(profile.toRegisterPayload()),
        )
        .timeout(const Duration(seconds: 45));
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(
        _errorMessage(response, 'Could not save partner profile'),
      );
    }
    final decoded = _decode(response);
    final body = _extractMap(decoded);
    final partnerMap = body['partner'] is Map
        ? Map<String, dynamic>.from(body['partner'] as Map)
        : body;
    final merged = <String, dynamic>{
      ...profile.toRegisterPayload(),
      ...partnerMap,
      if (!partnerMap.containsKey('partnerType'))
        'partnerType': profile.partnerType,
    };
    final parsed = PartnerProfileModel.fromMap(merged);
    return parsed;
  }

  Future<PartnerProfileModel?> fetchMyPartner() async {
    final token = await _getToken();
    final response = await _client
        .get(Uri.parse('$_baseUrl/me'), headers: _authHeaders(token))
        .timeout(const Duration(seconds: 20));
    if (response.statusCode == 404) return null;
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(_errorMessage(response, 'Could not load partner profile'));
    }
    final decoded = _decode(response);
    final body = _extractMap(decoded);
    final rawPartner = body.containsKey('partner') ? body['partner'] : body;
    if (rawPartner == null) return null;
    final partnerMap = _extractMap(rawPartner);
    if (partnerMap.isEmpty) return null;
    // Admin/debug fields may be siblings of `partner`.
    if (body['documents'] != null && partnerMap['documents'] == null) {
      partnerMap['documents'] = body['documents'];
    }
    if ((body['digiLocker'] ?? body['digilocker']) != null &&
        partnerMap['digiLocker'] == null) {
      partnerMap['digiLocker'] = body['digiLocker'] ?? body['digilocker'];
    }
    return PartnerProfileModel.fromMap(partnerMap);
  }

  Future<PartnerProfileModel> submitApplication(PartnerProfileModel profile) async {
    final token = await _getToken();
    final response = await _client
        .post(
          Uri.parse('$_baseUrl/submit'),
          headers: _jsonHeaders(token),
          body: jsonEncode(profile.toRegisterPayload()),
        )
        .timeout(const Duration(seconds: 30));
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(_errorMessage(response, 'Could not submit application'));
    }
    final decoded = _decode(response);
    final body = _extractMap(decoded);
    final partnerMap = body['partner'] is Map
        ? Map<String, dynamic>.from(body['partner'] as Map)
        : body;
    final merged = <String, dynamic>{
      ...profile.toRegisterPayload(),
      'status': 'submitted',
      ...partnerMap,
    };
    return PartnerProfileModel.fromMap(merged);
  }

  // ── Documents + DigiLocker ─────────────────────────────────────────────

  Future<PartnerDocumentModel> uploadDocument({
    required String type,
    required PickedUploadFile file,
    String? label,
    String? categoryId,
  }) async {
    final token = await _getToken();
    final request = http.MultipartRequest(
      'POST',
      Uri.parse('$_baseUrl/documents'),
    );
    request.headers.addAll(_authHeaders(token));
    request.fields['type'] = type;
    if (label != null && label.trim().isNotEmpty) {
      request.fields['label'] = label.trim();
    }
    if (categoryId != null && categoryId.trim().isNotEmpty) {
      request.fields['categoryId'] = categoryId.trim();
    }
    request.files.add(
      http.MultipartFile.fromBytes(
        'file',
        file.bytes,
        filename: file.name,
        contentType: http.MediaType.parse(file.mimeType),
      ),
    );
    final streamed = await _client
        .send(request)
        .timeout(const Duration(seconds: 60));
    final response = await http.Response.fromStream(streamed);
    if (response.statusCode < 200 || response.statusCode >= 300) {
      if (response.statusCode == 413) {
        throw Exception('File is too large for upload.');
      }
      throw Exception(_errorMessage(response, 'Could not upload document'));
    }
    final decoded = _decode(response);
    final body = _extractMap(decoded);
    final docMap = body['document'] is Map
        ? Map<String, dynamic>.from(body['document'] as Map)
        : body;
    final parsed = PartnerDocumentModel.fromMap({
      'type': type,
      'label': label ?? type,
      'fileName': file.name,
      ...docMap,
      if ((docMap['documentId'] ?? docMap['id'] ?? '').toString().isEmpty &&
          body['documentId'] != null)
        'documentId': body['documentId'],
      if ((docMap['url'] ?? '').toString().isEmpty && body['url'] != null)
        'url': body['url'],
    });
    return PartnerDocumentModel(
      documentId: parsed.documentId.isNotEmpty
          ? parsed.documentId
          : '${type}_${DateTime.now().millisecondsSinceEpoch}',
      type: parsed.type.isNotEmpty ? parsed.type : type,
      label: parsed.label.isNotEmpty ? parsed.label : (label ?? type),
      fileName: parsed.fileName.isNotEmpty ? parsed.fileName : file.name,
      url: parsed.url,
      status: parsed.status,
      uploadedAt: parsed.uploadedAt ?? DateTime.now(),
    );
  }

  Future<PartnerDigiLockerStatusModel> fetchDigiLockerStatus() async {
    final token = await _getToken();
    final response = await _client
        .get(
          Uri.parse('$_baseUrl/digilocker/status'),
          headers: _authHeaders(token),
        )
        .timeout(const Duration(seconds: 20));
    if (_isNotConfiguredStatus(response.statusCode)) {
      return PartnerDigiLockerStatusModel.notConfigured();
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(
        _errorMessage(response, 'Could not check DigiLocker status'),
      );
    }
    final decoded = _decode(response);
    final body = _extractMap(decoded);
    final raw = body['digiLocker'] is Map ? body['digiLocker'] : body;
    final map = _extractMap(raw);
    if (map['configured'] == false ||
        map['keysConfigured'] == false ||
        map['enabled'] == false) {
      return PartnerDigiLockerStatusModel.notConfigured();
    }
    return PartnerDigiLockerStatusModel.fromMap(map);
  }

  Future<PartnerDigiLockerStatusModel> startDigiLocker() async {
    final token = await _getToken();
    final response = await _client
        .get(
          Uri.parse('$_baseUrl/digilocker/start'),
          headers: _authHeaders(token),
        )
        .timeout(const Duration(seconds: 20));
    if (_isNotConfiguredStatus(response.statusCode)) {
      return PartnerDigiLockerStatusModel.notConfigured();
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(_errorMessage(response, 'Could not start DigiLocker'));
    }
    final decoded = _decode(response);
    final body = _extractMap(decoded);
    final raw = body['digiLocker'] is Map ? body['digiLocker'] : body;
    final map = _extractMap(raw);
    if (map['configured'] == false || map['keysConfigured'] == false) {
      return PartnerDigiLockerStatusModel.notConfigured();
    }
    return PartnerDigiLockerStatusModel.fromMap(map);
  }

  // ── Categories (public catalog with safe fallback) ──────────────────────

  Future<List<PartnerCategoryOption>> fetchCategories() async {
    try {
      final token = await _getToken();
      final response = await _client
          .get(
            Uri.parse('$_publicBaseUrl/categories'),
            headers: _authHeaders(token),
          )
          .timeout(const Duration(seconds: 12));
      if (response.statusCode == 200) {
        final decoded = _decode(response);
        final body = _extractMap(decoded);
        final rawList = body['categories'] ?? body['items'];
        if (rawList is List && rawList.isNotEmpty) {
          final parsed = rawList
              .whereType<Map>()
              .map((item) {
                final map = Map<String, dynamic>.from(item);
                final rawServices = map['services'];
                if (map['subCategories'] == null &&
                    rawServices is List &&
                    rawServices.isNotEmpty) {
                  map['subCategories'] = rawServices
                      .map((e) => e is Map ? (e['name'] ?? '') : e)
                      .where((e) => e.toString().trim().isNotEmpty)
                      .toList();
                }
                return PartnerCategoryOption.fromMap(map);
              })
              .where((c) => c.id.isNotEmpty && c.name.isNotEmpty)
              .toList();
          if (parsed.isNotEmpty) return parsed;
        }
      }
    } catch (_) {
      // Fall through to deterministic fallback categories.
    }
    return defaultPartnerCategories;
  }

  // ── Inventory (VL-01) ───────────────────────────────────────────────────

  Future<List<PartnerInventoryItemModel>> fetchInventory() async {
    final token = await _getToken();
    final response = await _client
        .get(Uri.parse('$_baseUrl/inventory'), headers: _authHeaders(token))
        .timeout(const Duration(seconds: 25));
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(_errorMessage(response, 'Could not load inventory'));
    }
    final decoded = _decode(response);
    final body = _extractMap(decoded);
    final raw = body['items'] ?? body['inventory'] ?? decoded;
    if (raw is List) {
      return raw
          .whereType<Map>()
          .map(
            (e) => PartnerInventoryItemModel.fromMap(
              Map<String, dynamic>.from(e),
            ),
          )
          .toList();
    }
    return [];
  }

  Future<PartnerInventoryItemModel> createInventoryItem(
    PartnerInventoryItemModel item,
  ) async {
    final token = await _getToken();
    final response = await _client
        .post(
          Uri.parse('$_baseUrl/inventory'),
          headers: _jsonHeaders(token),
          body: jsonEncode(item.toMap()),
        )
        .timeout(const Duration(seconds: 30));
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(_errorMessage(response, 'Could not save inventory item'));
    }
    final body = _extractMap(_decode(response));
    final raw = body['item'] is Map ? body['item'] : body;
    final map = _extractMap(raw);
    if (map.isEmpty) return item;
    return PartnerInventoryItemModel.fromMap({
      ...item.toMap(),
      ...map,
    });
  }

  Future<PartnerInventoryItemModel> updateInventoryItem(
    String itemId,
    PartnerInventoryItemModel item,
  ) async {
    final token = await _getToken();
    final response = await _client
        .put(
          Uri.parse('$_baseUrl/inventory/$itemId'),
          headers: _jsonHeaders(token),
          body: jsonEncode({...item.toMap(), 'itemId': itemId}),
        )
        .timeout(const Duration(seconds: 30));
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(_errorMessage(response, 'Could not update inventory item'));
    }
    final body = _extractMap(_decode(response));
    final raw = body['item'] is Map ? body['item'] : body;
    final map = _extractMap(raw);
    if (map.isEmpty) return item.copyWith(itemId: itemId);
    return PartnerInventoryItemModel.fromMap({
      ...item.toMap(),
      ...map,
      'itemId': itemId,
    });
  }

  Future<void> deleteInventoryItem(String itemId) async {
    final token = await _getToken();
    final response = await _client
        .delete(
          Uri.parse('$_baseUrl/inventory/$itemId'),
          headers: _authHeaders(token),
        )
        .timeout(const Duration(seconds: 20));
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(_errorMessage(response, 'Could not delete inventory item'));
    }
  }

  Future<TemplateDownload> downloadInventoryTemplate({
    String? categoryId,
    String format = 'csv',
  }) async {
    final token = await _getToken();
    final uri = Uri.parse('$_baseUrl/inventory/template').replace(
      queryParameters: {
        if (categoryId != null && categoryId.trim().isNotEmpty)
          'categoryId': categoryId.trim(),
        'format': format,
      },
    );
    final response = await _client
        .get(uri, headers: _authHeaders(token))
        .timeout(const Duration(seconds: 30));
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(_errorMessage(response, 'Could not download template'));
    }
    final disposition = response.headers['content-disposition'] ?? '';
    final match = RegExp(
      r'''filename="?([^";]+)"?''',
    ).firstMatch(disposition);
    final fileName =
        match?.group(1) ??
        'inventory_template_${categoryId?.isNotEmpty == true ? categoryId : 'all'}.$format';
    final mime =
        response.headers['content-type'] ??
        (format == 'xlsx'
            ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            : 'text/csv');
    return TemplateDownload(
      bytes: response.bodyBytes,
      fileName: fileName,
      mimeType: mime,
    );
  }

  Future<InventoryImportResultModel> importInventory({
    required PickedUploadFile file,
    bool commit = false,
    String? categoryId,
  }) async {
    final token = await _getToken();
    final uri = Uri.parse('$_baseUrl/inventory/import').replace(
      queryParameters: {
        if (commit) 'commit': 'true',
        if (categoryId != null && categoryId.trim().isNotEmpty)
          'categoryId': categoryId.trim(),
      },
    );
    final request = http.MultipartRequest('POST', uri);
    request.headers.addAll(_authHeaders(token));
    request.fields['commit'] = commit ? 'true' : 'false';
    if (categoryId != null && categoryId.trim().isNotEmpty) {
      request.fields['categoryId'] = categoryId.trim();
    }
    request.files.add(
      http.MultipartFile.fromBytes(
        'file',
        file.bytes,
        filename: file.name,
        contentType: http.MediaType.parse(file.mimeType),
      ),
    );
    final streamed = await _client
        .send(request)
        .timeout(const Duration(seconds: 60));
    final response = await http.Response.fromStream(streamed);
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(_errorMessage(response, 'Could not import inventory file'));
    }
    final body = _extractMap(_decode(response));
    return InventoryImportResultModel.fromMap(
      body,
      requestedCommit: commit,
    );
  }
}
