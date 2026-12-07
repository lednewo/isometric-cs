import 'dart:async';
import 'dart:math' as math;

import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:isometric_cs/common/styles/game_colors.dart';
import 'package:isometric_cs/common/widgets/decoration/iso_grid_backdrop.dart';
import 'package:isometric_cs/common/widgets/feedback/app_dialog.dart';
import 'package:isometric_cs/common/widgets/feedback/app_pressable.dart';
import 'package:isometric_cs/config/inject/app_injector.dart';
import 'package:isometric_cs/config/routes/app_routes.dart';
import 'package:isometric_cs/domain/entities/game_mode.dart';
import 'package:isometric_cs/domain/entities/menu_tab.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/friends/view_model/friends_cubit.dart';
import 'package:isometric_cs/presentation/friends/view_model/friends_state.dart';
import 'package:isometric_cs/presentation/menu/content/featured_hero.dart';
import 'package:isometric_cs/presentation/menu/content/friends_panel.dart';
import 'package:isometric_cs/presentation/menu/content/menu_top_bar.dart';
import 'package:isometric_cs/presentation/menu/content/multiplayer_panel.dart';
import 'package:isometric_cs/presentation/menu/content/settings_panel.dart';
import 'package:isometric_cs/presentation/menu/view_model/menu_cubit.dart';
import 'package:isometric_cs/presentation/menu/view_model/menu_state.dart';
import 'package:isometric_cs/presentation/room/view_model/room_cubit.dart';
import 'package:material_ui/material_ui.dart';

/// Tela principal, com três abas no topo:
/// - INÍCIO: o Faísca em destaque (modelo do jogo), o modo de jogo e o PLAY,
///   que abre a seleção de agentes;
/// - MULTIPLAYER: PROCURAR JOGO (em breve) e SALA PERSONALIZADA;
/// - AMIGOS: o ID do jogador, solicitações e a lista de amigos.
class MenuView extends StatefulWidget {
  const MenuView({super.key});

  @override
  State<MenuView> createState() => _MenuViewState();
}

class _MenuViewState extends State<MenuView> {
  final MenuCubit _cubit = AppInjector.inject.get<MenuCubit>();
  final FriendsCubit _friends = AppInjector.inject.get<FriendsCubit>();
  final RoomCubit _room = AppInjector.inject.get<RoomCubit>();

  @override
  void initState() {
    super.initState();
    unawaited(_friends.load());
  }

  /// INICIAR PARTIDA da sala: até o online, contra bots. O lado do começo
  /// é sorteado na seleção (depois da votação do mapa).
  void _startRoom() {
    unawaited(
      context.push(
        Uri(
          path: AppRoutes.agentSelect,
          queryParameters: {'mode': GameMode.customRoom.wireName},
        ).toString(),
      ),
    );
  }

  void _play(MenuState state) {
    final mode = state.mode;
    if (mode == null) return;
    unawaited(
      context.push(
        Uri(
          path: AppRoutes.agentSelect,
          queryParameters: {
            'side': TeamSide.attack.wireName,
            'mode': mode.wireName,
          },
        ).toString(),
      ),
    );
  }

  void _showAgents() => unawaited(context.push(AppRoutes.agents));

