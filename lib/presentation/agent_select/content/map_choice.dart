import 'package:isometric_cs/common/styles/game_colors.dart';
import 'package:isometric_cs/domain/entities/game_map.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/agent_select/content/agent_select_texts.dart';
import 'package:isometric_cs/presentation/agent_select/content/agent_select_widgets.dart';
import 'package:material_ui/material_ui.dart';

/// Escolha do mapa: três miniaturas, a descrição do marcado e JOGAR.
class MapChoice extends StatelessWidget {
  const MapChoice({
    required this.chosen,
    required this.confirmed,
    required this.onPick,
    required this.onPlay,
    super.key,
  });

  final GameMap? chosen;
  final bool confirmed;
  final ValueChanged<GameMap> onPick;
  final VoidCallback onPlay;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final map = chosen;
    return Column(
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        Text(
          l10n.agentMapTitle,
          style: const TextStyle(
            fontFamily: GameColors.font,
            fontWeight: FontWeight.w700,
            fontSize: 20,
            letterSpacing: 4,
            color: GameColors.text,
          ),
        ),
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
              color: Color(0xFFB5BDC8),
            ),
          ),
        ),
        SizedBox(
          width: 220,
          child: SelectActionButton(
            label: confirmed ? l10n.agentMapLoading : l10n.agentMapPlay,
            enabled: map != null && !confirmed,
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
      child: Container(
        decoration: BoxDecoration(
          color: GameColors.panel,
          border: Border.all(
            color: selected ? GameColors.accent : GameColors.line,
            width: selected ? 2 : 1,
          ),
        ),
        child: Column(
          children: [
            Expanded(
              child: Image.asset(
                'assets/images/maps/map_${map.wireName}.png',
                fit: BoxFit.cover,
                width: double.infinity,
              ),
            ),
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 5),
              child: Text(
                map.title.toUpperCase(),
                style: TextStyle(
                  fontFamily: GameColors.font,
                  fontWeight: FontWeight.w700,
                  fontSize: 11,
                  letterSpacing: 1.6,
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
