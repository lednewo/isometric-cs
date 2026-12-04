import 'dart:math' as math;

import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:isometric_cs/presentation/hud/content/hud_minimap.dart';
import 'package:isometric_cs/presentation/hud/view/round_hud.dart';
import 'package:isometric_cs/presentation/hud/view_model/minimap_cubit.dart';
import 'package:material_ui/material_ui.dart';

/// Minimapa no canto de cima à esquerda, por cima da cena. Não pega toques.
class RoundMinimap extends StatelessWidget {
  const RoundMinimap({required this.cubit, super.key});

  final MinimapCubit cubit;

  /// Diâmetros: normal e tela baixa (celular deitado).
  static const double fullSize = 160;
  static const double compactSize = 118;

  @override
  Widget build(BuildContext context) {
    return IgnorePointer(
      child: BlocBuilder<MinimapCubit, MinimapView>(
        bloc: cubit,
        builder: (context, view) {
          final map = view.map;
          final state = view.state;
          if (map == null || state == null) return const SizedBox.shrink();
          final media = MediaQuery.of(context);
          final compact = media.size.height <= RoundHud.compactHeight;
          return Align(
            alignment: Alignment.topLeft,
            child: Padding(
              padding: EdgeInsets.only(
                top: math.max<double>(8, media.padding.top),
                left: math.max<double>(10, media.padding.left),
              ),
              child: HudMinimap(
                key: const Key('minimap'),
                map: map,
                state: state,
                size: compact ? compactSize : fullSize,
              ),
            ),
          );
        },
      ),
    );
  }
}