  void _showRules() {
    final l10n = context.l10n;
    final rules = [
      l10n.menuRuleAttack,
      l10n.menuRuleDefense,
      l10n.menuRuleElimination,
      l10n.menuRuleScore,
      l10n.menuControls,
    ];
    unawaited(
      AppDialog.showInfo(
        context,
        title: l10n.menuRulesTitle,
        buttonLabel: l10n.menuRulesClose,
        message: rules.map((rule) => '• $rule').join('\n\n'),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: GameColors.background,
      body: Stack(
        fit: StackFit.expand,
        children: [
          const _Backdrop(),
          SafeArea(
            child: BlocBuilder<MenuCubit, MenuState>(
              bloc: _cubit,
              builder: (context, state) {
                return LayoutBuilder(
                  builder: (context, constraints) {
                    // Celular deitado: pouca altura, tudo mais enxuto.
                    final compact = constraints.maxHeight < 480;
                    return Column(
                      children: [
                        Padding(
                          padding: EdgeInsets.fromLTRB(
                            AppSpacing.lg,
                            compact ? AppSpacing.xs : AppSpacing.sm,
                            AppSpacing.lg,
                            0,
                          ),
                          child: BlocBuilder<FriendsCubit, FriendsState>(
                            bloc: _friends,
                            builder: (context, friends) => MenuTopBar(
                              tab: state.tab,
                              onSelect: _cubit.selectTab,
                              me: friends.me,
                              avatar: friends.avatar,
                              incoming: friends.incoming.length,
                              compact: compact,
                            ),
                          ),
                        ),
                        Expanded(
                          child: switch (state.tab) {
                            MenuTab.play => _playTab(state, compact),
                            MenuTab.multiplayer => _scrollPage(
                              compact,
                              MultiplayerPanel(
                                room: _room,
                                friends: _friends,
                                onStart: _startRoom,
                              ),
                            ),
                            MenuTab.friends => _scrollPage(
                              compact,
                              FriendsPanel(cubit: _friends),
                            ),
                            MenuTab.settings => _scrollPage(
                              compact,
                              SettingsPanel(cubit: _friends),
                            ),
                          },
                        ),
                      ],
                    );
                  },
                );
              },
            ),
          ),
        ],
      ),
    );
  }

  /// Página com rolagem e largura máxima (MULTIPLAYER e AMIGOS).
  Widget _scrollPage(bool compact, Widget child) {
    return SingleChildScrollView(
      padding: EdgeInsets.symmetric(
        horizontal: AppSpacing.xl,
        vertical: compact ? AppSpacing.md : AppSpacing.xl,
      ),
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 1100),
          child: child,
        ),
      ),
    );
  }

  /// INÍCIO: o Faísca e as opções (lado a lado; em pé, um embaixo do
  /// outro).
  Widget _playTab(MenuState state, bool compact) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final wide =
            constraints.maxWidth >= 680 ||
            (compact && constraints.maxWidth > constraints.maxHeight);
        final options = _Options(
          compact: compact,
          state: state,
          onSelectMode: _cubit.selectMode,
          onPlay: () => _play(state),
          onShowRules: _showRules,
          onShowAgents: _showAgents,
        );
        final pad = compact ? AppSpacing.sm : AppSpacing.xl;
        final heroHeight = wide
            ? math.max(160, constraints.maxHeight - pad * 2)
            : math.max(220, constraints.maxHeight * 0.42);
        return SingleChildScrollView(
          padding: EdgeInsets.symmetric(
            horizontal: AppSpacing.xl,
            vertical: pad,
          ),
          child: ConstrainedBox(
            constraints: BoxConstraints(
              minHeight: math.max(0, constraints.maxHeight - pad * 2),
            ),
            child: wide
                ? Row(
                    children: [
                      Expanded(
                        child: FeaturedHero(height: heroHeight.toDouble()),
                      ),
                      SizedBox(
                        width: compact ? AppSpacing.lg : AppSpacing.xxl,
                      ),
                      SizedBox(
                        width: math.min(340, constraints.maxWidth * 0.5),
                        child: options,
                      ),
                    ],
                  )
                : Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      FeaturedHero(height: heroHeight.toDouble()),
                      const SizedBox(height: AppSpacing.xl),
                      options,
                    ],
                  ),
          ),
        );
      },
    );
  }

  @override
  void dispose() {
    unawaited(_cubit.close());
    unawaited(_friends.close());
    unawaited(_room.close());
    super.dispose();
  }
}

TextStyle _gameText(
  double size, {
  FontWeight weight = FontWeight.w600,
  Color color = GameColors.text,
  double spacing = 2,
}) => TextStyle(
  fontFamily: GameColors.font,
  fontSize: size,
  fontWeight: weight,
  color: color,
  letterSpacing: spacing,
  height: 1.1,
);

/// Fundo: a miniatura de um mapa de verdade, bem escura, atrás do título,
/// e a grade isométrica do jogo sumindo para a esquerda.
class _Backdrop extends StatelessWidget {
  const _Backdrop();

