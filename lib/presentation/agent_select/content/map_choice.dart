import 'package:isometric_cs/common/styles/game_colors.dart';
import 'package:isometric_cs/domain/entities/game_map.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/agent_select/content/agent_select_texts.dart';
import 'package:material_ui/material_ui.dart';

/// Votação do mapa (5 s): as miniaturas com os votos, a descrição do
/// votado e o lado do começo (opcional fora da sala; na sala é sorteado).
/// No fim mostra o mapa e o lado escolhidos.
class MapChoice extends StatelessWidget {
  const MapChoice({
    required this.chosen,
    required this.side,
    required this.secondsLeft,
    required this.ended,
    required this.sideIsDrawn,
    required this.onPick,
    required this.onPickSide,
    super.key,
  });

  /// Voto do jogador (no fim: o mapa escolhido).
  final GameMap? chosen;
  final TeamSide? side;
  final int secondsLeft;

  /// Votação encerrada: mostra o resultado.
  final bool ended;

  /// Sala personalizada: o lado é sorteado (sem botões de lado).
  final bool sideIsDrawn;
  final ValueChanged<GameMap> onPick;
  final ValueChanged<TeamSide> onPickSide;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final map = chosen;
    final String footer;
    if (ended && map != null && side != null) {
      footer = l10n.agentVoteResult(
        map.title.toUpperCase(),
        side == TeamSide.attack
            ? l10n.agentVoteSideAttack
            : l10n.agentVoteSideDefense,
      );
    } else if (sideIsDrawn) {
      footer = l10n.agentVoteSideDrawn;
    } else {
      footer = l10n.agentVoteSideOptional;
    }
    return Column(
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              l10n.agentVoteTitle,
              style: const TextStyle(
                fontFamily: GameColors.font,
                fontWeight: FontWeight.w700,
                fontSize: 18,
                letterSpacing: 3,
                color: GameColors.text,
              ),
            ),
            const SizedBox(width: 12),
            Text(
              '${secondsLeft}s',
              key: const Key('map-vote-left'),
              style: TextStyle(
                fontFamily: GameColors.font,
                fontWeight: FontWeight.w700,
                fontSize: 18,
                color: secondsLeft <= 2 ? GameColors.bomb : GameColors.accent,
              ),
            ),
          ],
        ),
        const SizedBox(height: 4),
        Container(width: 28, height: 2, color: GameColors.accent),
        const SizedBox(height: 4),
        Text(
          l10n.agentVoteSubtitle,
          style: const TextStyle(fontSize: 11, color: GameColors.muted),
        ),
        const SizedBox(height: 8),
        Flexible(
          child: Row(
            children: [
              for (final m in GameMap.values)
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 5),
                    child: _MapCard(
                      map: m,
                      selected: m == map,
                      votes: !ended && m == map ? 1 : 0,
                      lost: ended && m != map,
                      onTap: ended ? null : () => onPick(m),
                    ),
                  ),
                ),
            ],
          ),
        ),
        const SizedBox(height: 8),
        SizedBox(
          height: 30,
          child: Text(
            map == null ? l10n.agentVotePrompt : gameMapText(l10n, map),
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontSize: 11,
              height: 1.35,
              color: GameColors.body,
            ),
          ),
        ),
        if (!sideIsDrawn && !ended)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                for (final s in TeamSide.values)
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 5),
                    child: _SideButton(
                      side: s,
                      selected: s == side,
                      onTap: () => onPickSide(s),
                    ),
                  ),
              ],
            ),
          ),
        Text(
          footer,
          key: const Key('map-vote-footer'),
          textAlign: TextAlign.center,
          style: TextStyle(
            fontFamily: GameColors.font,
            fontWeight: FontWeight.w700,
            fontSize: ended ? 14 : 11,
            letterSpacing: 1.4,
            color: ended ? GameColors.accent : GameColors.muted,
          ),
        ),
      ],
    );
  }
}

class _MapCard extends StatelessWidget {
  const _MapCard({
    required this.map,
    required this.selected,
    required this.votes,
    required this.lost,
    required this.onTap,
  });

  final GameMap map;
  final bool selected;

  /// Votos no mapa (só o do jogador; bots não votam).
  final int votes;

  /// Perdeu a votação (escurece no resultado).
  final bool lost;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    selected: selected,
    label: map.title,
    child: GestureDetector(
      key: Key('map-${map.wireName}'),
      behavior: HitTestBehavior.opaque,
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 160),
        decoration: BoxDecoration(
          color: GameColors.panel,
          border: Border(
            top: BorderSide(
              color: selected ? GameColors.accent : GameColors.line,
              width: 3,
            ),
          ),
        ),
        child: Stack(
          fit: StackFit.expand,
          children: [
            AnimatedOpacity(
              duration: const Duration(milliseconds: 160),
              opacity: lost ? 0.25 : (selected ? 1 : 0.6),
              child: Image.asset(
                'assets/images/maps/map_${map.wireName}.png',
                fit: BoxFit.cover,
              ),
            ),
            if (votes > 0)
              Positioned(
                top: 8,
                right: 8,
                child: Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 6,
                    vertical: 2,
                  ),
                  color: GameColors.accent,
                  child: Text(
                    context.l10n.agentVoteYours,
                    style: const TextStyle(
                      fontFamily: GameColors.font,
                      fontWeight: FontWeight.w700,
                      fontSize: 10,
                      letterSpacing: 1,
                      color: GameColors.stage,
                    ),
                  ),
                ),
              ),
            // Nome em cima de uma faixa escura embaixo da miniatura.
            const DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [Color(0x00000000), Color(0xE60B0D10)],
                  stops: [0.55, 1],
                ),
              ),
            ),
            Positioned(
              left: 10,
              right: 10,
              bottom: 8,
              child: Text(
                map.title.toUpperCase(),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontFamily: GameColors.font,
                  fontWeight: FontWeight.w700,
                  fontSize: 14,
                  letterSpacing: 1.2,
                  color: selected ? GameColors.accent : GameColors.text,
                ),
              ),
            ),
          ],
        ),
      ),
    ),
  );
}

/// Botão de lado (COMEÇAR NO ATAQUE / NA DEFESA), na cor do lado.
class _SideButton extends StatelessWidget {
  const _SideButton({
    required this.side,
    required this.selected,
    required this.onTap,
  });

  final TeamSide side;
  final bool selected;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final attack = side == TeamSide.attack;
    final color = attack ? GameColors.attack : GameColors.defense;
    return Semantics(
      button: true,
      selected: selected,
      child: GestureDetector(
        key: Key('side-${side.wireName}'),
        behavior: HitTestBehavior.opaque,
        onTap: onTap,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 160),
          width: 190,
          height: 34,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: selected
                ? color.withValues(alpha: 0.18)
                : GameColors.panel,
            border: Border.all(
              color: selected ? color : GameColors.line,
              width: selected ? 2 : 1,
            ),
          ),
          child: Text(
            attack ? l10n.agentSideAttack : l10n.agentSideDefense,
            style: TextStyle(
              fontFamily: GameColors.font,
              fontWeight: FontWeight.w700,
              fontSize: 12,
              letterSpacing: 1.4,
              color: selected ? color : GameColors.text,
            ),
          ),
        ),
      ),
    );
  }
}
