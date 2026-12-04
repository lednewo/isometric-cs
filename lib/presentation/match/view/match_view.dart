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
import 'package:isometric_cs/domain/entities/game_map.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/hud/view/match_summary.dart';
import 'package:isometric_cs/presentation/hud/view/round_controls.dart';
import 'package:isometric_cs/presentation/hud/view/round_hud.dart';
import 'package:isometric_cs/presentation/hud/view/round_menus.dart';
import 'package:isometric_cs/presentation/hud/view/round_minimap.dart';
import 'package:isometric_cs/presentation/hud/view/round_overlays.dart';
import 'package:isometric_cs/presentation/hud/view_model/hud_cubit.dart';
import 'package:isometric_cs/presentation/hud/view_model/minimap_cubit.dart';
import 'package:isometric_cs/presentation/hud/view_model/world_labels_cubit.dart';
import 'package:isometric_cs/presentation/match/content/match_phase_overlay.dart';
import 'package:isometric_cs/presentation/match/content/match_score_bar.dart';
import 'package:isometric_cs/presentation/match/match_hud_labels.dart';
import 'package:isometric_cs/presentation/match/match_web_gateway.dart';
import 'package:isometric_cs/presentation/match/view_model/match_cubit.dart';
import 'package:isometric_cs/presentation/match/view_model/match_state.dart';
import 'package:material_ui/material_ui.dart';
import 'package:webview_flutter/webview_flutter.dart';

/// Partida 5x5: a cena (Three.js) roda na WebView e o Flutter cuida do placar,
/// das trocas de lado e das telas entre rounds.
class MatchView extends StatefulWidget {
  const MatchView({
    required this.startingSide,
    this.playerAgent,
    this.map,
    super.key,
  });

  final TeamSide startingSide;

  /// Agente travado na seleção; `null` = padrão do JS (Faísca).
  final AgentKind? playerAgent;

  /// Mapa escolhido na seleção; `null` = o JS sorteia.
  final GameMap? map;

  @override
  State<MatchView> createState() => _MatchViewState();
}

class _MatchViewState extends State<MatchView> {
  /// = `background` do `assets/webview/styles/hud.css` (sem flash na abertura).
  static const Color _sceneBackground = Color(0xFF101820);

  final MatchCubit _cubit = AppInjector.inject.get<MatchCubit>();

  /// HUD do round (retrato `hudState` da cena).
  final HudCubit _hud = AppInjector.inject.get<HudCubit>();
  final MinimapCubit _minimap = AppInjector.inject.get<MinimapCubit>();
  final WorldLabelsCubit _labels = AppInjector.inject.get<WorldLabelsCubit>();
  late final WebViewController _web;
  late final MatchWebGateway _gateway;
  late final AppLifecycleListener _lifecycle;

  // Espelhos: o que a página JÁ recebeu. Zerados a cada `ready`.
  int? _sentRoundId;
  bool _scenePaused = false;
  EdgeInsets? _sentInsets;

