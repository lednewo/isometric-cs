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
import 'package:isometric_cs/domain/entities/game_mode.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/agent_select/view_model/agent_select_cubit.dart';
import 'package:isometric_cs/presentation/agent_select/view_model/agent_select_state.dart';
import 'package:material_ui/material_ui.dart';
import 'package:webview_flutter/webview_flutter.dart';

/// Seleção de agentes (modo OFFLINE BOTS): a tela animada roda na WebView
/// (`assets/webview/selecao.html`) e avisa pelo canal `AppBridge`.
///
/// Contrato da página (JS → Flutter):
///
/// | Nome          | Payload          |
/// |---------------|------------------|
/// | `ready`       | —                |
/// | `agentLocked` | `{agent, map?}`  |
///
/// `agent` é o `wireName` de [AgentKind]. Os bots ficam com os outros quatro
/// agentes (decidido em `assets/webview/domain/`). Na partida, a página mostra a escolha
/// do mapa depois do time e manda `map` ([GameMap]); no treino não há mapa.
///
/// Com [browseOnly] (botão AGENTES do menu) é só a galeria: a página não
/// tem cronômetro nem TRAVAR (`setMode('agents')`) e a tela só volta ao
/// menu.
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
  /// = `background` do `assets/webview/styles/selecao.css` (sem flash na abertura).
  static const Color _background = Color(0xFF07090C);

  final AgentSelectCubit _cubit = AppInjector.inject.get<AgentSelectCubit>();
  late final WebViewController _web;

  /// A partida já ajusta a orientação; não desfazer ao sair para ela.
  bool _openingMatch = false;

  @override
  void initState() {
    super.initState();
    _web = WebViewController();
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
      await _web.loadFlutterAsset('assets/webview/selecao.html');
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
        unawaited(_applyMode());
        _cubit.setWebReady();
      case 'agentLocked':
        // Na galeria não há partida para abrir.
        if (!widget.browseOnly) {
          _cubit.lockAgent(payload['agent'], payload['map']);
        }
    }
  }

  /// Galeria (AGENTES) ou Estande de Treino: outro cabeçalho na página.
  Future<void> _applyMode() async {
    final String pageMode;
    if (widget.browseOnly) {
      pageMode = 'agents';
    } else if (widget.mode == GameMode.trainingRange) {
      pageMode = 'training';
    } else {
      return;
    }
    try {
      await _web.runJavaScript("window.setMode?.('$pageMode');");
    } on PlatformException {
      // Sem o cabeçalho do treino a seleção continua funcionando.
    }
  }

  void _openMatch(AgentKind agent, GameMap? map) {
    _openingMatch = true;
    final training = widget.mode == GameMode.trainingRange;
    // pushReplacement não devolve Future nesta versão do go_router.
    context.pushReplacement(
      Uri(
        path: training ? AppRoutes.training : AppRoutes.match,
        queryParameters: {
          if (!training) 'side': widget.startingSide.wireName,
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
      body: BlocConsumer<AgentSelectCubit, AgentSelectState>(
        bloc: _cubit,
        listenWhen: (previous, current) =>
            previous.lockedAgent != current.lockedAgent,
        listener: (context, state) {
          final agent = state.lockedAgent;
          if (agent != null) _openMatch(agent, state.lockedMap);
        },
        builder: (context, state) {
          return Stack(
            fit: StackFit.expand,
            children: [
              WebViewWidget(controller: _web),
              if (state.lockedAgent == null)
                SafeArea(
                  child: Align(
                    alignment: Alignment.topLeft,
                    child: Padding(
                      padding: const EdgeInsets.all(AppSpacing.xs),
                      child: IconButton(
                        tooltip: l10n.agentSelectBackTooltip,
                        onPressed: () => context.pop(),
                        color: Colors.white,
                        icon: const Icon(Icons.arrow_back),
                      ),
                    ),
                  ),
                ),
              if (state.webStatus == AgentSelectWebStatus.loading)
                ColoredBox(
                  color: _background,
                  child: AppLoadingIndicator(message: l10n.loadingMessage),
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
