import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:isometric_cs/common/styles/game_colors.dart';
import 'package:isometric_cs/domain/entities/agent_kind.dart';
import 'package:isometric_cs/domain/entities/agent_profile.dart';
import 'package:isometric_cs/domain/entities/hud_state.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/agent_select/content/ability_icons.dart';
import 'package:isometric_cs/presentation/agent_select/content/agent_colors.dart';
import 'package:isometric_cs/presentation/agent_select/content/agent_select_texts.dart';
import 'package:material_ui/material_ui.dart';

TextStyle _chakra(double size, Color color, {double spacing = 0.12}) =>
    TextStyle(
      fontFamily: GameColors.font,
      fontWeight: FontWeight.w700,
      fontSize: size,
      letterSpacing: size * spacing,
      color: color,
      height: 1.1,
    );

/// Ícone de traço (`abilityIconPaths`), desenhado como SVG.
class AbilityIcon extends StatelessWidget {
  const AbilityIcon({
    required this.name,
    required this.size,
    required this.color,
    super.key,
  });

  final String name;
  final double size;
  final Color color;

  @override
  Widget build(BuildContext context) {
    final paths = abilityIconPaths[name];
    if (paths == null) return SizedBox.square(dimension: size);
    final hex = color.toARGB32().toRadixString(16).padLeft(8, '0').substring(2);
    return SvgPicture.string(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" '
      'fill="none" stroke="#$hex" stroke-width="1.7" '
      'stroke-linecap="round" stroke-linejoin="round">$paths</svg>',
      width: size,
      height: size,
    );
  }
}

/// Cabeça do agente (`assets/images/agents/mini_<id>.svg`).
class AgentMini extends StatelessWidget {
  const AgentMini({required this.kind, required this.size, super.key});

  final AgentKind kind;
  final double size;

  @override
  Widget build(BuildContext context) => SvgPicture.asset(
    'assets/images/agents/mini_${kind.wireName}.svg',
    width: size,
    height: size,
  );
}

/// Tecla da habilidade (Q, E, C, X), como no teclado.
class AbilityKeycap extends StatelessWidget {
  const AbilityKeycap({required this.slot, required this.color, super.key});

  final AbilitySlot slot;
  final Color color;

  @override
  Widget build(BuildContext context) => Container(
    width: 15,
    height: 15,
    alignment: Alignment.center,
    decoration: BoxDecoration(border: Border.all(color: color)),
    child: Text(
      slot.wireName.toUpperCase(),
      style: _chakra(9, color, spacing: 0),
    ),
  );
}

/// Botão de um agente na lista da direita: retrato, nome e número; o
/// marcado ganha a cor do agente.
class AgentTile extends StatelessWidget {
  const AgentTile({
    required this.profile,
    required this.selected,
    required this.enabled,
    required this.onTap,
    super.key,
  });

