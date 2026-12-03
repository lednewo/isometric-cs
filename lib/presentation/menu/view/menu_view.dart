import 'dart:async';
import 'dart:math' as math;

import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:isometric_cs/common/styles/game_colors.dart';
import 'package:isometric_cs/common/widgets/feedback/app_dialog.dart';
import 'package:isometric_cs/common/widgets/feedback/app_pressable.dart';
import 'package:isometric_cs/config/inject/app_injector.dart';
import 'package:isometric_cs/config/routes/app_routes.dart';
import 'package:isometric_cs/domain/entities/game_mode.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/menu/view_model/menu_cubit.dart';
import 'package:isometric_cs/presentation/menu/view_model/menu_state.dart';
import 'package:material_ui/material_ui.dart';

/// Tela principal: escolha do modo de jogo e PLAY, que abre a seleção de
/// agentes. A partida sempre começa no ataque (6 rounds atacando, depois 6
/// defendendo). Mais opções (configurações, skins, loja, eventos) entram aqui.
class MenuView extends StatefulWidget {
  const MenuView({super.key});

  @override
  State<MenuView> createState() => _MenuViewState();
}

class _MenuViewState extends State<MenuView> {
  final MenuCubit _cubit = AppInjector.inject.get<MenuCubit>();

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
                    // Celular deitado: pouca altura, tudo mais enxuto e
                    // lado a lado para o JOGAR caber sem rolar.
                    final compact = constraints.maxHeight < 480;
                    final wide =
                        constraints.maxWidth >= 680 ||
                        (compact &&
                            constraints.maxWidth > constraints.maxHeight);
                    final options = _Options(
                      compact: compact,
                      state: state,
                      onSelectMode: _cubit.selectMode,
                      onPlay: () => _play(state),
                      onShowRules: _showRules,
                      onShowAgents: _showAgents,
                    );
                    final pad = compact ? AppSpacing.md : AppSpacing.xl;
                    return SingleChildScrollView(
                      padding: EdgeInsets.symmetric(
                        horizontal: AppSpacing.xl,
                        vertical: pad,
                      ),
                      child: ConstrainedBox(
                        constraints: BoxConstraints(
                          minHeight: math.max(
                            0,
                            constraints.maxHeight - pad * 2,
                          ),
                        ),
                        child: wide
                            ? Row(
                                children: [
                                  const Expanded(child: _Logo()),
                                  SizedBox(
                                    width: compact
                                        ? AppSpacing.lg
                                        : AppSpacing.xxl,
                                  ),
                                  SizedBox(
                                    width: math.min(
                                      340,
                                      constraints.maxWidth * 0.55,
                                    ),
                                    child: options,
                                  ),
                                ],
                              )
                            : Column(
                                mainAxisAlignment: MainAxisAlignment.center,
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  const _Logo(),
                                  const SizedBox(height: AppSpacing.xxl),
                                  options,
                                ],
                              ),
                      ),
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

