import 'dart:async';

import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:isometric_cs/common/styles/app_text_styles.dart';
import 'package:isometric_cs/common/widgets/buttons/app_button.dart';
import 'package:isometric_cs/common/widgets/inputs/app_segmented_control.dart';
import 'package:isometric_cs/common/widgets/layout/app_card.dart';
import 'package:isometric_cs/config/inject/app_injector.dart';
import 'package:isometric_cs/config/routes/app_routes.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/menu/view_model/menu_cubit.dart';
import 'package:isometric_cs/presentation/menu/view_model/menu_state.dart';
import 'package:material_ui/material_ui.dart';

class MenuView extends StatefulWidget {
  const MenuView({super.key});

  @override
  State<MenuView> createState() => _MenuViewState();
}

class _MenuViewState extends State<MenuView> {
  final MenuCubit _cubit = AppInjector.inject.get<MenuCubit>();

  void _play(TeamSide side) {
    unawaited(
      context.push(
        Uri(
          path: AppRoutes.match,
          queryParameters: {'side': side.wireName},
        ).toString(),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final theme = Theme.of(context);
    final rules = [
      l10n.menuRuleAttack,
      l10n.menuRuleDefense,
      l10n.menuRuleElimination,
      l10n.menuRuleScore,
      l10n.menuControls,
    ];

    return Scaffold(
      body: SafeArea(
        child: BlocBuilder<MenuCubit, MenuState>(
          bloc: _cubit,
          builder: (context, state) {
            return Center(
              child: SingleChildScrollView(
                padding: const EdgeInsets.all(AppSpacing.xl),
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 520),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(
                        l10n.menuTitle,
                        textAlign: TextAlign.center,
                        style: AppTextStyles.displayLarge.copyWith(
                          color: theme.colorScheme.primary,
                        ),
                      ),
                      const SizedBox(height: AppSpacing.xs),
                      Text(
                        l10n.menuSubtitle,
                        textAlign: TextAlign.center,
                        style: AppTextStyles.bodyLarge,
                      ),
                      const SizedBox(height: AppSpacing.xl),
                      AppCard(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              l10n.menuRulesTitle,
                              style: AppTextStyles.titleMedium,
                            ),
                            const SizedBox(height: AppSpacing.sm),
                            for (final rule in rules)
                              Padding(
                                padding: const EdgeInsets.only(
                                  bottom: AppSpacing.xs,
                                ),
                                child: Text(
                                  '• $rule',
                                  style: AppTextStyles.bodyMedium,
                                ),
                              ),
                          ],
                        ),
                      ),
                      const SizedBox(height: AppSpacing.xl),
                      Text(l10n.menuSideLabel, style: AppTextStyles.labelLarge),
                      const SizedBox(height: AppSpacing.sm),
                      AppSegmentedControl(
                        segments: [l10n.menuSideAttack, l10n.menuSideDefense],
                        selectedIndex: state.startingSide == TeamSide.attack
                            ? 0
                            : 1,
                        onChanged: (index) => _cubit.selectSide(
                          index == 0 ? TeamSide.attack : TeamSide.defense,
                        ),
                      ),
                      const SizedBox(height: AppSpacing.xl),
                      AppButton(
                        label: l10n.menuPlayButton,
                        icon: Icons.play_arrow,
                        onPressed: () => _play(state.startingSide),
                      ),
                    ],
                  ),
                ),
              ),
            );
          },
        ),
      ),
    );
  }

  @override
  void dispose() {
    unawaited(_cubit.close());
    super.dispose();
  }
}
