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
/// agentes. Mais opções (configurações, skins, loja, eventos) entram aqui.
class MenuView extends StatefulWidget {
  const MenuView({super.key});

  @override
  State<MenuView> createState() => _MenuViewState();
}

class _MenuViewState extends State<MenuView> {
  final MenuCubit _cubit = AppInjector.inject.get<MenuCubit>();

  void _play(MenuState state) {
    if (state.mode == null) return;
    unawaited(
      context.push(
        Uri(
          path: AppRoutes.agentSelect,
          queryParameters: {'side': state.startingSide.wireName},
        ).toString(),
      ),
    );
  }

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
                    final wide = constraints.maxWidth >= 680;
                    final options = _Options(
                      state: state,
                      onSelectMode: _cubit.selectMode,
                      onSelectSide: _cubit.selectSide,
                      onPlay: () => _play(state),
                      onShowRules: _showRules,
                    );
                    return SingleChildScrollView(
                      padding: const EdgeInsets.all(AppSpacing.xl),
                      child: ConstrainedBox(
                        constraints: BoxConstraints(
                          minHeight: math.max(
                            0,
                            constraints.maxHeight - AppSpacing.xxxl,
                          ),
                        ),
                        child: wide
                            ? Row(
                                children: [
                                  const Expanded(child: _Logo()),
                                  const SizedBox(width: AppSpacing.xxl),
                                  SizedBox(width: 340, child: options),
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
        Text(
          l10n.menuTitle.toUpperCase(),
          style: _gameText(44, weight: FontWeight.w700, spacing: 4),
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
    required this.onSelectSide,
    required this.onPlay,
    required this.onShowRules,
  });

  final MenuState state;
  final ValueChanged<GameMode> onSelectMode;
  final ValueChanged<TeamSide> onSelectSide;
  final VoidCallback onPlay;
  final VoidCallback onShowRules;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final canPlay = state.mode != null;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: [
        _Label(l10n.menuModeLabel),
        const SizedBox(height: AppSpacing.sm),
        _ModeCard(
          title: l10n.menuModeOfflineBots,
          description: l10n.menuModeOfflineBotsDescription,
          selected: state.mode == GameMode.offlineBots,
          onTap: () => onSelectMode(GameMode.offlineBots),
        ),
        const SizedBox(height: AppSpacing.lg),
        _Label(l10n.menuSideLabel),
        const SizedBox(height: AppSpacing.sm),
        Row(
          children: [
            Expanded(
              child: _Chip(
                label: l10n.menuSideAttack,
                selected: state.startingSide == TeamSide.attack,
                onTap: () => onSelectSide(TeamSide.attack),
              ),
            ),
            const SizedBox(width: AppSpacing.sm),
            Expanded(
              child: _Chip(
                label: l10n.menuSideDefense,
                selected: state.startingSide == TeamSide.defense,
                onTap: () => onSelectSide(TeamSide.defense),
              ),
            ),
          ],
        ),
        const SizedBox(height: AppSpacing.xl),
        _PlayButton(
          label: l10n.menuPlayButton,
          enabled: canPlay,
          onTap: onPlay,
        ),
        const SizedBox(height: AppSpacing.sm),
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
        Center(
          child: TextButton.icon(
            onPressed: onShowRules,
            style: TextButton.styleFrom(foregroundColor: GameColors.muted),
            icon: const Icon(Icons.help_outline, size: 18),
            label: Text(
              l10n.menuHowToPlay.toUpperCase(),
              style: _gameText(12, color: GameColors.muted),
            ),
          ),
        ),
      ],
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
    required this.title,
    required this.description,
    required this.selected,
    required this.onTap,
  });

  final String title;
  final String description;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      selected: selected,
      child: AppPressable(
        onTap: onTap,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 160),
          padding: const EdgeInsets.all(AppSpacing.lg),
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
                child: const Icon(
                  Icons.smart_toy_outlined,
                  color: GameColors.teal,
                ),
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

class _Chip extends StatelessWidget {
  const _Chip({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      selected: selected,
      child: AppPressable(
        onTap: onTap,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 160),
          height: 44,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: selected ? GameColors.accentDark : GameColors.panel,
            border: Border.all(
              color: selected ? GameColors.accent : GameColors.line,
            ),
          ),
          child: Text(
            label.toUpperCase(),
            style: _gameText(
              14,
              color: selected ? GameColors.accent : GameColors.muted,
            ),
          ),
        ),
      ),
    );
  }
}

class _PlayButton extends StatelessWidget {
  const _PlayButton({
    required this.label,
    required this.enabled,
    required this.onTap,
  });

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
        height: 64,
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