  final AgentProfile profile;
  final bool selected;
  final bool enabled;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final color = profile.kind.color;
    return Semantics(
      button: true,
      selected: selected,
      label: profile.kind.title,
      child: GestureDetector(
        key: Key('agent-${profile.kind.wireName}'),
        behavior: HitTestBehavior.opaque,
        onTap: enabled ? onTap : null,
        child: Opacity(
          opacity: enabled || selected ? 1 : 0.35,
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 140),
            decoration: BoxDecoration(
              color: selected
                  ? Color.alphaBlend(
                      color.withValues(alpha: 0.14),
                      GameColors.panel,
                    )
                  : GameColors.panel.withValues(alpha: 0.7),
              border: Border(
                left: BorderSide(
                  color: selected ? color : GameColors.line,
                  width: 3,
                ),
              ),
            ),
            child: Row(
              children: [
                Container(
                  width: 38,
                  alignment: Alignment.bottomCenter,
                  color: color.withValues(alpha: selected ? 0.22 : 0.07),
                  child: AgentMini(kind: profile.kind, size: 34),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    profile.kind.title.toUpperCase(),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: _chakra(
                      12,
                      selected ? GameColors.text : GameColors.body,
                      spacing: 0.06,
                    ),
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.only(right: 7),
                  child: Text(
                    profile.number,
                    style: _chakra(
                      9,
                      selected ? color : GameColors.faint,
                      spacing: 0.1,
                    ),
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

/// Uma das quatro habilidades (tecla, ícone, nome e tag).
class AbilityButton extends StatelessWidget {
  const AbilityButton({
    required this.ability,
    required this.selected,
    required this.onTap,
    this.color = GameColors.teal,
    super.key,
  });

  final AgentAbilityInfo ability;
  final bool selected;
  final VoidCallback onTap;

  /// Cor do agente (borda e ícone quando marcada).
  final Color color;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    return Semantics(
      button: true,
      selected: selected,
      label: ability.name,
      child: GestureDetector(
        key: Key('ability-${ability.slot.wireName}'),
        behavior: HitTestBehavior.opaque,
        onTap: () {
          unawaited(HapticFeedback.selectionClick());
          onTap();
        },
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 140),
          decoration: BoxDecoration(
            color: selected
                ? Color.alphaBlend(
                    color.withValues(alpha: 0.12),
                    GameColors.panel,
                  )
                : GameColors.panel,
            border: Border(
              top: BorderSide(
                color: selected ? color : GameColors.line,
                width: 2,
              ),
            ),
          ),
          child: Stack(
            children: [
              Positioned(
                left: 4,
                top: 4,
                child: AbilityKeycap(
                  slot: ability.slot,
                  color: selected ? color : GameColors.faint,
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(3, 7, 3, 5),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    AbilityIcon(
                      name: ability.icon,
                      size: 22,
                      color: selected ? color : GameColors.body,
                    ),
                    const SizedBox(height: 5),
                    Text(
                      ability.name,
                      textAlign: TextAlign.center,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: _chakra(
                        8.5,
                        selected ? GameColors.text : GameColors.body,
                        spacing: 0.04,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      agentAbilityTag(l10n, ability),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: _chakra(
                        7.5,
                        ability.isUltimate
                            ? GameColors.accent
                            : GameColors.faint,
                        spacing: 0.08,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Nome, função, biografia e habilidades do agente.
class AgentInfoPanel extends StatelessWidget {
  const AgentInfoPanel({
    required this.profile,
    required this.abilityIndex,
    required this.onAbility,
    super.key,
  });

  final AgentProfile profile;
  final int abilityIndex;
  final ValueChanged<int> onAbility;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final kind = profile.kind;
    final color = kind.color;
    final ability = profile.abilities[abilityIndex];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            AbilityIcon(name: profile.role.icon, size: 15, color: color),
            const SizedBox(width: 6),
            Flexible(
              child: Text(
                l10n.agentPickLabel(
                  profile.number,
                  agentRoleLabel(l10n, profile.role),
                ),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: _chakra(10, color, spacing: 0.22),
              ),
            ),
          ],
        ),
        FittedBox(
          fit: BoxFit.scaleDown,
          alignment: Alignment.centerLeft,
          child: Text(
            kind.title.toUpperCase(),
            key: const Key('agent-name'),
            style: _chakra(46, GameColors.text, spacing: -0.01),
          ),
        ),
        const SizedBox(height: 4),
        Text(
          agentBio(l10n, kind),
          style: const TextStyle(
            fontSize: 11,
            height: 1.4,
            color: GameColors.body,
          ),
        ),
        const SizedBox(height: 12),
        IntrinsicHeight(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              for (final (i, a) in profile.abilities.indexed) ...[
                if (i > 0) const SizedBox(width: 4),
                Expanded(
                  child: AbilityButton(
                    ability: a,
                    color: color,
                    selected: i == abilityIndex,
                    onTap: () => onAbility(i),
                  ),
                ),
              ],
            ],
          ),
        ),
        const SizedBox(height: 4),
        Container(
          key: const Key('ability-desc'),
          width: double.infinity,
          padding: const EdgeInsets.fromLTRB(10, 9, 10, 10),
          color: GameColors.panel,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  AbilityKeycap(slot: ability.slot, color: color),
                  const SizedBox(width: 7),
                  Expanded(
                    child: Text(
                      ability.name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: _chakra(12, GameColors.text, spacing: 0.06),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 6),
              Text(
                agentAbilityText(l10n, kind, abilityIndex),
                style: const TextStyle(
                  fontSize: 10.5,
                  height: 1.4,
                  color: GameColors.body,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

/// Botão de ação grande (TRAVAR / JOGAR), com cantos cortados.
class SelectActionButton extends StatelessWidget {
  const SelectActionButton({
    required this.label,
    required this.onTap,
    this.enabled = true,
    this.color = GameColors.accent,
    this.filled,
    super.key,
  });

  final String label;
  final VoidCallback onTap;
  final bool enabled;
  final Color color;

  /// Cheio mesmo sem tocar (AGENTE TRAVADO); por padrão, só quando
  /// [enabled] — desabilitado vira contorno.
  final bool? filled;

  @override
  Widget build(BuildContext context) {
    final fill = filled ?? enabled;
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: enabled ? onTap : null,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 160),
        height: 48,
        alignment: Alignment.center,
        decoration: ShapeDecoration(
          color: fill ? color : Colors.transparent,
          shape: BeveledRectangleBorder(
            side: fill
                ? BorderSide.none
                : const BorderSide(
                    color: GameColors.line,
                  ),
            borderRadius: const BorderRadius.only(
              topRight: Radius.circular(10),
              bottomLeft: Radius.circular(10),
            ),
          ),
        ),
        child: Text(
          label,
          style: _chakra(
            14,
            fill ? GameColors.background : GameColors.faint,
            spacing: 0.14,
          ),
        ),
      ),
    );
  }
}

/// Seu time (você + 4 bots) depois de travar.
class AgentTeamStrip extends StatelessWidget {
  const AgentTeamStrip({required this.you, super.key});

  final AgentKind you;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    // Os mesmos do JS (`teamKinds`): você e os próximos na ordem de
    // `AGENT_KINDS` (a ordem do enum), até fechar 5.
    final team = [
      you,
      for (final kind in AgentKind.values)
        if (kind != you) kind,
    ].take(5).toList();
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(
          l10n.agentPickTeam,
          style: _chakra(10, GameColors.muted, spacing: 0.3),
        ),
        const SizedBox(height: 6),
        Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            for (final (i, kind) in team.indexed)
              Container(
                key: i == 0 ? const Key('team-me') : null,
                width: 56,
                height: 60,
                margin: const EdgeInsets.symmetric(horizontal: 2),
                decoration: BoxDecoration(
                  color: Color.alphaBlend(
                    kind.color.withValues(alpha: i == 0 ? 0.2 : 0.06),
                    GameColors.panel,
                  ),
                  border: Border(
                    top: BorderSide(
                      color: i == 0 ? kind.color : GameColors.line,
                      width: i == 0 ? 3 : 2,
                    ),
                  ),
                ),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.end,
                  children: [
                    AgentMini(kind: kind, size: 34),
                    const SizedBox(height: 3),
                    Text(
                      i == 0 ? l10n.agentPickYou : l10n.agentPickBot,
                      style: _chakra(
                        8,
                        i == 0 ? kind.color : GameColors.faint,
                        spacing: 0.14,
                      ),
                    ),
                    const SizedBox(height: 4),
                  ],
                ),
              ),
          ],
        ),
      ],
    );
  }
}
