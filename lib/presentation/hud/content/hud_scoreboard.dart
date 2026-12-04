import 'package:isometric_cs/common/styles/game_colors.dart';
import 'package:isometric_cs/domain/entities/score_state.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/hud/content/hud_panels.dart';
import 'package:material_ui/material_ui.dart';

/// Placar de abates: seu time em cima, o adversário embaixo, cada um por
/// pontos de combate. Créditos só do seu time. Toque em qualquer lugar fecha
/// (arrastar rola sem fechar).
class HudScoreboard extends StatelessWidget {
  const HudScoreboard({required this.score, required this.onClose, super.key});

  final ScoreState score;
  final VoidCallback onClose;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final enemySide = score.allySide == TeamSide.attack
        ? TeamSide.defense
        : TeamSide.attack;
    return GestureDetector(
      key: const Key('score-scrim'),
      behavior: HitTestBehavior.opaque,
      onTap: onClose,
      child: ColoredBox(
        color: const Color(0x99000000),
        child: SafeArea(
          minimum: const EdgeInsets.all(8),
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 600),
              child: Container(
                key: const Key('score-panel'),
                padding: const EdgeInsets.fromLTRB(14, 10, 14, 12),
                decoration: BoxDecoration(
                  color: const Color(0xF20E1116),
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: const Color(0xFF3A414C)),
                ),
                child: SingleChildScrollView(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(
                        l10n.hudScoreTitle,
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          color: Color(0xFF9AA3AF),
                          fontSize: 14,
                          fontWeight: FontWeight.w700,
                          letterSpacing: 3.4,
                        ),
                      ),
                      ScoreTable(
                        title: l10n.hudScoreAllies,
                        color: sideColor(score.allySide),
                        rows: score.ally,
                        showCredits: true,
                        infinite: score.infinite,
                      ),
                      ScoreTable(
                        title: l10n.hudScoreEnemies,
                        color: sideColor(enemySide),
                        rows: score.enemy,
                        showCredits: true,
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

/// Uma equipe do placar: posição, agente, nome, pontos, K, D, A e (com
/// [showCredits]) créditos; `—` onde não se mostra.
class ScoreTable extends StatelessWidget {
  const ScoreTable({
    required this.title,
    required this.color,
    required this.rows,
    this.showCredits = false,
    this.infinite = false,
    this.marks = const {},
    this.dense = false,
    super.key,
  });

  final String title;
  final Color color;
  final List<ScoreRow> rows;
  final bool showCredits;
  final bool infinite;

  /// Marca depois do nome (ex.: ★ do MVP), por linha.
  final Map<ScoreRow, String> marks;

  /// Linhas mais baixas (tela baixa).
  final bool dense;

  static const TextStyle _head = TextStyle(
    color: Color(0xFF6E7886),
    fontSize: 10,
    fontWeight: FontWeight.w600,
    letterSpacing: 1.4,
  );

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    Widget num(String text, {double width = 34, TextStyle? style}) => SizedBox(
      width: width,
      child: Text(
        text,
        textAlign: TextAlign.right,
        maxLines: 1,
        style: style ?? _cell,
      ),
    );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.only(top: 8, bottom: 2),
          child: Text(
            title,
            style: TextStyle(
              color: color,
              fontSize: 12,
              fontWeight: FontWeight.w700,
              letterSpacing: 2.4,
            ),
          ),
        ),
        _line(
          children: [
            const SizedBox(width: 18 + 70 + 12),
            Expanded(child: Text(l10n.hudScorePlayer, style: _head)),
            num(
              l10n.hudScoreCombat,
              width: 60,
              style: _head.copyWith(color: const Color(0xFFEEF1F4)),
            ),
            num(l10n.hudScoreKills, style: _head),
            num(l10n.hudScoreDeaths, style: _head),
            num(l10n.hudScoreAssists, style: _head),
            if (showCredits) num(l10n.hudScoreCredits, width: 74, style: _head),
          ],
        ),
        for (final (i, row) in rows.indexed)
          DecoratedBox(
            key: row.isPlayer ? const Key('score-me') : null,
            decoration: BoxDecoration(
              color: row.isPlayer ? const Color(0x22FFE066) : null,
              border: const Border(top: BorderSide(color: Color(0x12FFFFFF))),
            ),
            child: _line(
              vertical: dense ? 2 : 4,
              children: [
                SizedBox(
                  width: 18,
                  child: Text(
                    '${i + 1}',
                    style: _cell.copyWith(color: const Color(0xFF6E7886)),
                  ),
                ),
                _AgentTag(row: row),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(
                    '${row.name}${marks[row] ?? ''}',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: row.isPlayer
                        ? _cell.copyWith(
                            color: const Color(0xFFFFE066),
                            fontWeight: FontWeight.w700,
                          )
                        : _cell,
                  ),
                ),
                num(
                  '${row.score}',
                  width: 60,
                  style: _cell.copyWith(
                    color: const Color(0xFFEEF1F4),
                    fontWeight: FontWeight.w700,
                  ),
                ),
                num('${row.kills}'),
                num('${row.deaths}'),
                num('${row.assists}'),
                if (showCredits)
                  num(
                    infinite ? '∞' : row.credits?.toString() ?? '—',
                    width: 74,
                    style: _cell.copyWith(color: GameColors.credits),
                  ),
              ],
            ),
          ),
      ],
    );
  }

  static const TextStyle _cell = TextStyle(
    color: Color(0xFFD5DAE0),
    fontSize: 13,
    fontFeatures: [FontFeature.tabularFigures()],
  );

  static Widget _line({
    required List<Widget> children,
    double vertical = 2,
  }) => Padding(
    padding: EdgeInsets.symmetric(horizontal: 6, vertical: vertical),
    child: Row(children: children),
  );
}

class _AgentTag extends StatelessWidget {
  const _AgentTag({required this.row});

  final ScoreRow row;

  @override
  Widget build(BuildContext context) {
    final color = agentColor(row.agent);
    return Container(
      width: 70,
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
      decoration: BoxDecoration(
        color: const Color(0x0DFFFFFF),
        border: Border(left: BorderSide(color: color, width: 3)),
      ),
      child: Text(
        (row.agent?.title ?? '?').toUpperCase(),
        textAlign: TextAlign.center,
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: TextStyle(
          color: color,
          fontSize: 10,
          fontWeight: FontWeight.w700,
          letterSpacing: 1,
        ),
      ),
    );
  }
}
