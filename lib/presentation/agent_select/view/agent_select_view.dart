import 'dart:async';
import 'dart:convert';

import 'package:flutter/services.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:isometric_cs/common/styles/game_colors.dart';
import 'package:isometric_cs/common/widgets/decoration/iso_grid_backdrop.dart';
import 'package:isometric_cs/common/widgets/feedback/app_error_state.dart';
import 'package:isometric_cs/config/inject/app_injector.dart';
import 'package:isometric_cs/config/routes/app_routes.dart';
import 'package:isometric_cs/domain/entities/agent_kind.dart';
import 'package:isometric_cs/domain/entities/agent_profile.dart';
import 'package:isometric_cs/domain/entities/game_map.dart';
import 'package:isometric_cs/domain/entities/game_mode.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/agent_select/content/agent_colors.dart';
import 'package:isometric_cs/presentation/agent_select/content/agent_select_widgets.dart';
import 'package:isometric_cs/presentation/agent_select/content/agent_stage.dart';
import 'package:isometric_cs/presentation/agent_select/content/map_choice.dart';
import 'package:isometric_cs/presentation/agent_select/view_model/agent_select_cubit.dart';
import 'package:isometric_cs/presentation/agent_select/view_model/agent_select_state.dart';
import 'package:material_ui/material_ui.dart';
import 'package:webview_flutter/webview_flutter.dart';

/// Seleção de agentes: toda a interface é Flutter (lista, função,
/// habilidades, cronômetro, TRAVAR, time e mapa). A WebView
/// (`assets/webview/preview.html`) só desenha o modelo 3D do agente girando.
///
/// Contrato da prévia:
///
/// | Sentido      | Nome      | Payload                          |
/// |--------------|-----------|----------------------------------|
/// | Flutter → JS | `show`    | `window.Preview.show(wireName)`  |
/// | JS → Flutter | `ready`   | —                                |
/// | JS → Flutter | `error`   | `{message}`                      |
///
/// Depois de travar, o time aparece; na partida segue a escolha do mapa
/// ([GameMap]) e, no treino, abre o treino direto. A rota recebe `agent` e
/// `map` (a cena sorteia sem mapa). Com [browseOnly] (botão AGENTES do menu)
/// é só a galeria: sem cronômetro nem TRAVAR.
class AgentSelectView extends StatefulWidget {
  const AgentSelectView({
    required this.startingSide,
    this.mode = GameMode.offlineBots,
    this.browseOnly = false,
    super.key,
  });

  final TeamSide startingSide;

  /// Para onde ir depois de travar: partida ou Estande de Treino.
  final GameMode mode;

  /// Só para ver os agentes e as habilidades (sem partida).
  final bool browseOnly;

  @override
  State<AgentSelectView> createState() => _AgentSelectViewState();
}

class _AgentSelectViewState extends State<AgentSelectView> {
  static const Color _background = GameColors.stage;

  final AgentSelectCubit _cubit = AppInjector.inject.get<AgentSelectCubit>();
  late final WebViewController _web;

  /// A partida já ajusta a orientação; não desfazer ao sair para ela.
  bool _openingMatch = false;

