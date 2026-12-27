import 'dart:convert';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;

import '../../../core/config/api_config.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/widgets/responsive_web_container.dart';
import '../../../core/widgets/web_nav_bar.dart';

class ConnectorsScreen extends StatefulWidget {
  final http.Client? httpClient;
  final Future<String?> Function()? tokenProvider;

  const ConnectorsScreen({super.key, this.httpClient, this.tokenProvider});

  @override
  State<ConnectorsScreen> createState() => _ConnectorsScreenState();
}

class _ConnectorsScreenState extends State<ConnectorsScreen> {
  late final http.Client _client;
  final TextEditingController _nameCtrl = TextEditingController();
  List<Map<String, dynamic>> _keys = const [];
  bool _loading = true;
  bool _creating = false;
  String? _error;
  String? _newRawKey;
  String? _revokingId;

  @override
  void initState() {
    super.initState();
    _client = widget.httpClient ?? http.Client();
    _loadKeys();
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    if (widget.httpClient == null) _client.close();
    super.dispose();
  }

  Future<String?> _getToken() async {
    if (widget.tokenProvider != null) {
      return widget.tokenProvider!();
    }
    try {
      return await FirebaseAuth.instance.currentUser?.getIdToken();
    } catch (_) {
      return null;
    }
  }

  Map<String, dynamic>? _decode(String body) {
    try {
      final decoded = jsonDecode(body);
      if (decoded is Map) return Map<String, dynamic>.from(decoded);
    } catch (_) {}
    return null;
  }

  String _serverError(Map<String, dynamic>? data, String fallback) {
    final raw = data?['error']?.toString().trim() ?? '';
    return raw.isEmpty ? fallback : raw;
  }

