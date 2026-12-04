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
import 'package:isometric_cs/presentation/hud/view/round_controls.dart';
import 'package:isometric_cs/presentation/hud/view/round_hud.dart';
import 'package:isometric_cs/presentation/hud/view/round_menus.dart';
import 'package:isometric_cs/presentation/hud/view/round_minimap.dart';
import 'package:isometric_cs/presentation/hud/view/round_overlays.dart';
import 'package:isometric_cs/presentation/hud/view_model/hud_cubit.dart';
import 'package:isometric_cs/presentation/hud/view_model/minimap_cubit.dart';
import 'package:isometric_cs/presentation/hud/view_model/world_labels_cubit.dart';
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
  /// = `background` do `assets/webview/styles/hud.css` (sem flash na abertura).
  static const Color _background = Color(0xFF101820);

  /// Altura do botão Sair (no topo, no meio); o JS desce o objetivo por ela.
  static const double _quitHeight = 36;

  final TrainingCubit _cubit = AppInjector.inject.get<TrainingCubit>();

  /// HUD do round (retrato `hudState` da cena).
  final HudCubit _hud = AppInjector.inject.get<HudCubit>();
  final MinimapCubit _minimap = AppInjector.inject.get<MinimapCubit>();
  final WorldLabelsCubit _labels = AppInjector.inject.get<WorldLabelsCubit>();
  late final WebViewController _web;
  late final MatchWebGateway _gateway;
  EdgeInsets? _sentInsets;

  @override
  void initState() {
    super.initState();
    _web = WebViewController();
    _gateway = MatchWebGateway(_web);
    unawaited(
      SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky),
    );
    unawaited(_configureAndLoad());
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _syncInsets(); // girou o aparelho / mudou o recorte: o HUD do JS acompanha
  }

  /// Áreas seguras + faixa do botão Sair (no topo, no meio) para o HUD do JS.
  void _syncInsets() {
    final padding = MediaQuery.paddingOf(context);
    if (_cubit.state != TrainingWebStatus.ready || padding == _sentInsets) {
      return;
    }
    _sentInsets = padding;
    unawaited(
      _gateway
          .setInsets(padding, bar: _quitHeight + AppSpacing.xs)
          .catchError((Object _) {}, test: (e) => e is PlatformException),
    );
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
      case 'hudState':
        _hud.onHudState(payload['state']);
      case 'hudEvent':
        _hud.onHudEvent(payload['event']);
      case 'worldLabels':
        _labels.onWorldLabels(payload['labels']);
      case 'mapInfo':
        _minimap.onMapInfo(payload['map']);
      case 'minimap':
        _minimap.onMinimap(payload['state']);
      case 'shopState':
        _hud.onShopState(payload['state']);
      case 'scoreState':
        _hud.onScoreState(payload['state']);
      case 'ready':
        _hud.clear();
        _minimap.clear();
        _labels.clear();
        // Página nova: textos do HUD e o treino com o agente escolhido.
        unawaited(_start());
        _cubit.setWebReady();
        _sentInsets = null;
        _syncInsets();
      case 'error':
        _cubit.reportWebFailure();
    }
  }

  /// Comando para a cena; WebView fechando no meio não é erro.
  void _send(Future<void> command) => unawaited(
    command.catchError((Object _) {}, test: (e) => e is PlatformException),
  );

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
                  RoundEffects(cubit: _hud),
                if (status == TrainingWebStatus.ready)
                  RoundWorldLabels(cubit: _labels),
                if (status == TrainingWebStatus.ready)
                  RoundMinimap(cubit: _minimap),
                if (status == TrainingWebStatus.ready)
                  RoundHud(cubit: _hud, topBar: _quitHeight + AppSpacing.xs),
                if (status == TrainingWebStatus.ready)
                  RoundControls(
                    cubit: _hud,
                    onAction: (down) => _send(_gateway.holdAction(down: down)),
                    onReload: () =>
                        _send(_gateway.pressButton(HudButton.reload)),
                    onDropBomb: () =>
                        _send(_gateway.pressButton(HudButton.drop)),
                    onPickup: () =>
                        _send(_gateway.pressButton(HudButton.pickup)),
                    onWalk: (on) => _send(_gateway.setWalk(on: on)),
                    onAbility: (slot) => _send(_gateway.useAbility(slot)),
                  ),
                if (status == TrainingWebStatus.ready)
                  // No topo, no meio: o canto esquerdo é do minimapa.
                  SafeArea(
                    child: Align(
                      alignment: Alignment.topCenter,
                      child: Padding(
                        padding: const EdgeInsets.only(top: AppSpacing.sm),
                        child: TextButton.icon(
                          onPressed: _quit,
                          style: TextButton.styleFrom(
                            foregroundColor: Colors.white,
                            backgroundColor: Colors.black54,
                            fixedSize: const Size.fromHeight(_quitHeight),
                            padding: const EdgeInsets.symmetric(
                              horizontal: AppSpacing.md,
                            ),
                          ),
                          icon: const Icon(Icons.logout),
                          label: Text(l10n.trainingQuitButton),
                        ),
                      ),
                    ),
                  ),
                if (status == TrainingWebStatus.ready)
                  RoundMenus(
                    cubit: _hud,
                    onBuy: (item) => _send(_gateway.buy(item)),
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
    unawaited(SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge));
    unawaited(_cubit.close());
    unawaited(_hud.close());
    unawaited(_minimap.close());
    unawaited(_labels.close());
    super.dispose();
  }
}
