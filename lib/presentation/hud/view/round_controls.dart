import 'dart:math' as math;

import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:isometric_cs/common/styles/game_colors.dart';
import 'package:isometric_cs/domain/entities/hud_state.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/hud/content/hud_ability_bar.dart';
import 'package:isometric_cs/presentation/hud/content/hud_panels.dart';
import 'package:isometric_cs/presentation/hud/view_model/hud_cubit.dart';
import 'package:isometric_cs/presentation/hud/view_model/hud_view_state.dart';
import 'package:material_ui/material_ui.dart';

/// Botões de ação do round em Flutter, por cima da cena: plantar/desarmar
/// (segurar), recarregar, soltar bomba, pegar arma, ANDAR e a barra de
/// habilidades.
///
/// Só os botões pegam toques; o resto da tela continua indo para os
/// joysticks da cena. Respondem no toque (`pointerdown`), sem esperar soltar.
class RoundControls extends StatelessWidget {
  const RoundControls({
    required this.cubit,
    required this.onAction,
    required this.onReload,
    required this.onDropBomb,
    required this.onPickup,
    required this.onWalk,
    required this.onAbility,
    this.onSwap,
    this.onKnife,
    this.onSpectateNext,
    super.key,
  });

  final HudCubit cubit;

  /// Segurou (`true`) ou soltou o botão de plantar/desarmar.
  final ValueChanged<bool> onAction;
  final VoidCallback onReload;
  final VoidCallback onDropBomb;
  final VoidCallback onPickup;

  /// Novo estado do ANDAR.
  final ValueChanged<bool> onWalk;

  /// Toque numa habilidade da barra.
  final ValueChanged<AbilitySlot> onAbility;

  /// TROCAR: principal ↔ pistola (com a faca, volta para a arma).
  final VoidCallback? onSwap;

  /// FACA: puxa (ou guarda) a faca.
  final VoidCallback? onKnife;

  /// Morto: PRÓXIMO passa a câmera para o próximo aliado vivo (sem ele, o
  /// botão não aparece — no treino não há aliados).
  final VoidCallback? onSpectateNext;

