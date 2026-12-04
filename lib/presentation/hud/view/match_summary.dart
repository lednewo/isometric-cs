import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:isometric_cs/presentation/hud/content/hud_summary.dart';
import 'package:isometric_cs/presentation/hud/view_model/hud_cubit.dart';
import 'package:isometric_cs/presentation/hud/view_model/hud_view_state.dart';
import 'package:material_ui/material_ui.dart';

/// Placar final da partida (por cima da cena parada no último round),
/// montado com o último `scoreState` da cena. Sem placar ainda, não mostra
/// nada.
class MatchSummary extends StatelessWidget {
  const MatchSummary({
    required this.cubit,
    required this.playerWon,
    required this.playerScore,
    required this.enemyScore,
    super.key,
  });

  final HudCubit cubit;
  final bool playerWon;
  final int playerScore;
  final int enemyScore;

  @override
  Widget build(BuildContext context) {
    return BlocBuilder<HudCubit, HudViewState>(
      bloc: cubit,
      buildWhen: (a, b) => a.score != b.score,
      builder: (context, view) {
        final score = view.score;
        if (score == null || score.training) return const SizedBox.shrink();
        return HudMatchSummary(
          score: score,
          playerWon: playerWon,
          playerScore: playerScore,
          enemyScore: enemyScore,
        );
      },
    );
  }
}
