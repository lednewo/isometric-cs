import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:isometric_cs/common/styles/app_text_styles.dart';
import 'package:isometric_cs/domain/entities/match_progress.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:material_ui/material_ui.dart';

/// Placar compacto exibido sobre a cena (não recebe toque), no topo, no
/// meio. Altura fixa ([height]): o HUD do Flutter desce o cronômetro por ela
/// (`topBar` do `RoundHud`).
class MatchScoreBar extends StatelessWidget {
  const MatchScoreBar({required this.progress, super.key});

  /// Altura do placar em px lógicos (o `RoundHud` desce por ela).
  static const double height = 28;

  static const Color attackColor = Color(0xFFF0A040);
  static const Color defenseColor = Color(0xFF4AA8FF);

  final MatchProgress progress;

  static Color colorFor(TeamSide side) =>
      side == TeamSide.attack ? attackColor : defenseColor;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final side = progress.playerSide;
    final style = AppTextStyles.labelLarge.copyWith(
      color: Colors.white,
      fontSize: 15,
      height: 1,
    );
    return IgnorePointer(
      child: SizedBox(
        height: height,
        child: DecoratedBox(
          decoration: BoxDecoration(
            color: Colors.black.withValues(alpha: 0.55),
            borderRadius: BorderRadius.circular(10),
          ),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  '${l10n.matchScoreYou} ${progress.playerScore}',
                  style: style.copyWith(color: colorFor(side)),
                ),
                Text('  :  ', style: style),
                Text(
                  '${progress.enemyScore} ${l10n.matchScoreEnemy}',
                  style: style.copyWith(color: colorFor(side.opposite)),
                ),
                const SizedBox(width: AppSpacing.md),
                Text(
                  progress.isOvertime
                      ? '${l10n.matchRoundLabel(progress.currentRound)} · '
                            '${l10n.matchOvertimeLabel}'
                      : l10n.matchRoundLabel(progress.currentRound),
                  style: AppTextStyles.labelSmall.copyWith(
                    color: Colors.white70,
                  ),
                ),
                const SizedBox(width: AppSpacing.sm),
                Text(
                  side == TeamSide.attack
                      ? l10n.matchSideAttack
                      : l10n.matchSideDefense,
                  style: AppTextStyles.labelSmall.copyWith(
                    color: colorFor(side),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
