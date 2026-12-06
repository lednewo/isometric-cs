import 'package:isometric_cs/common/styles/game_colors.dart';
import 'package:isometric_cs/domain/entities/game_map.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/agent_select/content/agent_select_texts.dart';
import 'package:isometric_cs/presentation/agent_select/content/agent_select_widgets.dart';
import 'package:material_ui/material_ui.dart';

/// Escolha do mapa: as miniaturas, a descrição do marcado, o lado em que a
/// partida começa (aparece depois do mapa) e JOGAR.
class MapChoice extends StatelessWidget {
  const MapChoice({
    required this.chosen,
    required this.side,
    required this.confirmed,
    required this.onPick,
    required this.onPickSide,
    required this.onPlay,
    super.key,
  });

  final GameMap? chosen;
  final TeamSide? side;
  final bool confirmed;
  final ValueChanged<GameMap> onPick;
  final ValueChanged<TeamSide> onPickSide;
  final VoidCallback onPlay;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final map = chosen;
    final String playLabel;
    if (confirmed) {
      playLabel = l10n.agentMapLoading;
    } else if (map != null && side == null) {
      playLabel = l10n.agentSidePrompt;
    } else {
      playLabel = l10n.agentMapPlay;
    }
    return Column(
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        Text(
          l10n.agentMapTitle,
          style: const TextStyle(
            fontFamily: GameColors.font,
            fontWeight: FontWeight.w700,
            fontSize: 18,
            letterSpacing: 3,
            color: GameColors.text,
          ),
        ),
        const SizedBox(height: 4),
        Container(width: 28, height: 2, color: GameColors.accent),
        const SizedBox(height: 10),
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
                      onTap: confirmed ? null : () => onPick(m),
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
            map == null ? l10n.agentMapPrompt : gameMapText(l10n, map),
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontSize: 11,
              height: 1.35,
              color: GameColors.body,
            ),
          ),
        ),
        // Lado do começo: aparece depois de marcar o mapa.
        Visibility(
          visible: map != null,
          maintainSize: true,
          maintainAnimation: true,
          maintainState: true,
          child: Padding(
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
                      onTap: confirmed || map == null
                          ? null
                          : () => onPickSide(s),
                    ),
                  ),
              ],
            ),
          ),
        ),
        SizedBox(
          width: 220,
          child: SelectActionButton(
            label: playLabel,
            enabled: map != null && side != null && !confirmed,
            onTap: onPlay,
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
    required this.onTap,
  });

  final GameMap map;
  final bool selected;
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
              opacity: selected ? 1 : 0.6,
              child: Image.asset(
                'assets/images/maps/map_${map.wireName}.png',
                fit: BoxFit.cover,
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
