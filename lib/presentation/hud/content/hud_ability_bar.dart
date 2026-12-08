import 'package:isometric_cs/common/styles/game_colors.dart';
import 'package:isometric_cs/domain/entities/hud_state.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/hud/content/hud_panels.dart';
import 'package:material_ui/material_ui.dart';

/// Barra de habilidades (Q, E, C, X). Tocar prepara a habilidade (tocar de
/// novo cancela); o próximo tiro usa na direção da mira.
class HudAbilityBar extends StatelessWidget {
  const HudAbilityBar({
    required this.abilities,
    required this.onTap,
    super.key,
  });

  final HudAbilities abilities;
  final ValueChanged<AbilitySlot> onTap;

  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    crossAxisAlignment: CrossAxisAlignment.end,
    spacing: 6,
    children: [
      for (final a in abilities.slots)
        _AbilityCell(
          key: Key('ability-${a.slot.wireName}'),
          ability: a,
          silenced: abilities.silenced,
          silencedLeft: abilities.silencedLeft,
          onTap: () => onTap(a.slot),
        ),
    ],
  );

  /// Texto de baixo da célula (PRONTA ×2, 12s, FALTAM 3, ATIVA…).
  static String subtitle(AppLocalizations l10n, HudAbility a) {
    if (a.isUltimate) {
      if (a.active) {
        // Passo Fantasma: segundos até voltar para esta dimensão.
        final left = a.cooldown;
        if (left != null) return '${left}s';
        return a.beam ? l10n.hudAbilityActive : l10n.hudAbilityTapForBeam;
      }
      if (a.ready) return l10n.hudAbilityReady;
      final left = a.needed - a.kills;
      return left == 1
          ? l10n.hudUltKillsLeftOne
          : l10n.hudUltKillsLeft('$left');
    }
    if (a.ready) {
      return a.charges > 1
          ? '${l10n.hudAbilityReady} ×${a.charges}'
          : l10n.hudAbilityReady;
    }
    final cooldown = a.cooldown;
    return cooldown != null ? '${cooldown}s' : '—';
  }
}

class _AbilityCell extends StatefulWidget {
  const _AbilityCell({
    required this.ability,
    required this.silenced,
    required this.onTap,
    this.silencedLeft,
    super.key,
  });

  final HudAbility ability;
  final bool silenced;

  /// Segundos até destrancar (Pássaro Inibidor); mostrado no cadeado.
  final int? silencedLeft;
  final VoidCallback onTap;

  @override
  State<_AbilityCell> createState() => _AbilityCellState();
}

