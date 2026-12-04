import 'dart:math' as math;

import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/hud/content/hud_ability_bar.dart';
import 'package:isometric_cs/presentation/hud/content/hud_panels.dart';
import 'package:isometric_cs/presentation/hud/content/hud_texts.dart';
import 'package:isometric_cs/presentation/hud/view_model/hud_cubit.dart';
import 'package:isometric_cs/presentation/hud/view_model/hud_view_state.dart';
import 'package:material_ui/material_ui.dart';

/// HUD do round em Flutter, por cima da cena (partida e Estande de Treino).
///
/// Mostra o que a cena manda (`hudState`/`hudEvent`): cronômetro, vivos,
/// objetivo, feed de abates, texto e faixa do meio, vida/colete/arma,
/// créditos e munição. Não pega toques: os controles da cena continuam
/// recebendo os dedos por baixo.
class RoundHud extends StatelessWidget {
  const RoundHud({required this.cubit, this.topBar = 0, super.key});

  final HudCubit cubit;

  /// Altura que o Flutter já ocupa no topo, no meio (placar da partida,
  /// botão Sair do treino): o cronômetro e o objetivo descem por ela.
  final double topBar;

  /// Tela baixa (celular deitado): tudo um pouco menor.
  static const double compactHeight = 430;

  @override
  Widget build(BuildContext context) {
    return IgnorePointer(
      child: BlocBuilder<HudCubit, HudViewState>(
        bloc: cubit,
        builder: (context, view) {
          final hud = view.hud;
          if (hud == null) return const SizedBox.shrink();
          final media = MediaQuery.of(context);
          final pad = media.padding;
          final compact = media.size.height <= compactHeight;
          final top = math.max<double>(8, pad.top) + topBar;
          final left = math.max(14, pad.left).toDouble();
          final right = math.max(14, pad.right).toDouble();
          final bottom = math.max(12, pad.bottom).toDouble();
          final banner = view.banner;
          return Stack(
            children: [
              Positioned(
                top: top,
                left: 0,
                right: 0,
                child: Column(
                  spacing: compact ? 4 : 6,
                  children: [
                    if (!hud.training) HudTimerBar(hud: hud, compact: compact),
                    HudObjectiveText(hud: hud, compact: compact),
                  ],
                ),
              ),
              Positioned(
                top: math.max<double>(8, pad.top) + 50,
                right: math.max(10, pad.right).toDouble(),
                child: HudKillFeed(feed: view.feed, maxRows: compact ? 3 : 4),
              ),
              // Um pouco acima do meio (o boneco fica no centro).
              Align(
                alignment: const Alignment(0, -0.12),
                child: HudCenterText(hud: hud),
              ),
              if (banner != null)
                Align(
                  alignment: const Alignment(0, -0.24),
                  child: Text(
                    HudTexts.banner(context.l10n, banner),
                    key: const Key('hud-banner'),
                    textAlign: TextAlign.center,
                    style: hudTextStyle(
                      compact ? 22 : 26,
                      weight: FontWeight.w800,
                    ),
                  ),
                ),
              Positioned(
                left: left,
                bottom: bottom,
                child: HudVitals(hud: hud, compact: compact),
              ),
              Positioned(
                right: right,
                bottom: bottom,
                child: HudAmmo(hud: hud, compact: compact),
              ),
              if (hud.effects.voltage > 0)
                Positioned(
                  left: 0,
                  right: 0,
                  bottom: math.max<double>(10, pad.bottom) + 4,
                  child: Center(
                    child: HudVoltageBar(value: hud.effects.voltage),
                  ),
                ),
            ],
          );
        },
      ),
    );
  }
}
