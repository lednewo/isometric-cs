import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:isometric_cs/common/styles/app_text_styles.dart';
import 'package:isometric_cs/common/widgets/buttons/app_button.dart';
import 'package:isometric_cs/domain/entities/round_result.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/match/content/match_score_bar.dart';
import 'package:isometric_cs/presentation/match/view_model/match_state.dart';
import 'package:material_ui/material_ui.dart';

/// Camada entre rounds: banner de fim de round, intervalo, pausa e fim de
/// partida. Durante o round (`playing`/`waiting`) não desenha nada, para não
/// roubar o toque dos controles da cena.
class MatchPhaseOverlay extends StatelessWidget {
  const MatchPhaseOverlay({
    required this.state,
    required this.onResume,
    required this.onQuit,
    required this.onContinue,
    required this.onPlayAgain,
    super.key,
  });

  final MatchState state;
  final VoidCallback onResume;
  final VoidCallback onQuit;
  final VoidCallback onContinue;
  final VoidCallback onPlayAgain;

  String _reason(BuildContext context, RoundResult result) {
    final l10n = context.l10n;
    return switch (result.reason) {
      RoundEndReason.elimination => l10n.roundReasonElimination,
      RoundEndReason.time => l10n.roundReasonTime,
      RoundEndReason.bomb => l10n.roundReasonBomb,
      RoundEndReason.defuse => l10n.roundReasonDefuse,
    };
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final progress = state.progress;
    final last = state.lastRound;
    final score = '${progress.playerScore}  :  ${progress.enemyScore}';
    final nextSide = progress.playerSide == TeamSide.attack
        ? l10n.matchHalftimeNowAttack
        : l10n.matchHalftimeNowDefense;
    final resultLine = last == null
        ? ''
        : '${last.playerWon ? l10n.matchRoundWon : l10n.matchRoundLost}'
              ' · ${_reason(context, last)}';

    final (
      String title,
      String subtitle,
      List<Widget> actions,
      bool dim,
    ) = switch (state.phase) {
      MatchPhase.waiting || MatchPhase.playing => ('', '', [], false),
      MatchPhase.roundOver => (
        last?.playerWon ?? false ? l10n.matchRoundWon : l10n.matchRoundLost,
        [
          if (last != null) _reason(context, last),
          // 6x6 em diante: lembra a regra do desempate.
          if (progress.isOvertime) l10n.matchTiebreakerRule,
        ].join('\n'),
        <Widget>[],
        false,
      ),
      MatchPhase.paused => (
        l10n.matchPausedTitle,
        score,
        [
          AppButton(label: l10n.matchResumeButton, onPressed: onResume),
          AppButton.secondary(
            label: l10n.matchQuitButton,
            onPressed: onQuit,
          ),
        ],
        true,
      ),
      MatchPhase.halftime => (
        l10n.matchHalftimeTitle,
        '$resultLine\n$nextSide',
        [AppButton(label: l10n.matchContinueButton, onPressed: onContinue)],
        true,
      ),
      MatchPhase.finished => (
        progress.playerWonMatch
            ? l10n.matchVictoryTitle
            : l10n.matchDefeatTitle,
        resultLine,
        [
          AppButton(
            label: l10n.matchPlayAgainButton,
            onPressed: onPlayAgain,
          ),
          AppButton.secondary(
            label: l10n.matchMenuButton,
            onPressed: onQuit,
          ),
        ],
        true,
      ),
    };

    if (title.isEmpty) return const SizedBox.shrink();

    // Fim de partida: o placar geral e os MVPs vêm da cena (JS); aqui fica
    // só uma faixa embaixo com o resultado e os botões.
    if (state.phase == MatchPhase.finished) {
      return SafeArea(
        child: Align(
          alignment: Alignment.bottomCenter,
          child: Padding(
            padding: const EdgeInsets.only(bottom: AppSpacing.sm),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  title,
                  style: AppTextStyles.headlineLarge.copyWith(
                    color: progress.playerWonMatch
                        ? Colors.greenAccent
                        : Colors.redAccent,
                  ),
                ),
                for (final action in actions) ...[
                  const SizedBox(width: AppSpacing.md),
                  SizedBox(width: 200, child: action),
                ],
              ],
            ),
          ),
        ),
      );
    }

    final short = MediaQuery.sizeOf(context).height < 480;
    final accent = state.phase == MatchPhase.roundOver && last != null
        ? (last.playerWon ? Colors.greenAccent : Colors.redAccent)
        : Colors.white;
    final content = Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(
          title,
          textAlign: TextAlign.center,
          style: AppTextStyles.headlineLarge.copyWith(color: accent),
        ),
        if (state.phase != MatchPhase.paused) ...[
          const SizedBox(height: AppSpacing.xs),
          MatchScoreBar(progress: progress),
        ],
        if (subtitle.isNotEmpty) ...[
          const SizedBox(height: AppSpacing.sm),
          Text(
            subtitle,
            textAlign: TextAlign.center,
            style: AppTextStyles.bodyLarge.copyWith(color: Colors.white),
          ),
        ],
        if (actions.isNotEmpty) ...[
          SizedBox(height: short ? AppSpacing.md : AppSpacing.lg),
          // Celular deitado (pouca altura): botões lado a lado.
          if (short)
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                for (var i = 0; i < actions.length; i++) ...[
                  if (i > 0) const SizedBox(width: AppSpacing.md),
                  SizedBox(width: 220, child: actions[i]),
                ],
              ],
            )
          else
            SizedBox(
              width: 260,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  for (final action in actions) ...[
                    action,
                    const SizedBox(height: AppSpacing.sm),
                  ],
                ],
              ),
            ),
        ],
      ],
    );

    if (!dim) {
      return IgnorePointer(
        child: Align(
          alignment: const Alignment(0, -0.35),
          child: content,
        ),
      );
    }
    return ColoredBox(
      color: Colors.black.withValues(alpha: 0.72),
      child: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: content,
          ),
        ),
      ),
    );
  }
}