class _AbilityCellState extends State<_AbilityCell>
    with SingleTickerProviderStateMixin {
  static const Color _equippedBg = Color(0xFF1D4F55);
  static const Color _equippedBorder = Color(0xFF9FF7F1);

  /// Brilho que pulsa na ultimate pronta.
  late final AnimationController _pulse = AnimationController(
    vsync: this,
    duration: const Duration(seconds: 1),
  );

  bool get _ultReady =>
      widget.ability.isUltimate &&
      widget.ability.ready &&
      !widget.ability.active;

  @override
  void initState() {
    super.initState();
    _syncPulse();
  }

  @override
  void didUpdateWidget(_AbilityCell oldWidget) {
    super.didUpdateWidget(oldWidget);
    _syncPulse();
  }

  void _syncPulse() {
    if (_ultReady && !_pulse.isAnimating) {
      _pulse.repeat(reverse: true);
    } else if (!_ultReady && _pulse.isAnimating) {
      _pulse
        ..stop()
        ..value = 0;
    }
  }

  @override
  void dispose() {
    _pulse.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final a = widget.ability;
    final on = a.ready && !widget.silenced;
    final equipped = a.equipped || (a.isUltimate && a.active && a.beam);
    final accent = a.isUltimate ? GameColors.accent : GameColors.teal;
    final sub = HudAbilityBar.subtitle(context.l10n, a);
    return Semantics(
      button: true,
      selected: equipped,
      label: '${a.slot.wireName.toUpperCase()} ${a.name}, $sub',
      onTap: widget.onTap,
      child: Listener(
        behavior: HitTestBehavior.opaque,
        onPointerDown: (_) => widget.onTap(),
        child: Transform.translate(
          offset: Offset(0, equipped ? -4 : 0),
          child: Opacity(
            opacity: on || equipped ? 1 : 0.55,
            child: AnimatedBuilder(
              animation: _pulse,
              builder: (context, child) => Container(
                width: 62,
                height: 58,
                decoration: BoxDecoration(
                  color: equipped ? _equippedBg : const Color(0xCC0B0D10),
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(
                    color: equipped
                        ? _equippedBorder
                        : on
                        ? accent
                        : const Color(0x33FFFFFF),
                    width: equipped ? 2 : 1,
                  ),
                  boxShadow: [
                    if (equipped)
                      const BoxShadow(color: Color(0xAA3FD0C9), blurRadius: 12)
                    else if (on && a.isUltimate)
                      BoxShadow(
                        color: const Color(0x88F26A21),
                        blurRadius: 10 + 8 * _pulse.value,
                      ),
                  ],
                ),
                child: widget.silenced
                    ? Stack(
                        alignment: Alignment.center,
                        children: [
                          Opacity(opacity: 0.35, child: child),
                          _Lock(seconds: widget.silencedLeft),
                        ],
                      )
                    : child,
              ),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Text(
                    a.slot.wireName.toUpperCase(),
                    style: TextStyle(
                      color: accent,
                      fontSize: 13,
                      fontWeight: FontWeight.w800,
                      height: 1.1,
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 2),
                    child: Text(
                      a.name.toUpperCase(),
                      maxLines: 2,
                      overflow: TextOverflow.clip,
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 9,
                        fontWeight: FontWeight.w700,
                        height: 1.1,
                      ),
                    ),
                  ),
                  if (a.isUltimate && !a.active) _Pips(a.kills, a.needed),
                  Text(
                    sub,
                    maxLines: 1,
                    style: hudTextStyle(10, weight: FontWeight.w400).copyWith(
                      color: on ? GameColors.text : GameColors.muted,
                      shadows: const [],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Uma bolinha por abate da ultimate (cheia = já tem).
class _Pips extends StatelessWidget {
  const _Pips(this.kills, this.needed);

  final int kills;
  final int needed;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 1),
    child: Row(
      mainAxisSize: MainAxisSize.min,
      spacing: 2,
      children: [
        for (var i = 0; i < needed; i++)
          Container(
            width: 6,
            height: 6,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: i < kills ? GameColors.accent : null,
              border: Border.all(
                color: i < kills ? GameColors.accent : const Color(0xAAF26A21),
              ),
            ),
          ),
      ],
    ),
  );
}

/// Barra de descarga do Curto Circuito (embaixo, no meio).
class HudVoltageBar extends StatelessWidget {
  const HudVoltageBar({required this.value, super.key});

  /// Quanto falta (0 a 1).
  final double value;

  @override
  Widget build(BuildContext context) => Container(
    width: 240,
    height: 9,
    decoration: BoxDecoration(
      color: const Color(0xAA0B0D10),
      borderRadius: BorderRadius.circular(5),
      border: Border.all(color: const Color(0x883FD0C9)),
    ),
    clipBehavior: Clip.antiAlias,
    alignment: Alignment.centerLeft,
    child: FractionallySizedBox(
      widthFactor: value.clamp(0, 1),
      child: const DecoratedBox(
        decoration: BoxDecoration(
          gradient: LinearGradient(
            colors: [GameColors.accent, GameColors.teal, Color(0xFFE8FBFF)],
            stops: [0, 0.4, 1],
          ),
          boxShadow: [BoxShadow(color: GameColors.teal, blurRadius: 10)],
        ),
      ),
    ),
  );
}

/// Cadeado da habilidade trancada (Pássaro Inibidor), com a contagem.
class _Lock extends StatelessWidget {
  const _Lock({required this.seconds});

  final int? seconds;

  static const Color _green = Color(0xFF56F08A);

  @override
  Widget build(BuildContext context) {
    final seconds = this.seconds;
    return Column(
      key: const Key('ability-lock'),
      mainAxisSize: MainAxisSize.min,
      children: [
        const Icon(Icons.lock, size: 20, color: _green),
        if (seconds != null)
          Text(
            '${seconds}s',
            style: const TextStyle(
              color: _green,
              fontSize: 12,
              fontWeight: FontWeight.w800,
            ),
          ),
      ],
    );
  }
}