  @override
  void initState() {
    super.initState();
    _web = WebViewController();
    _cubit.start(mode: widget.mode, browseOnly: widget.browseOnly);
    unawaited(
      SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky),
    );
    unawaited(_configureAndLoad());
  }

  Future<void> _configureAndLoad() async {
    try {
      await _web.setJavaScriptMode(JavaScriptMode.unrestricted);
      await _web.setBackgroundColor(Colors.transparent);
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
      await _web.loadFlutterAsset('assets/webview/preview.html');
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
        _cubit.setWebReady();
        unawaited(_showAgent(_cubit.state.current));
      case 'error':
        _cubit.reportWebFailure();
    }
  }

  Future<void> _showAgent(AgentKind agent) async {
    try {
      await _web.runJavaScript("window.Preview?.show('${agent.wireName}');");
    } on PlatformException {
      // Sem a prévia 3D a seleção continua funcionando.
    }
  }

  void _openMatch(AgentKind agent, GameMap? map) {
    _openingMatch = true;
    final training = widget.mode == GameMode.trainingRange;
    final side = _cubit.state.chosenSide ?? widget.startingSide;
    // pushReplacement não devolve Future nesta versão do go_router.
    context.pushReplacement(
      Uri(
        path: training ? AppRoutes.training : AppRoutes.match,
        queryParameters: {
          if (!training) 'side': side.wireName,
          'agent': agent.wireName,
          if (!training && map != null) 'map': map.wireName,
        },
      ).toString(),
    );
  }

  Future<void> _retry() async {
    _cubit.retry();
    try {
      await _web.reload();
    } on PlatformException {
      if (mounted) _cubit.reportWebFailure();
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;

    return Scaffold(
      backgroundColor: _background,
      body: MultiBlocListener(
        listeners: [
          BlocListener<AgentSelectCubit, AgentSelectState>(
            bloc: _cubit,
            listenWhen: (a, b) => a.lockedAgent != b.lockedAgent,
            listener: (context, state) {
              final agent = state.lockedAgent;
              if (agent != null) _openMatch(agent, state.lockedMap);
            },
          ),
          BlocListener<AgentSelectCubit, AgentSelectState>(
            bloc: _cubit,
            listenWhen: (a, b) => a.current != b.current,
            listener: (context, state) => unawaited(_showAgent(state.current)),
          ),
        ],
        child: BlocBuilder<AgentSelectCubit, AgentSelectState>(
          bloc: _cubit,
          builder: (context, state) {
            final profile = AgentProfile.of(state.current);
            final picking = state.phase == AgentSelectPhase.picking;
            return Stack(
              fit: StackFit.expand,
              children: [
                const IsoGridBackdrop(),
                SafeArea(
                  minimum: const EdgeInsets.symmetric(horizontal: 12),
                  child: Row(
                    children: [
                      Expanded(
                        flex: 11,
                        child: Padding(
                          padding: const EdgeInsets.only(top: 44, bottom: 8),
                          child: SingleChildScrollView(
                            child: AgentInfoPanel(
                              profile: profile,
                              abilityIndex: state.abilityIndex,
                              onAbility: _cubit.selectAbility,
                            ),
                          ),
                        ),
                      ),
                      Expanded(
                        flex: 9,
                        child: Padding(
                          padding: const EdgeInsets.only(top: 36, bottom: 6),
                          // Palco atrás da WebView (transparente); por cima
                          // só coisa que ignora o toque, senão o arrastar
                          // para girar o boneco para de funcionar.
                          child: Stack(
                            fit: StackFit.expand,
                            children: [
                              AgentStage(kind: state.current),
                              WebViewWidget(controller: _web),
                              Align(
                                alignment: Alignment.bottomCenter,
                                child: IgnorePointer(
                                  child: _RotateHint(
                                    color: state.current.color,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                      SizedBox(
                        width: 150,
                        child: Padding(
                          padding: const EdgeInsets.symmetric(vertical: 10),
                          child: Column(
                            children: [
                              Expanded(
                                child: ListView(
                                  children: [
                                    for (final kind in AgentProfile.rosterOrder)
                                      Padding(
                                        padding: const EdgeInsets.only(
                                          bottom: 4,
                                        ),
                                        child: SizedBox(
                                          height: 42,
                                          child: AgentTile(
                                            profile: AgentProfile.of(kind),
                                            selected: kind == state.current,
                                            enabled: picking,
                                            onTap: () =>
                                                _cubit.selectAgent(kind),
                                          ),
                                        ),
                                      ),
                                  ],
                                ),
                              ),
                              if (!widget.browseOnly) ...[
                                const SizedBox(height: 6),
                                SelectActionButton(
                                  key: const Key('lock'),
                                  label: picking
                                      ? l10n.agentPickLock
                                      : l10n.agentPickLocked,
                                  enabled: picking,
                                  filled: true,
                                  color: state.current.color,
                                  onTap: _cubit.lock,
                                ),
                              ],
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                _TopBar(
                  state: state,
                  browseOnly: widget.browseOnly,
                  training: widget.mode == GameMode.trainingRange,
                ),
                if (state.phase == AgentSelectPhase.locked)
                  Align(
                    alignment: Alignment.topCenter,
                    child: SafeArea(
                      child: Padding(
                        padding: const EdgeInsets.only(top: 6),
                        child: AgentTeamStrip(you: state.current),
                      ),
                    ),
                  ),
                if (state.phase == AgentSelectPhase.choosingMap)
                  ColoredBox(
                    color: _background,
                    child: SafeArea(
                      minimum: const EdgeInsets.all(16),
                      child: MapChoice(
                        chosen: state.chosenMap,
                        side: state.chosenSide,
                        secondsLeft: state.voteSecondsLeft,
                        ended: state.mapConfirmed,
                        sideIsDrawn: _cubit.sideIsDrawn,
                        onPick: _cubit.pickMap,
                        onPickSide: _cubit.pickSide,
                      ),
                    ),
                  ),
                if (state.lockedAgent == null &&
                    state.phase != AgentSelectPhase.choosingMap)
                  SafeArea(
                    child: Align(
                      alignment: Alignment.topLeft,
                      child: Padding(
                        padding: const EdgeInsets.all(AppSpacing.xs),
                        child: IconButton(
                          tooltip: l10n.agentSelectBackTooltip,
                          onPressed: () => context.pop(),
                          color: GameColors.muted,
                          icon: const Icon(Icons.arrow_back_ios_new, size: 18),
                        ),
                      ),
                    ),
                  ),
                if (state.webStatus == AgentSelectWebStatus.failure)
                  ColoredBox(
                    color: _background,
                    child: SafeArea(
                      child: AppErrorState(
                        message: l10n.agentSelectLoadFailed,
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
    if (!_openingMatch) {
      unawaited(SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge));
    }
    unawaited(_cubit.close());
    super.dispose();
  }
}

/// "Arraste para girar" com o símbolo de 360°, embaixo da prévia.
class _RotateHint extends StatelessWidget {
  const _RotateHint({required this.color});

  final Color color;

  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      Icon(Icons.threesixty, size: 14, color: color.withValues(alpha: 0.8)),
      const SizedBox(width: 6),
      Text(
        context.l10n.agentPickRotateHint,
        style: const TextStyle(
          fontFamily: GameColors.font,
          fontWeight: FontWeight.w600,
          fontSize: 8.5,
          letterSpacing: 2,
          color: GameColors.faint,
        ),
      ),
    ],
  );
}

/// Título do modo e cronômetro (só escolhendo, fora da galeria): o número
/// e uma barra que esvazia; nos últimos 10 s fica laranja.
class _TopBar extends StatelessWidget {
  const _TopBar({
    required this.state,
    required this.browseOnly,
    required this.training,
  });

  final AgentSelectState state;
  final bool browseOnly;
  final bool training;

  static const TextStyle _titleStyle = TextStyle(
    fontFamily: GameColors.font,
    fontWeight: FontWeight.w600,
    fontSize: 9,
    letterSpacing: 2.4,
    color: GameColors.muted,
  );

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final title = browseOnly
        ? l10n.agentPickModeGallery
        : (training ? l10n.agentPickModeTraining : l10n.agentPickModeOffline);
    final showTimer = !browseOnly && state.phase == AgentSelectPhase.picking;
    final low = state.secondsLeft <= 10;
    final timerColor = low ? GameColors.accent : GameColors.text;
    return IgnorePointer(
      child: SafeArea(
        child: Padding(
          padding: const EdgeInsets.only(top: 8),
          child: Align(
            alignment: Alignment.topCenter,
            child: showTimer
                ? Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(title, style: _titleStyle),
                      Text(
                        '${state.secondsLeft}',
                        key: const Key('timer'),
                        style: TextStyle(
                          fontFamily: GameColors.font,
                          fontWeight: FontWeight.w700,
                          fontSize: 22,
                          height: 1.15,
                          color: timerColor,
                        ),
                      ),
                      SizedBox(
                        width: 96,
                        height: 2,
                        child: Stack(
                          children: [
                            const Positioned.fill(
                              child: ColoredBox(color: GameColors.line),
                            ),
                            FractionallySizedBox(
                              widthFactor:
                                  (state.secondsLeft / agentPickSeconds).clamp(
                                    0.0,
                                    1.0,
                                  ),
                              child: ColoredBox(color: timerColor),
                            ),
                          ],
                        ),
                      ),
                    ],
                  )
                : (state.phase == AgentSelectPhase.picking
                      ? Text(title, style: _titleStyle.copyWith(fontSize: 10))
                      : const SizedBox.shrink()),
          ),
        ),
      ),
    );
  }
}