  @override
  void initState() {
    super.initState();
    _cubit.start(widget.startingSide);
    _web = WebViewController();
    _gateway = MatchWebGateway(_web);
    _lifecycle = AppLifecycleListener(onInactive: _cubit.pause);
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

  /// Áreas seguras + faixa do placar (no topo, no meio) para o HUD do JS.
  void _syncInsets() {
    final padding = MediaQuery.paddingOf(context);
    if (_cubit.state.webStatus != MatchWebStatus.ready) return;
    if (padding == _sentInsets) return;
    _sentInsets = padding;
    unawaited(
      _guard(
        _gateway.setInsets(padding, bar: MatchScoreBar.height + AppSpacing.xs),
      ),
    );
  }

  Future<void> _configureAndLoad() async {
    try {
      await _web.setJavaScriptMode(JavaScriptMode.unrestricted);
      await _web.setBackgroundColor(_sceneBackground);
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
        // Página nova = cena sem round: zera os espelhos.
        _sentRoundId = null;
        _scenePaused = false;
        _sentInsets = null;
        unawaited(_guard(_gateway.setLabels(hudLabels(context.l10n))));
        _cubit.setWebReady();
        _syncInsets();
      case 'roundEnded':
        _cubit.onRoundEnded(
          roundId: payload['roundId'],
          winner: payload['winner'],
          reason: payload['reason'],
        );
      case 'error':
        _cubit.reportWebFailure();
    }
  }

  /// Sincroniza a cena com o estado do Cubit usando os espelhos.
  void _syncScene(MatchState state) {
    if (state.webStatus != MatchWebStatus.ready) return;
    // Fim de partida: o placar final é do Flutter (MatchSummary); a cena
    // fica como está.
    if (state.phase == MatchPhase.finished) return;
    if (state.phase == MatchPhase.playing && state.roundId != _sentRoundId) {
      _sentRoundId = state.roundId;
      _scenePaused = false;
      unawaited(
        _guard(
          _gateway.startRound(
            roundId: state.roundId,
            playerSide: state.playerSide,
            matchRound: state.progress.currentRound,
            playerAgent: widget.playerAgent,
            map: widget.map,
          ),
        ),
      );
      return;
    }
    if (state.phase == MatchPhase.paused && !_scenePaused) {
      _scenePaused = true;
      unawaited(_guard(_gateway.pause()));
    } else if (state.phase == MatchPhase.playing && _scenePaused) {
      _scenePaused = false;
      unawaited(_guard(_gateway.resume()));
    }
  }

  Future<void> _guard(Future<void> command) async {
    try {
      await command;
    } on PlatformException {
      if (mounted) _cubit.reportWebFailure();
    }
  }

  void _retry() {
    _cubit.retry();
    unawaited(_guard(_gateway.reload()));
  }

  void _quit() => context.go(AppRoutes.menu);

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;

    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (didPop) return;
        if (_cubit.state.phase == MatchPhase.paused) {
          _cubit.resume();
        } else {
          _cubit.pause();
        }
      },
      child: Scaffold(
        backgroundColor: _sceneBackground,
        body: BlocConsumer<MatchCubit, MatchState>(
          bloc: _cubit,
          listenWhen: (previous, current) =>
              previous.webStatus != current.webStatus ||
              previous.phase != current.phase ||
              previous.roundId != current.roundId,
          listener: (context, state) => _syncScene(state),
          builder: (context, state) {
            final inRound =
                state.phase == MatchPhase.playing ||
                state.phase == MatchPhase.waiting;
            return Stack(
              fit: StackFit.expand,
              children: [
                WebViewWidget(controller: _web),
                if (state.webStatus == MatchWebStatus.ready && inRound)
                  RoundEffects(cubit: _hud),
                if (state.webStatus == MatchWebStatus.ready && inRound)
                  RoundWorldLabels(cubit: _labels),
                if (state.webStatus == MatchWebStatus.ready && inRound)
                  RoundMinimap(cubit: _minimap),
                if (state.webStatus == MatchWebStatus.ready && inRound)
                  RoundHud(
                    cubit: _hud,
                    topBar: MatchScoreBar.height + AppSpacing.xs,
                  ),
                if (state.webStatus == MatchWebStatus.ready &&
                    state.phase == MatchPhase.playing)
                  RoundControls(
                    cubit: _hud,
                    onAction: (down) =>
                        unawaited(_guard(_gateway.holdAction(down: down))),
                    onReload: () => unawaited(
                      _guard(_gateway.pressButton(HudButton.reload)),
                    ),
                    onDropBomb: () =>
                        unawaited(_guard(_gateway.pressButton(HudButton.drop))),
                    onPickup: () => unawaited(
                      _guard(_gateway.pressButton(HudButton.pickup)),
                    ),
                    onWalk: (on) => unawaited(_guard(_gateway.setWalk(on: on))),
                    onAbility: (slot) =>
                        unawaited(_guard(_gateway.useAbility(slot))),
                  ),
                SafeArea(
                  child: Stack(
                    children: [
                      // No topo, no meio (o canto esquerdo é do minimapa);
                      // o JS desce o cronômetro pela altura do placar.
                      if (inRound)
                        Positioned(
                          top: AppSpacing.sm,
                          left: 0,
                          right: 0,
                          child: Center(
                            child: MatchScoreBar(progress: state.progress),
                          ),
                        ),
                      if (state.phase == MatchPhase.playing)
                        Positioned(
                          top: 0,
                          right: 0,
                          child: IconButton(
                            tooltip: l10n.matchPauseTooltip,
                            onPressed: _cubit.pause,
                            color: Colors.white,
                            icon: const Icon(Icons.pause_circle_filled),
                            iconSize: 34,
                          ),
                        ),
                    ],
                  ),
                ),
                // Loja e placar: por cima de tudo do round (o painel aberto
                // cobre a tela); à esquerda do botão de pausa.
                if (state.webStatus == MatchWebStatus.ready &&
                    state.phase == MatchPhase.playing)
                  RoundMenus(
                    cubit: _hud,
                    rightInset: 54,
                    onBuy: (item) => unawaited(_guard(_gateway.buy(item))),
                  ),
                if (state.phase == MatchPhase.finished)
                  MatchSummary(
                    cubit: _hud,
                    playerWon: state.progress.playerWonMatch,
                    playerScore: state.progress.playerScore,
                    enemyScore: state.progress.enemyScore,
                  ),
                MatchPhaseOverlay(
                  state: state,
                  onResume: _cubit.resume,
                  onQuit: _quit,
                  onContinue: _cubit.continueAfterHalftime,
                  onPlayAgain: _cubit.restart,
                ),
                if (state.webStatus == MatchWebStatus.loading)
                  ColoredBox(
                    color: _sceneBackground,
                    child: AppLoadingIndicator(message: l10n.loadingMessage),
                  ),
                if (state.webStatus == MatchWebStatus.failure)
                  ColoredBox(
                    color: _sceneBackground,
                    child: SafeArea(
                      child: AppErrorState(
                        message: l10n.matchLoadFailed,
                        retryLabel: l10n.retryButton,
                        onRetry: _retry,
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
    _lifecycle.dispose();
    unawaited(SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge));
    unawaited(_cubit.close());
    unawaited(_hud.close());
    unawaited(_minimap.close());
    unawaited(_labels.close());
    super.dispose();
  }
}
