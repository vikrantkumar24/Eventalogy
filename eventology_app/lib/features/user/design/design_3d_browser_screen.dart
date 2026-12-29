import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../services/design_api_service.dart';

/// In-app browser for 3D Event Studio. The app sends a short-lived one-time
/// handoff code in the URL fragment; the web page exchanges it for a Firebase
/// session and removes it from the URL. No long-lived token is placed in a URL.
class Design3DBrowserScreen extends StatefulWidget {
  final String designId;

  const Design3DBrowserScreen({super.key, this.designId = ''});

  @override
  State<Design3DBrowserScreen> createState() => _Design3DBrowserScreenState();
}

class _Design3DBrowserScreenState extends State<Design3DBrowserScreen> {
  final _api = DesignApiService();
  late final WebViewController _controller;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _controller = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(const Color(0xFF0C0A08))
      ..setNavigationDelegate(
        NavigationDelegate(
          onPageStarted: (_) {
            if (mounted) setState(() => _loading = true);
          },
          onPageFinished: (_) {
            if (mounted) setState(() => _loading = false);
          },
          onWebResourceError: (error) {
            if (!mounted) return;
            if (error.isForMainFrame == false) return;
            setState(() {
              _loading = false;
              _error = error.description.trim().isNotEmpty
                  ? error.description.trim()
                  : 'Could not load 3D Event Studio. Check your connection and try again.';
            });
          },
          onNavigationRequest: (request) {
            final uri = Uri.tryParse(request.url);
            if (uri == null) return NavigationDecision.prevent;
            if (request.url == 'about:blank') return NavigationDecision.navigate;
            final host = uri.host.toLowerCase();
            if (host == 'eventalogy.com' || host.endsWith('.eventalogy.com')) {
              return NavigationDecision.navigate;
            }
            return NavigationDecision.prevent;
          },
        ),
      );
    _openStudio();
  }

  Future<void> _openStudio() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final code = await _api.createStudioHandoffCode();
      final uri = Uri.https('eventalogy.com', '/studio/3d', {
        if (widget.designId.isNotEmpty) 'designId': widget.designId,
      });
      await _controller.loadRequest(Uri.parse('$uri#handoff=$code'));
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = e
            .toString()
            .replaceFirst('Exception: ', '')
            .replaceFirst('DesignApiException: ', '');
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFF0C0A08),
      appBar: AppBar(
        backgroundColor: const Color(0xFF100D0A),
        foregroundColor: AppColors.textPrimary,
        elevation: 0,
        title: const Text(
          '3D Event Studio',
          style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
        ),
        actions: [
          IconButton(
            tooltip: 'Reload 3D Studio',
            onPressed: _loading ? null : _openStudio,
            icon: const Icon(Icons.refresh_rounded, size: 20),
          ),
        ],
      ),
      body: Stack(
        children: [
          WebViewWidget(controller: _controller),
          if (_loading)
            const Align(
              alignment: Alignment.topCenter,
              child: LinearProgressIndicator(minHeight: 2),
            ),
          if (_error != null)
            Positioned.fill(
              child: ColoredBox(
                color: const Color(0xF20C0A08),
                child: Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(
                          Icons.cloud_off_rounded,
                          size: 38,
                          color: AppColors.textSecondary,
                        ),
                        const SizedBox(height: 12),
                        Text(
                          _error!,
                          textAlign: TextAlign.center,
                          style: const TextStyle(
                            color: AppColors.textSecondary,
                            fontSize: 13.5,
                            height: 1.4,
                          ),
                        ),
                        const SizedBox(height: 16),
                        ElevatedButton.icon(
                          onPressed: _openStudio,
                          icon: const Icon(Icons.refresh_rounded, size: 17),
                          label: const Text('Try again'),
                          style: ElevatedButton.styleFrom(
                            backgroundColor: AppColors.primary,
                            foregroundColor: Colors.black,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