  @override
  void dispose() {
    unawaited(_cubit.close());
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

/// Faixas diagonais discretas no fundo, como na tela de seleção.
class _Backdrop extends StatelessWidget {
  const _Backdrop();

  @override
  Widget build(BuildContext context) {
    return IgnorePointer(
      child: Stack(
        children: [
          Positioned(
            left: -120,
            right: -120,
            top: 70,
            child: Transform.rotate(
              angle: -0.18,
              child: Container(
                height: 120,
                color: GameColors.accent.withValues(alpha: 0.06),
              ),
            ),
          ),
          Positioned(
            left: -120,
            right: -120,
            bottom: 40,
            child: Transform.rotate(
              angle: -0.18,
              child: Container(
                height: 2,
                color: GameColors.teal.withValues(alpha: 0.25),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _Logo extends StatelessWidget {
  const _Logo();

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(width: 56, height: 4, color: GameColors.accent),
        const SizedBox(height: AppSpacing.md),
        // Encolhe em vez de quebrar a linha (celular deitado estreito).
        FittedBox(
          fit: BoxFit.scaleDown,
          alignment: Alignment.centerLeft,
          child: Text(
            l10n.menuTitle.toUpperCase(),
            style: _gameText(44, weight: FontWeight.w700, spacing: 4),
          ),
        ),
        const SizedBox(height: AppSpacing.sm),
        Text(
          l10n.menuSubtitle.toUpperCase(),
          style: _gameText(13, color: GameColors.muted, spacing: 3),
        ),
      ],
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
    final gap = compact ? AppSpacing.xs + AppSpacing.xxs : AppSpacing.sm;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: [
        _Label(l10n.menuModeLabel),
        SizedBox(height: gap),
        _ModeCard(
          compact: compact,
          title: l10n.menuModeOfflineBots,
          description: l10n.menuModeOfflineBotsDescription,
          icon: Icons.smart_toy_outlined,
          selected: state.mode == GameMode.offlineBots,
          onTap: () => onSelectMode(GameMode.offlineBots),
        ),
        SizedBox(height: gap),
        _ModeCard(
          compact: compact,
          title: l10n.menuModeTraining,
          description: l10n.menuModeTrainingDescription,
          icon: Icons.gps_fixed,
          selected: state.mode == GameMode.trainingRange,
          onTap: () => onSelectMode(GameMode.trainingRange),
        ),
        SizedBox(height: compact ? AppSpacing.md : AppSpacing.xl),
        _PlayButton(
          height: compact ? 52 : 64,
          label: l10n.menuPlayButton,
          enabled: canPlay,
          onTap: onPlay,
        ),
        SizedBox(height: gap),
        SizedBox(
          height: 18,
          child: canPlay
              ? null
              : Text(
                  l10n.menuSelectModeHint,
                  textAlign: TextAlign.center,
                  style: _gameText(12, color: GameColors.muted, spacing: 1),
                ),
        ),
        Wrap(
          alignment: WrapAlignment.center,
          spacing: AppSpacing.xs,
          children: [
            _LinkButton(
              compact: compact,
              icon: Icons.groups_outlined,
              label: l10n.menuAgentsButton,
              onPressed: onShowAgents,
            ),
            _LinkButton(
              compact: compact,
              icon: Icons.help_outline,
              label: l10n.menuHowToPlay,
              onPressed: onShowRules,
            ),
          ],
        ),
      ],
    );
  }
}

/// Botão de texto discreto do menu (AGENTES, COMO JOGAR).
class _LinkButton extends StatelessWidget {
  const _LinkButton({
    required this.compact,
    required this.icon,
    required this.label,
    required this.onPressed,
  });

  final bool compact;
  final IconData icon;
  final String label;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return TextButton.icon(
      onPressed: onPressed,
      style: TextButton.styleFrom(
        foregroundColor: GameColors.muted,
        visualDensity: compact ? VisualDensity.compact : VisualDensity.standard,
      ),
      icon: Icon(icon, size: 18),
      label: Text(
        label.toUpperCase(),
        style: _gameText(12, color: GameColors.muted),
      ),
    );
  }
}

class _Label extends StatelessWidget {
  const _Label(this.text);

  final String text;

  @override
  Widget build(BuildContext context) {
    return Text(
      text.toUpperCase(),
      style: _gameText(12, color: GameColors.muted, spacing: 3),
    );
  }
}

class _ModeCard extends StatelessWidget {
  const _ModeCard({
    required this.compact,
    required this.title,
    required this.description,
    required this.icon,
    required this.selected,
    required this.onTap,
  });

  final String title;
  final String description;
  final IconData icon;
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
          padding: EdgeInsets.all(compact ? AppSpacing.md : AppSpacing.lg),
          decoration: BoxDecoration(
            color: selected ? GameColors.accentDark : GameColors.panel,
            border: Border.all(
              color: selected ? GameColors.accent : GameColors.line,
              width: selected ? 2 : 1,
            ),
          ),
          child: Row(
            children: [
              Container(
                width: 44,
                height: 44,
                color: GameColors.background,
                alignment: Alignment.center,
                child: Icon(icon, color: GameColors.teal),
              ),
              const SizedBox(width: AppSpacing.md),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: _gameText(18, weight: FontWeight.w700),
                    ),
                    const SizedBox(height: AppSpacing.xs),
                    Text(
                      description,
                      style: _gameText(
                        12,
                        color: GameColors.muted,
                        spacing: 0.5,
                      ),
                    ),
                  ],
                ),
              ),
              if (selected)
                const Icon(Icons.check_circle, color: GameColors.accent),
            ],
          ),
        ),
      ),
    );
  }
}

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
    return AppPressable(
      onTap: enabled ? onTap : null,
      enabled: enabled,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 160),
        height: height,
        alignment: Alignment.center,
        decoration: ShapeDecoration(
          color: enabled ? GameColors.accent : GameColors.panel,
          shape: const BeveledRectangleBorder(
            borderRadius: BorderRadius.only(
              topLeft: Radius.circular(16),
              bottomRight: Radius.circular(16),
            ),
          ),
        ),
        child: Text(
          label.toUpperCase(),
          style: _gameText(
            24,
            weight: FontWeight.w700,
            spacing: 8,
            color: enabled ? GameColors.background : GameColors.muted,
          ),
        ),
      ),
    );
  }
}