  @override
  Widget build(BuildContext context) {
    return IgnorePointer(
      child: Stack(
        fit: StackFit.expand,
        children: [
          ShaderMask(
            blendMode: BlendMode.dstIn,
            shaderCallback: (rect) => const LinearGradient(
              colors: [Color(0x55000000), Color(0x00000000)],
              stops: [0.2, 0.75],
            ).createShader(rect),
            child: Image.asset(
              'assets/images/maps/map_porto.png',
              fit: BoxFit.cover,
              alignment: Alignment.centerLeft,
              color: GameColors.background.withValues(alpha: 0.35),
              colorBlendMode: BlendMode.darken,
            ),
          ),
          const IsoGridBackdrop(opacity: 0.045),
          // Escurece embaixo para o rodapé ler bem.
          const DecoratedBox(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [Color(0x00000000), Color(0xCC0B0D10)],
                stops: [0.55, 1],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _Options extends StatelessWidget {
  const _Options({
    required this.state,
    required this.onSelectMode,
    required this.onPlay,
    required this.onShowRules,
    required this.onShowAgents,
    required this.compact,
  });

  final MenuState state;
  final ValueChanged<GameMode> onSelectMode;
  final VoidCallback onPlay;
  final VoidCallback onShowRules;

  /// AGENTES: a galeria com os agentes e as habilidades de cada um.
  final VoidCallback onShowAgents;

  /// Tela baixa (celular deitado): espaçamentos e alturas menores.
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final canPlay = state.mode != null;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(
          l10n.menuModeLabel.toUpperCase(),
          style: _gameText(10, color: GameColors.faint, spacing: 2.6),
        ),
        SizedBox(height: compact ? AppSpacing.xs : AppSpacing.sm),
        _ModeRow(
          compact: compact,
          index: '01',
          title: l10n.menuModeOfflineBots,
          description: l10n.menuModeOfflineBotsDescription,
          selected: state.mode == GameMode.offlineBots,
          onTap: () => onSelectMode(GameMode.offlineBots),
        ),
        const SizedBox(height: AppSpacing.xxs),
        _ModeRow(
          compact: compact,
          index: '02',
          title: l10n.menuModeTraining,
          description: l10n.menuModeTrainingDescription,
          selected: state.mode == GameMode.trainingRange,
          onTap: () => onSelectMode(GameMode.trainingRange),
        ),
        SizedBox(height: compact ? AppSpacing.md : AppSpacing.lg),
        _PlayButton(
          height: compact ? 50 : 60,
          label: l10n.menuPlayButton,
          enabled: canPlay,
          onTap: onPlay,
        ),
        SizedBox(
          height: compact ? 20 : 26,
          child: Center(
            child: canPlay
                ? null
                : Text(
                    l10n.menuSelectModeHint,
                    textAlign: TextAlign.center,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: _gameText(10, color: GameColors.faint, spacing: 0.6),
                  ),
          ),
        ),
        Row(
          children: [
            Expanded(
              child: _LinkButton(
                label: l10n.menuAgentsButton,
                onPressed: onShowAgents,
              ),
            ),
            Container(width: 1, height: 14, color: GameColors.line),
            Expanded(
              child: _LinkButton(
                label: l10n.menuHowToPlay,
                onPressed: onShowRules,
              ),
            ),
          ],
        ),
      ],
    );
  }
}

/// Botão de texto discreto do menu (AGENTES, COMO JOGAR).
class _LinkButton extends StatelessWidget {
  const _LinkButton({required this.label, required this.onPressed});

  final String label;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return AppPressable(
      onTap: onPressed,
      child: Container(
        height: 36,
        alignment: Alignment.center,
        child: Text(
          label.toUpperCase(),
          style: _gameText(11, color: GameColors.muted),
        ),
      ),
    );
  }
}

/// Um modo de jogo: número, nome e descrição; o marcado ganha a barra
/// laranja à esquerda.
class _ModeRow extends StatelessWidget {
  const _ModeRow({
    required this.compact,
    required this.index,
    required this.title,
    required this.description,
    required this.selected,
    required this.onTap,
  });

  final String index;
  final String title;
  final String description;
  final bool selected;
  final VoidCallback onTap;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      selected: selected,
      child: AppPressable(
        onTap: onTap,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 160),
          padding: EdgeInsets.fromLTRB(
            AppSpacing.md,
            compact ? AppSpacing.sm + 1 : AppSpacing.md,
            AppSpacing.md,
            compact ? AppSpacing.sm + 1 : AppSpacing.md,
          ),
          decoration: BoxDecoration(
            color: selected
                ? Color.alphaBlend(
                    GameColors.accent.withValues(alpha: 0.10),
                    GameColors.panel,
                  )
                : GameColors.panel.withValues(alpha: 0.75),
            border: Border(
              left: BorderSide(
                color: selected ? GameColors.accent : GameColors.line,
                width: 3,
              ),
            ),
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SizedBox(
                width: 26,
                child: Text(
                  index,
                  style: _gameText(
                    12,
                    weight: FontWeight.w700,
                    spacing: 0.5,
                    color: selected ? GameColors.accent : GameColors.faint,
                  ),
                ),
              ),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: _gameText(
                        compact ? 16 : 18,
                        weight: FontWeight.w700,
                        spacing: 0.6,
                        color: selected ? GameColors.text : GameColors.body,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      description,
                      style: const TextStyle(
                        fontSize: 11,
                        height: 1.3,
                        color: GameColors.muted,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// JOGAR: bloco laranja com cantos cortados e a seta; sem modo, só o
/// contorno.
class _PlayButton extends StatelessWidget {
  const _PlayButton({
    required this.height,
    required this.label,
    required this.enabled,
    required this.onTap,
  });

  final double height;
  final String label;
  final bool enabled;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final fg = enabled ? GameColors.background : GameColors.faint;
    return AppPressable(
      onTap: enabled ? onTap : null,
      enabled: enabled,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 160),
        height: height,
        padding: const EdgeInsets.symmetric(horizontal: AppSpacing.lg),
        decoration: ShapeDecoration(
          color: enabled ? GameColors.accent : Colors.transparent,
          shape: BeveledRectangleBorder(
            side: enabled
                ? BorderSide.none
                : const BorderSide(color: GameColors.line),
            borderRadius: const BorderRadius.only(
              topRight: Radius.circular(14),
              bottomLeft: Radius.circular(14),
            ),
          ),
        ),
        child: Row(
          children: [
            Expanded(
              child: Text(
                label.toUpperCase(),
                style: _gameText(
                  24,
                  weight: FontWeight.w700,
                  spacing: 5,
                  color: fg,
                ),
              ),
            ),
            Icon(Icons.arrow_forward, color: fg, size: 22),
          ],
        ),
      ),
    );
  }
}