  Future<void> _loadKeys() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final token = await _getToken();
      if (token == null || token.isEmpty) {
        if (mounted) {
          setState(() {
            _loading = false;
            _error = 'Sign in again to manage connector keys.';
          });
        }
        return;
      }
      final res = await _client.get(
        Uri.parse('${ApiConfig.baseUrl}/api/connectors/keys'),
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer $token',
        },
      );
      final data = _decode(res.body);
      if (!mounted) return;
      if (res.statusCode == 200 && data?['keys'] is List) {
        final items = (data!['keys'] as List)
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
        setState(() {
          _keys = items;
          _loading = false;
        });
      } else {
        setState(() {
          _loading = false;
          _error = _serverError(
            data,
            "Couldn't load connector keys. Try again in a moment.",
          );
        });
      }
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error =
            "Couldn't reach the server. Check your connection and try again.";
      });
    }
  }

  Future<void> _createKey() async {
    if (_creating) return;
    setState(() {
      _creating = true;
      _error = null;
      _newRawKey = null;
    });
    try {
      final token = await _getToken();
      if (token == null || token.isEmpty) {
        if (mounted) {
          setState(() {
            _creating = false;
            _error = 'Sign in again to create a connector key.';
          });
        }
        return;
      }
      final name = _nameCtrl.text.trim();
      final res = await _client.post(
        Uri.parse('${ApiConfig.baseUrl}/api/connectors/keys'),
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer $token',
        },
        body: jsonEncode({
          'name': name.isEmpty ? 'Studio Connector' : name,
          'scopes': ['mcp:read', 'mcp:plan', 'mcp:write'],
        }),
      );
      final data = _decode(res.body);
      if (!mounted) return;
      if (res.statusCode == 200 || res.statusCode == 201) {
        final raw = data?['apiKey']?.toString() ?? data?['token']?.toString();
        _nameCtrl.clear();
        setState(() {
          _creating = false;
          _newRawKey = raw;
        });
        await _loadKeys();
      } else {
        setState(() {
          _creating = false;
          _error = _serverError(data, "Couldn't create a connector key.");
        });
      }
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _creating = false;
        _error =
            "Couldn't reach the server. Check your connection and try again.";
      });
    }
  }

  Future<void> _revokeKey(String keyId) async {
    if (_revokingId != null) return;
    setState(() {
      _revokingId = keyId;
      _error = null;
    });
    try {
      final token = await _getToken();
      if (token == null || token.isEmpty) {
        if (mounted) {
          setState(() {
            _revokingId = null;
            _error = 'Sign in again to revoke a connector key.';
          });
        }
        return;
      }
      final res = await _client.delete(
        Uri.parse(
          '${ApiConfig.baseUrl}/api/connectors/keys/${Uri.encodeComponent(keyId)}',
        ),
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer $token',
        },
      );
      final data = _decode(res.body);
      if (!mounted) return;
      if (res.statusCode == 200) {
        setState(() => _revokingId = null);
        await _loadKeys();
      } else {
        setState(() {
          _revokingId = null;
          _error = _serverError(data, "Couldn't revoke that connector key.");
        });
      }
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _revokingId = null;
        _error =
            "Couldn't reach the server. Check your connection and try again.";
      });
    }
  }

  void _copy(String text, String message) {
    Clipboard.setData(ClipboardData(text: text));
    if (!mounted) return;
    ScaffoldMessenger.of(context)
        .showSnackBar(SnackBar(content: Text(message)));
  }

  String _formatDate(String? raw) {
    if (raw == null || raw.isEmpty) return '';
    final parsed = DateTime.tryParse(raw);
    if (parsed == null) return raw;
    final local = parsed.toLocal();
    String two(int n) => n.toString().padLeft(2, '0');
    return '${local.year}-${two(local.month)}-${two(local.day)}';
  }

  @override
  Widget build(BuildContext context) {
    final isDesktop = MediaQuery.of(context).size.width >= 960;
    final serverUrl = '${ApiConfig.baseUrl}/mcp';
    final keyApiUrl = '${ApiConfig.baseUrl}/api/connectors/keys';

    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: isDesktop
          ? const WebNavBar(currentIndex: -1)
          : AppBar(
              backgroundColor: AppColors.background,
              elevation: 0,
              scrolledUnderElevation: 0,
              title: const Text(
                'Connectors',
                style: TextStyle(
                  color: AppColors.textPrimary,
                  fontSize: 16,
                  fontWeight: FontWeight.w600,
                ),
              ),
              iconTheme: const IconThemeData(color: AppColors.textPrimary),
              bottom: const PreferredSize(
                preferredSize: Size.fromHeight(1),
                child: Divider(height: 1, color: AppColors.glassBorder),
              ),
            ),
      body: SingleChildScrollView(
        padding: EdgeInsets.symmetric(vertical: isDesktop ? 36 : 22),
        child: ResponsiveWebContainer(
          maxWidth: 900,
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Connectors',
                style: TextStyle(
                  color: AppColors.textPrimary,
                  fontSize: 22,
                  fontWeight: FontWeight.w700,
                  letterSpacing: -0.4,
                ),
              ),
              const SizedBox(height: 6),
              const Text(
                'Connect supported MCP tools to Eventalogy with a scoped connector key, or link your messaging channels.',
                style: TextStyle(
                  color: AppColors.textSecondary,
                  fontSize: 14,
                  height: 1.5,
                ),
              ),
              const SizedBox(height: 22),
              _sectionCard(
                title: 'MCP server',
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _infoRow(
                      label: 'MCP endpoint',
                      value: serverUrl,
                      onCopy: () => _copy(serverUrl, 'MCP endpoint copied.'),
                    ),
                    const SizedBox(height: 10),
                    _infoRow(
                      label: 'Connector keys API',
                      value: keyApiUrl,
                      onCopy: () =>
                          _copy(keyApiUrl, 'Connector API URL copied.'),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              _sectionCard(
                title: 'Messaging channels',
                child: Row(
                  children: [
                    const Expanded(
                      child: Text(
                        'Link WhatsApp or Instagram to share updates and approve quotes from chat.',
                        style: TextStyle(
                          color: AppColors.textSecondary,
                          fontSize: 13,
                          height: 1.45,
                        ),
                      ),
                    ),
                    const SizedBox(width: 12),
                    OutlinedButton(
                      onPressed: () => context.push('/link-whatsapp'),
                      style: OutlinedButton.styleFrom(
                        foregroundColor: AppColors.textPrimary,
                        side: const BorderSide(color: AppColors.glassBorder),
                        minimumSize: const Size(0, 42),
                      ),
                      child: const Text('Open channels'),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              _sectionCard(
                title: 'Create a connector key',
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (_newRawKey != null) ...[
                      Container(
                        width: double.infinity,
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: AppColors.success.withValues(alpha: 0.1),
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(
                            color: AppColors.success.withValues(alpha: 0.4),
                          ),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text(
                              'Copy this key now. It will not be shown again.',
                              style: TextStyle(
                                color: AppColors.success,
                                fontSize: 12.5,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                            const SizedBox(height: 8),
                            Row(
                              children: [
                                Expanded(
                                  child: SelectableText(
                                    _newRawKey!,
                                    style: const TextStyle(
                                      color: AppColors.textPrimary,
                                      fontFamily: 'monospace',
                                      fontSize: 12.5,
                                    ),
                                  ),
                                ),
                                IconButton(
                                  tooltip: 'Copy key',
                                  onPressed: () => _copy(
                                    _newRawKey!,
                                    'Connector key copied.',
                                  ),
                                  icon: const Icon(
                                    Icons.copy_rounded,
                                    size: 18,
                                    color: AppColors.primary,
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 12),
                    ],
                    Row(
                      children: [
                        Expanded(
                          child: TextField(
                            controller: _nameCtrl,
                            style: const TextStyle(
                              color: AppColors.textPrimary,
                              fontSize: 13.5,
                            ),
                            decoration: InputDecoration(
                              labelText: 'Key name (optional)',
                              labelStyle: const TextStyle(
                                color: AppColors.textSecondary,
                                fontSize: 12.5,
                              ),
                              hintText: 'e.g. Claude Desktop',
                              hintStyle: const TextStyle(
                                color: AppColors.textSecondary,
                                fontSize: 12.5,
                              ),
                              filled: true,
                              fillColor: AppColors.surfaceLighter,
                              contentPadding: const EdgeInsets.symmetric(
                                horizontal: 14,
                                vertical: 13,
                              ),
                              border: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(10),
                                borderSide: const BorderSide(
                                  color: AppColors.glassBorder,
                                ),
                              ),
                              enabledBorder: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(10),
                                borderSide: const BorderSide(
                                  color: AppColors.glassBorder,
                                ),
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(width: 10),
                        ElevatedButton(
                          onPressed: _creating ? null : _createKey,
                          style: ElevatedButton.styleFrom(
                            backgroundColor: AppColors.primary,
                            foregroundColor: Colors.black,
                            elevation: 0,
                            minimumSize: const Size(0, 48),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(10),
                            ),
                          ),
                          child: Text(_creating ? 'Creating...' : 'Create key'),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              _sectionCard(
                title: 'Your connector keys',
                child: _buildKeysList(),
              ),
              if (_error != null) ...[
                const SizedBox(height: 12),
                Text(
                  _error!,
                  style: const TextStyle(
                    color: AppColors.error,
                    fontSize: 12.5,
                  ),
                ),
              ],
              const SizedBox(height: 32),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildKeysList() {
    if (_loading) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 24),
        child: Center(
          child: CircularProgressIndicator(color: AppColors.primary),
        ),
      );
    }
    if (_keys.isEmpty) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 8),
        child: Text(
          'No connector keys yet. Create one above to connect an MCP client.',
          style: TextStyle(
            color: AppColors.textSecondary,
            fontSize: 13,
            height: 1.45,
          ),
        ),
      );
    }
    return Column(
      children: _keys.map((key) {
        final keyId = key['keyId']?.toString() ?? '';
        final status = key['status']?.toString() ?? 'active';
        final scopes = (key['scopes'] as List? ?? const []).join(', ');
        final created = _formatDate(key['createdAt']?.toString());
        final lastUsed = _formatDate(key['lastUsedAt']?.toString());
        final active = status == 'active';
        return Container(
          margin: const EdgeInsets.only(bottom: 10),
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: AppColors.surfaceLighter,
            borderRadius: BorderRadius.circular(10),
            border: Border.all(color: AppColors.glassBorder),
          ),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      key['name']?.toString().isNotEmpty == true
                          ? key['name'].toString()
                          : 'Connector key',
                      style: const TextStyle(
                        color: AppColors.textPrimary,
                        fontSize: 13.5,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      '${key['keyPrefix']?.toString() ?? ''} · $scopes',
                      style: const TextStyle(
                        color: AppColors.textSecondary,
                        fontSize: 12,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      'Created $created${lastUsed.isNotEmpty ? ' · Last used $lastUsed' : ''}',
                      style: const TextStyle(
                        color: AppColors.textSecondary,
                        fontSize: 11.5,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              if (active)
                TextButton(
                  onPressed: _revokingId == keyId
                      ? null
                      : () => _revokeKey(keyId),
                  child: Text(
                    _revokingId == keyId ? 'Revoking...' : 'Revoke',
                    style: const TextStyle(color: AppColors.error),
                  ),
                )
              else
                const Padding(
                  padding: EdgeInsets.symmetric(horizontal: 8),
                  child: Text(
                    'Revoked',
                    style: TextStyle(
                      color: AppColors.textSecondary,
                      fontSize: 12,
                    ),
                  ),
                ),
            ],
          ),
        );
      }).toList(),
    );
  }

  Widget _sectionCard({required String title, required Widget child}) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.glassBorder),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: const TextStyle(
              color: AppColors.textPrimary,
              fontSize: 15,
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: 12),
          child,
        ],
      ),
    );
  }

  Widget _infoRow({
    required String label,
    required String value,
    required VoidCallback onCopy,
  }) {
    return Row(
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                label,
                style: const TextStyle(
                  color: AppColors.textSecondary,
                  fontSize: 11.5,
                ),
              ),
              const SizedBox(height: 2),
              SelectableText(
                value,
                style: const TextStyle(
                  color: AppColors.textPrimary,
                  fontFamily: 'monospace',
                  fontSize: 12.5,
                ),
              ),
            ],
          ),
        ),
        IconButton(
          tooltip: 'Copy $label',
          onPressed: onCopy,
          icon: const Icon(
            Icons.copy_rounded,
            size: 18,
            color: AppColors.primary,
          ),
        ),
      ],
    );
  }
}
