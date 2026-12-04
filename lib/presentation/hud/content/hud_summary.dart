import 'package:isometric_cs/domain/entities/score_state.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/hud/content/hud_panels.dart';
import 'package:isometric_cs/presentation/hud/content/hud_scoreboard.dart';
import 'package:material_ui/material_ui.dart';

/// Fim de partida: placar geral das duas equipes, MVP da partida (melhor do
/// time que venceu) e MVP da equipe (melhor do time que perdeu), como no
/// Valorant. Os botões ficam numa faixa embaixo (`MatchPhaseOverlay`).
class HudMatchSummary extends StatelessWidget {
  const HudMatchSummary({
    required this.score,
    required this.playerWon,
    required this.playerScore,
    required this.enemyScore,
    super.key,
  });

  final ScoreState score;
  final bool playerWon;
  final int playerScore;
  final int enemyScore;

  static const Color _ally = Color(0xFF4AA8FF);
  static const Color _enemy = Color(0xFFFF7A6A);

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final mvps = score.mvps(playerWon: playerWon);
    final dense = MediaQuery.sizeOf(context).height < 480;
    Map<ScoreRow, String> marks(List<ScoreRow> rows) => {
      for (final r in rows)
        if (r == mvps.match) r: ' ★' else if (r == mvps.team) r: ' ☆',
    };
    return ColoredBox(
      color: const Color(0xCC000000),
      child: SafeArea(
        minimum: const EdgeInsets.fromLTRB(8, 8, 8, 0),
        child: Align(
          alignment: Alignment.topCenter,
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 640),
            child: Padding(
              // A faixa dos botões ocupa o pé da tela.
              padding: const EdgeInsets.only(bottom: 64),
              child: Container(
                key: const Key('match-summary'),
                decoration: BoxDecoration(
                  color: const Color(0xF20E1116),
                  border: Border(
                    top: BorderSide(
                      color: playerWon
                          ? const Color(0xFF3FE08A)
                          : const Color(0xFFFF5A4E),
                      width: 3,
                    ),
                    left: const BorderSide(color: Color(0xFF2A303A)),
                    right: const BorderSide(color: Color(0xFF2A303A)),
                    bottom: const BorderSide(color: Color(0xFF2A303A)),
                  ),
                ),
                padding: const EdgeInsets.fromLTRB(14, 8, 14, 10),
                child: SingleChildScrollView(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text.rich(
                        TextSpan(
                          text: l10n.hudSummaryTitle,
                          children: [
                            TextSpan(
                              text: '  $playerScore : $enemyScore',
                              style: const TextStyle(
                                color: Color(0xFFEEF1F4),
                                letterSpacing: 1.4,
                              ),
                            ),
                          ],
                        ),
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          color: Color(0xFF9AA3AF),
                          fontSize: 14,
                          fontWeight: FontWeight.w700,
                          letterSpacing: 3.4,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        spacing: 10,
                        children: [
                          if (mvps.match case final ScoreRow r)
                            Flexible(
                              child: _MvpCard(
                                key: const Key('mvp-match'),
                                label: l10n.hudMatchMvp,
                                row: r,
                                match: true,
                              ),
                            ),
                          if (mvps.team case final ScoreRow r)
                            Flexible(
                              child: _MvpCard(
                                key: const Key('mvp-team'),
                                label: l10n.hudTeamMvp,
                                row: r,
                                match: false,
                              ),
                            ),
                        ],
                      ),
                      ScoreTable(
                        title: l10n.hudScoreAllies,
                        color: _ally,
                        rows: score.ally,
                        marks: marks(score.ally),
                        dense: dense,
                      ),
                      ScoreTable(
                        title: l10n.hudScoreEnemies,
                        color: _enemy,
                        rows: score.enemy,
                        marks: marks(score.enemy),
                        dense: dense,
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _MvpCard extends StatelessWidget {
  const _MvpCard({
    required this.label,
    required this.row,
    required this.match,
    super.key,
  });

  final String label;
  final ScoreRow row;

  /// MVP da partida (dourado) ou da equipe (cinza).
  final bool match;

  static const Color _gold = Color(0xFFFFD24A);

  @override
  Widget build(BuildContext context) {
    final agent = agentColor(row.agent);
    return Container(
      constraints: const BoxConstraints(maxWidth: 280),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: const Color(0x0AFFFFFF),
        border: Border.all(color: match ? _gold : const Color(0x1AFFFFFF)),
        boxShadow: match
            ? const [BoxShadow(color: Color(0x33FFD24A), blurRadius: 12)]
            : null,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            label,
            style: TextStyle(
              color: match ? _gold : const Color(0xFFC9D3DE),
              fontSize: 10,
              letterSpacing: 2,
            ),
          ),
          Row(
            spacing: 8,
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                decoration: BoxDecoration(
                  color: const Color(0x0DFFFFFF),
                  border: Border(left: BorderSide(color: agent, width: 3)),
                ),
                child: Text(
                  (row.agent?.title ?? '?').toUpperCase(),
                  style: TextStyle(
                    color: agent,
                    fontSize: 10,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 1,
                  ),
                ),
              ),
              Expanded(
                child: Text(
                  row.name,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    color: Color(0xFFEEF1F4),
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            ],
          ),
          Text(
            '${row.score} · ${row.kills}/${row.deaths}/${row.assists}',
            style: const TextStyle(
              color: Color(0xFF9AA3AF),
              fontSize: 11,
              fontFeatures: [FontFeature.tabularFigures()],
            ),
          ),
        ],
      ),
    );
  }
}
