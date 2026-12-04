import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:isometric_cs/domain/entities/world_label.dart';
import 'package:isometric_cs/presentation/hud/content/hud_effects.dart';
import 'package:isometric_cs/presentation/hud/content/hud_world_labels.dart';
import 'package:isometric_cs/presentation/hud/view_model/hud_cubit.dart';
import 'package:isometric_cs/presentation/hud/view_model/hud_view_state.dart';
import 'package:isometric_cs/presentation/hud/view_model/world_labels_cubit.dart';
import 'package:material_ui/material_ui.dart';

/// Efeitos de tela por cima da cena, por baixo do resto do HUD: clarão do
/// cego, borda de gelo e borda de choque. Ligados pelo `hudState.effects`.
/// Não pegam toques.
class RoundEffects extends StatelessWidget {
  const RoundEffects({required this.cubit, super.key});

  final HudCubit cubit;

  @override
  Widget build(BuildContext context) {
    return IgnorePointer(
      child: BlocBuilder<HudCubit, HudViewState>(
        bloc: cubit,
        buildWhen: (a, b) => a.hud?.effects != b.hud?.effects,
        builder: (context, view) {
          final effects = view.hud?.effects;
          if (effects == null) return const SizedBox.shrink();
          return Stack(
            fit: StackFit.expand,
            children: [
              HudFrostEdge(on: effects.frost),
              HudShockEdge(on: effects.shock),
              HudBlindFlash(amount: effects.blind),
            ],
          );
        },
      ),
    );
  }
}

/// Números de dano e contagem do Pacificador, nos pontos que a cena
/// projetou na tela. Não pegam toques.
class RoundWorldLabels extends StatelessWidget {
  const RoundWorldLabels({required this.cubit, super.key});

  final WorldLabelsCubit cubit;

  @override
  Widget build(BuildContext context) {
    return IgnorePointer(
      child: BlocBuilder<WorldLabelsCubit, List<WorldLabel>>(
        bloc: cubit,
        builder: (context, labels) {
          if (labels.isEmpty) return const SizedBox.shrink();
          return LayoutBuilder(
            builder: (context, constraints) => Stack(
              children: [
                for (final label in labels)
                  Positioned(
                    key: ValueKey(label.id),
                    left: label.x * constraints.maxWidth,
                    top: label.y * constraints.maxHeight,
                    // O ponto é o centro do texto.
                    child: FractionalTranslation(
                      translation: const Offset(-0.5, -0.5),
                      child: HudWorldLabel(label: label),
                    ),
                  ),
              ],
            ),
          );
        },
      ),
    );
  }
}