  @override
  Widget build(BuildContext context) {
    return BlocBuilder<HudCubit, HudViewState>(
      bloc: cubit,
      buildWhen: (a, b) => _buttons(a.hud) != _buttons(b.hud),
      builder: (context, view) {
        final hud = view.hud;
        final player = hud?.player;
        if (hud == null || player == null) return const SizedBox.shrink();
        final l10n = context.l10n;
        final pad = MediaQuery.paddingOf(context);
        final right = math.max<double>(20, pad.right);
        final bottom = math.max<double>(12, pad.bottom);
        if (!player.alive) {
          // Morto assistindo um aliado: as habilidades dele (só para ver) e
          // o PRÓXIMO para trocar de aliado.
          if (hud.viewed == null) return const SizedBox.shrink();
          final abilities = hud.abilities;
          return Stack(
            children: [
              if (abilities != null)
                Positioned(
                  right: math.max<double>(14, pad.right),
                  bottom: bottom + 156,
                  child: IgnorePointer(
                    child: HudAbilityBar(abilities: abilities, onTap: (_) {}),
                  ),
                ),
              if (hud.canSpectateNext && onSpectateNext != null)
                Positioned(
                  right: right,
                  bottom: bottom + 60,
                  child: _TapButton(
                    key: const Key('btn-spectate-next'),
                    label: l10n.hudSpectateNextLabel,
                    onTap: onSpectateNext!,
                    child: _Pill(
                      color: const Color(0x33FFFFFF),
                      border: const Color(0x88FFFFFF),
                      child: Text(
                        '${l10n.hudSpectateNext} ›',
                        style: hudTextStyle(13).copyWith(letterSpacing: 1.3),
                      ),
                    ),
                  ),
                ),
            ],
          );
        }
        final action = hud.action;
        final pickup = hud.pickupWeapon;
        final abilities = hud.abilities;
        return Stack(
          children: [
            if (abilities != null)
              Positioned(
                right: math.max<double>(14, pad.right),
                bottom: bottom + 156,
                child: HudAbilityBar(abilities: abilities, onTap: onAbility),
              ),
            if (action != null)
              Positioned(
                right: math.max<double>(24, pad.right) + 150,
                bottom: bottom + 14,
                child: _HoldButton(
                  key: const Key('btn-action'),
                  onChanged: onAction,
                  child: _Round(
                    size: 76,
                    color: Color(hud.actionActive ? 0xAAFFB42A : 0x55FFB42A),
                    border: const Color(0xAAFFD24A),
                    child: Text(
                      action == HudAction.plant
                          ? l10n.hudPlant
                          : l10n.hudDefuse,
                      style: hudTextStyle(13, weight: FontWeight.w800),
                    ),
                  ),
                ),
              ),
            Positioned(
              right: right,
              bottom: bottom + 36,
              child: _TapButton(
                key: const Key('btn-reload'),
                label: l10n.hudReloadLabel,
                onTap: onReload,
                child: _Round(
                  size: 52,
                  color: const Color(0x22FFFFFF),
                  border: const Color(0x55FFFFFF),
                  child: Text('R', style: hudTextStyle(13)),
                ),
              ),
            ),
            // TROCAR, em cima do R: só quando tem a outra arma (ou a faca
            // na mão, para voltar para a arma).
            if (onSwap != null &&
                (player.spareWeapon != null || player.knife))
              Positioned(
                right: right,
                bottom: bottom + 96,
                child: _TapButton(
                  key: const Key('btn-swap'),
                  label: l10n.hudSwapLabel,
                  onTap: onSwap!,
                  child: _Round(
                    size: 52,
                    color: const Color(0x22FFFFFF),
                    border: const Color(0x55FFFFFF),
                    child: const Icon(
                      Icons.swap_horiz,
                      size: 24,
                      color: Colors.white,
                    ),
                  ),
                ),
              ),
            // FACA, à esquerda do R; acesa com a faca na mão.
            if (onKnife != null)
              Positioned(
                right: right + 62,
                bottom: bottom + 36,
                child: _TapButton(
                  key: const Key('btn-knife'),
                  label: l10n.hudKnifeLabel,
                  selected: player.knife,
                  onTap: onKnife!,
                  child: _Round(
                    size: 52,
                    color: Color(player.knife ? 0xCC3FD0C9 : 0x22FFFFFF),
                    border: Color(player.knife ? 0xFF9FF7F1 : 0x55FFFFFF),
                    child: Text(
                      l10n.hudKnife,
                      style: hudTextStyle(11).copyWith(
                        color: player.knife ? GameColors.background : null,
                      ),
                    ),
                  ),
                ),
              ),
            if (hud.canDropBomb)
              Positioned(
                right: right + 62,
                bottom: bottom + 106,
                child: _TapButton(
                  key: const Key('btn-drop'),
                  onTap: onDropBomb,
                  child: _Pill(
                    color: const Color(0xCCC0392B),
                    border: const Color(0xFFFF7A6A),
                    child: Text(
                      l10n.hudDropBomb,
                      style: hudTextStyle(11).copyWith(letterSpacing: 1.3),
                    ),
                  ),
                ),
              ),
            if (pickup != null)
              Positioned(
                // Na coluna da esquerda, acima do ANDAR: no meio, embaixo,
                // cobria o PLANTAR/DESARMAR e o SOLTAR BOMBA em 640 px.
                left: math.max<double>(14, pad.left),
                bottom: bottom + 120,
                child: _TapButton(
                  key: const Key('btn-pickup'),
                  label: l10n.hudPickupLabel,
                  onTap: onPickup,
                  child: _Pill(
                    color: const Color(0xE6EEF1F4),
                    border: Colors.white,
                    child: Text(
                      '${l10n.hudPickupWeapon} ${pickup.toUpperCase()}',
                      style: const TextStyle(
                        color: GameColors.background,
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 1.3,
                      ),
                    ),
                  ),
                ),
              ),
            Positioned(
              left: math.max<double>(14, pad.left),
              bottom: bottom + 72,
              child: _TapButton(
                key: const Key('btn-walk'),
                label: l10n.hudWalkLabel,
                selected: hud.walking,
                onTap: () => onWalk(!hud.walking),
                child: _Pill(
                  radius: 20,
                  horizontal: 14,
                  color: Color(hud.walking ? 0xCC3FD0C9 : 0x88000000),
                  border: Color(hud.walking ? 0xFF9FF7F1 : 0x44FFFFFF),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    spacing: 6,
                    children: [
                      Icon(
                        Icons.directions_walk,
                        size: 16,
                        color: hud.walking
                            ? GameColors.background
                            : Colors.white,
                      ),
                      Text(
                        l10n.hudWalk,
                        style: TextStyle(
                          color: hud.walking
                              ? GameColors.background
                              : Colors.white,
                          fontSize: 11,
                          fontWeight: FontWeight.w700,
                          letterSpacing: 1.5,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ],
        );
      },
    );
  }

  /// Só o que muda os botões (o resto do retrato não redesenha esta camada).
  static Object? _buttons(HudState? hud) => hud == null
      ? null
      : (
          hud.player?.alive,
          hud.viewed != null,
          hud.canSpectateNext,
          hud.player?.spareWeapon,
          hud.player?.knife,
          hud.action,
          hud.actionActive,
          hud.canDropBomb,
          hud.pickupWeapon,
          hud.walking,
          hud.abilities,
        );
}

/// Toque que dispara no `pointerdown` (sem a espera do gesto de toque).
class _TapButton extends StatelessWidget {
  const _TapButton({
    required this.onTap,
    required this.child,
    this.label,
    this.selected,
    super.key,
  });

  final VoidCallback onTap;
  final Widget child;
  final String? label;
  final bool? selected;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    label: label,
    selected: selected,
    onTap: onTap,
    child: Listener(
      behavior: HitTestBehavior.opaque,
      onPointerDown: (_) => onTap(),
      child: child,
    ),
  );
}

/// Segurar: `true` ao encostar, `false` ao soltar ou cancelar.
class _HoldButton extends StatelessWidget {
  const _HoldButton({required this.onChanged, required this.child, super.key});

  final ValueChanged<bool> onChanged;
  final Widget child;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    child: Listener(
      behavior: HitTestBehavior.opaque,
      onPointerDown: (_) => onChanged(true),
      onPointerUp: (_) => onChanged(false),
      onPointerCancel: (_) => onChanged(false),
      child: child,
    ),
  );
}

class _Round extends StatelessWidget {
  const _Round({
    required this.size,
    required this.color,
    required this.border,
    required this.child,
  });

  final double size;
  final Color color;
  final Color border;
  final Widget child;

  @override
  Widget build(BuildContext context) => Container(
    width: size,
    height: size,
    alignment: Alignment.center,
    decoration: BoxDecoration(
      color: color,
      shape: BoxShape.circle,
      border: Border.all(color: border, width: 2),
    ),
    child: child,
  );
}

class _Pill extends StatelessWidget {
  const _Pill({
    required this.color,
    required this.border,
    required this.child,
    this.radius = 8,
    this.horizontal = 12,
  });

  final Color color;
  final Color border;
  final Widget child;
  final double radius;
  final double horizontal;

  @override
  Widget build(BuildContext context) => Container(
    height: 40,
    padding: EdgeInsets.symmetric(horizontal: horizontal),
    decoration: BoxDecoration(
      color: color,
      borderRadius: BorderRadius.circular(radius),
      border: Border.all(color: border, width: 2),
    ),
    // Só a largura do texto: com `alignment`, a pílula esticaria.
    child: Center(widthFactor: 1, child: child),
  );
}
