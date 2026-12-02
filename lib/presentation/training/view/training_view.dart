import 'dart:async';
import 'dart:convert';

import 'package:flutter/services.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:isometric_cs/common/widgets/feedback/app_error_state.dart';
import 'package:isometric_cs/common/widgets/feedback/app_loading_indicator.dart';
import 'package:isometric_cs/config/inject/app_injector.dart';
import 'package:isometric_cs/config/routes/app_routes.dart';
import 'package:isometric_cs/domain/entities/agent_kind.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/match/match_hud_labels.dart';
import 'package:isometric_cs/presentation/match/match_web_gateway.dart';
import 'package:isometric_cs/presentation/training/view_model/training_cubit.dart';
import 'package:isometric_cs/presentation/training/view_model/training_state.dart';
import 'package:material_ui/material_ui.dart';
import 'package:webview_flutter/webview_flutter.dart';

/// Estande de Treino: a mesma cena da partida (`assets/webview/index.html`),
/// iniciada com `startTraining`. Sala com bonecos parados, loja a qualquer
/// hora, dinheiro e habilidades infinitos; sem rounds, placar nem bomba.
class TrainingView extends StatefulWidget {
  const TrainingView({this.playerAgent, super.key});

  /// Agente travado na seleção; `null` = padrão do JS (Faísca).
  final AgentKind? playerAgent;

  @override
  State<TrainingView> createState() => _TrainingViewState();
}

class _TrainingViewState extends State<TrainingView> {
  /// = `background` do `assets/webview/index.html` (sem flash na abertura).
  static const Color _background = Color(0xFF101820);

  final TrainingCubit _cubit = AppInjector.inject.get<TrainingCubit>();
  late final WebViewController _web;
  late final MatchWebGateway _gateway;

  @override
  void initState() {
    super.initState();
    _web = WebViewController();
    _gateway = MatchWebGateway(_web);
    unawaited(
      SystemChrome.setPreferredOrientations([
        DeviceOrientation.landscapeLeft,
        DeviceOrientation.landscapeRight,
      ]),
    );
    unawaited(
      SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky),
    );
    unawaited(_configureAndLoad());
  }

  Future<void> _configureAndLoad() async {
    try {
      await _web.setJavaScriptMode(JavaScriptMode.unrestricted);
      await _web.setBackgroundColor(_background);
      // Canal registrado ANTES de carregar: senão o `ready` se perde.
      await _web.addJavaScriptChannel(
        'AppBridge',
        onMessageReceived: _onMessage,
      );
      await _web.setNavigationDelegate(
        NavigationDelegate(
          onWebResourceError: (error) {
            if (mounted && error.isForMainFrame != false) {
              _cubit.reportWebFailure();
            }
          },
        ),
      );
      await _web.loadFlutterAsset('assets/webview/index.html');
    } on PlatformException {
      if (mounted) _cubit.reportWebFailure();
    }
  }

  void _onMessage(JavaScriptMessage message) {
    if (!mounted) return;
    final Object? payload;
    try {
      payload = jsonDecode(message.message);
    } on FormatException {
      return;
    }
    if (payload is! Map<String, dynamic>) return;
    switch (payload['type']) {
      case 'ready':
        // Página nova: textos do HUD e o treino com o agente escolhido.
        unawaited(_start());
        _cubit.setWebReady();
      case 'error':
        _cubit.reportWebFailure();
    }
  }

  Future<void> _start() async {
    try {
      await _gateway.setLabels(hudLabels(context.l10n));
      await _gateway.startTraining(playerAgent: widget.playerAgent);
    } on PlatformException {
      if (mounted) _cubit.reportWebFailure();
    }
  }

  Future<void> _retry() async {
    _cubit.retry();
    try {
      await _gateway.reload();
    } on PlatformException {
      if (mounted) _cubit.reportWebFailure();
    }
  }

  void _quit() => context.go(AppRoutes.menu);

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;

    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _quit();
      },
      child: Scaffold(
        backgroundColor: _background,
        body: BlocBuilder<TrainingCubit, TrainingWebStatus>(
          bloc: _cubit,
          builder: (context, status) {
            return Stack(
              fit: StackFit.expand,
              children: [
                WebViewWidget(controller: _web),
                if (status == TrainingWebStatus.ready)
                  SafeArea(
                    child: Align(
                      alignment: Alignment.topLeft,
                      child: Padding(
                        padding: const EdgeInsets.all(AppSpacing.xs),
                        child: TextButton.icon(
                          onPressed: _quit,
                          style: TextButton.styleFrom(
                            foregroundColor: Colors.white,
                            backgroundColor: Colors.black54,
                          ),
                          icon: const Icon(Icons.logout),
                          label: Text(l10n.trainingQuitButton),
                        ),
                      ),
                    ),
                  ),
                if (status == TrainingWebStatus.loading)
                  ColoredBox(
                    color: _background,
                    child: AppLoadingIndicator(message: l10n.loadingMessage),
                  ),
                if (status == TrainingWebStatus.failure)
                  ColoredBox(
                    color: _background,
                    child: SafeArea(
                      child: AppErrorState(
                        message: l10n.matchLoadFailed,
                        retryLabel: l10n.retryButton,
                        onRetry: () => unawaited(_retry()),
                      ),
                    ),
                  ),
              ],
            );
          },
        ),
      ),
    );
  }

  @override
  void dispose() {
    unawaited(SystemChrome.setPreferredOrientations(DeviceOrientation.values));
    unawaited(SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge));
    unawaited(_cubit.close());
    super.dispose();
  }
}
