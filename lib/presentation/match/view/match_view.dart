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
import 'package:isometric_cs/domain/entities/team_side.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/match/content/match_phase_overlay.dart';
import 'package:isometric_cs/presentation/match/content/match_score_bar.dart';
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
    super.key,
  });

  final TeamSide startingSide;

  /// Agente travado na seleção; `null` = padrão do JS (Faísca).
  final AgentKind? playerAgent;

  @override
  State<MatchView> createState() => _MatchViewState();
}

class _MatchViewState extends State<MatchView> {
  /// = `background` do `assets/webview/index.html` (sem flash na abertura).
  static const Color _sceneBackground = Color(0xFF101820);

  final MatchCubit _cubit = AppInjector.inject.get<MatchCubit>();
  late final WebViewController _web;
  late final MatchWebGateway _gateway;
  late final AppLifecycleListener _lifecycle;

  // Espelhos: o que a página JÁ recebeu. Zerados a cada `ready`.
  int? _sentRoundId;
  bool _scenePaused = false;

  @override
  void initState() {
    super.initState();
    _cubit.start(widget.startingSide);
    _web = WebViewController();
    _gateway = MatchWebGateway(_web);
    _lifecycle = AppLifecycleListener(onInactive: _cubit.pause);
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
      case 'ready':
        // Página nova = cena sem round: zera os espelhos.
        _sentRoundId = null;
        _scenePaused = false;
        unawaited(_guard(_gateway.setLabels(_hudLabels())));
        _cubit.setWebReady();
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

  Map<String, String> _hudLabels() {
    final l10n = context.l10n;
    return {
      'you': l10n.hudYou,
      'plant': l10n.hudPlant,
      'defuse': l10n.hudDefuse,
      'planting': l10n.hudPlanting,
      'defusing': l10n.hudDefusing,
      'freeze': l10n.hudFreeze,
      'objectiveAttack': l10n.hudObjectiveAttack('{site}'),
      'objectiveAttackSupport': l10n.hudObjectiveAttackSupport('{site}'),
      'objectiveDefense': l10n.hudObjectiveDefense,
      'objectiveDefuse': l10n.hudObjectiveDefuse('{site}'),
      'objectiveProtect': l10n.hudObjectiveProtect('{site}'),
      'bombDropped': l10n.hudBombDropped,
      'spectating': l10n.hudSpectating('{name}'),
      'reloading': l10n.hudReloading,
      'bombPlanted': l10n.hudBombPlanted,
      'roundOver': l10n.hudRoundOver,
      'bombKill': l10n.hudBombKill,
      'scoreTitle': l10n.hudScoreTitle,
      'scoreAllies': l10n.hudScoreAllies,
      'scoreEnemies': l10n.hudScoreEnemies,
      'scorePlayer': l10n.hudScorePlayer,
      'scoreCombat': l10n.hudScoreCombat,
      'scoreKills': l10n.hudScoreKills,
      'scoreDeaths': l10n.hudScoreDeaths,
      'scoreAssists': l10n.hudScoreAssists,
      'scoreButton': l10n.hudScoreButton,
      'scoreCredits': l10n.hudScoreCredits,
      'credits': l10n.hudCredits,
      'shopTitle': l10n.hudShopTitle,
      'shopButton': l10n.hudShopButton,
      'shopFree': l10n.hudShopFree,
      'shopOwned': l10n.hudShopOwned,
      'shopHint': l10n.hudShopHint,
      'catPistols': l10n.hudShopPistols,
      'catSmgs': l10n.hudShopSmgs,
      'catRifles': l10n.hudShopRifles,
      'catShotguns': l10n.hudShopShotguns,
      'catSnipers': l10n.hudShopSnipers,
      'catArmor': l10n.hudShopArmor,
      'armorLight': l10n.hudArmorLight,
      'armorHeavy': l10n.hudArmorHeavy,
      'armor': l10n.hudArmor,
      'dropBomb': l10n.hudDropBomb,
      'bombPickup': l10n.hudBombPickup,
      'shopAbilities': l10n.hudShopAbilities,
      'abilityReady': l10n.hudAbilityReady,
      'abilityEquipped': l10n.hudAbilityEquipped('{name}'),
      'ultLabel': l10n.hudUltLabel,
      'statusBlind': l10n.hudStatusBlind,
      'statusConfused': l10n.hudStatusConfused,
      'statusSlow': l10n.hudStatusSlow,
      'statusSilenced': l10n.hudStatusSilenced,
      'statusOvercharge': l10n.hudStatusOvercharge,
      'statusClone': l10n.hudStatusClone,
    };
  }

  /// Sincroniza a cena com o estado do Cubit usando os espelhos.
  void _syncScene(MatchState state) {
    if (state.webStatus != MatchWebStatus.ready) return;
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
                SafeArea(
                  child: Stack(
                    children: [
                      if (inRound)
                        Positioned(
                          top: AppSpacing.sm,
                          left: AppSpacing.sm,
                          child: MatchScoreBar(progress: state.progress),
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
    unawaited(SystemChrome.setPreferredOrientations(DeviceOrientation.values));
    unawaited(SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge));
    unawaited(_cubit.close());
    super.dispose();
  }
}
