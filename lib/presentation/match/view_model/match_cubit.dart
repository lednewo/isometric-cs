import 'dart:async';

import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:isometric_cs/domain/entities/match_progress.dart';
import 'package:isometric_cs/domain/entities/round_result.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';
import 'package:isometric_cs/presentation/match/view_model/match_state.dart';

/// Política da partida: placar, troca de lados, prorrogação e transições.
///
/// Não conhece a WebView. A View envia comandos à cena quando `roundId` ou
/// `phase` mudam e repassa para cá os eventos da cena.
class MatchCubit extends Cubit<MatchState> {
  MatchCubit({this.roundOverDelay = const Duration(seconds: 5)})
    : super(
        const MatchState(
          progress: MatchProgress(startingSide: TeamSide.attack),
        ),
      );

  /// Tempo do banner de fim de round antes do próximo começar (5 s: igual ao
  /// `postRoundTime` da cena, em que ainda dá para andar e pegar arma do chão).
  final Duration roundOverDelay;

  Timer? _nextRoundTimer;

  /// Prepara uma partida nova com a função inicial escolhida no menu.
  void start(TeamSide startingSide) {
    _nextRoundTimer?.cancel();
    emit(
      MatchState(
        progress: MatchProgress(startingSide: startingSide),
        webStatus: state.webStatus,
        roundId: state.roundId,
      ),
    );
    if (state.webStatus == MatchWebStatus.ready) _startRound();
  }

  /// A cena enviou `ready` (primeira carga ou depois de `reload()`): a página
  /// nasce sem round, então um round em andamento recomeça com id novo.
  void setWebReady() {
    final restart =
        state.phase == MatchPhase.waiting ||
        state.phase == MatchPhase.playing ||
        state.phase == MatchPhase.paused;
    emit(state.copyWith(webStatus: MatchWebStatus.ready));
    if (restart) _startRound();
  }

  void reportWebFailure() {
    emit(state.copyWith(webStatus: MatchWebStatus.failure));
  }

  /// Volta para `loading`; a View chama `reload()` na WebView.
  void retry() {
    emit(state.copyWith(webStatus: MatchWebStatus.loading));
  }

  /// Evento `roundEnded` da cena. Os campos chegam crus da ponte e são
  /// validados aqui; qualquer coisa inesperada é ignorada.
  void onRoundEnded({
    required Object? roundId,
    required Object? winner,
    required Object? reason,
  }) {
    final winnerSide = TeamSide.fromWire(winner);
    final endReason = RoundEndReason.fromWire(reason);
    final active =
        state.phase == MatchPhase.playing || state.phase == MatchPhase.paused;
    if (roundId != state.roundId || !active) return;
    if (winnerSide == null || endReason == null) return;

    final playerWon = winnerSide == state.progress.playerSide;
    final progress = state.progress.recordRound(playerWon: playerWon);
    final phase = progress.isOver
        ? MatchPhase.finished
        : progress.isHalftime
        ? MatchPhase.halftime
        : MatchPhase.roundOver;
    emit(
      state.copyWith(
        progress: progress,
        phase: phase,
        lastRound: RoundResult(
          winnerSide: winnerSide,
          reason: endReason,
          playerWon: playerWon,
        ),
      ),
    );
    if (phase == MatchPhase.roundOver) {
      _nextRoundTimer?.cancel();
      _nextRoundTimer = Timer(roundOverDelay, _startRound);
    }
  }

  void continueAfterHalftime() {
    if (state.phase == MatchPhase.halftime) _startRound();
  }

  void pause() {
    if (state.phase == MatchPhase.playing) {
      emit(state.copyWith(phase: MatchPhase.paused));
    }
  }

  void resume() {
    if (state.phase == MatchPhase.paused) {
      emit(state.copyWith(phase: MatchPhase.playing));
    }
  }

  void restart() => start(state.progress.startingSide);

  void _startRound() {
    if (isClosed) return;
    _nextRoundTimer?.cancel();
    if (state.webStatus != MatchWebStatus.ready) {
      emit(state.copyWith(phase: MatchPhase.waiting));
      return;
    }
    emit(
      state.copyWith(phase: MatchPhase.playing, roundId: state.roundId + 1),
    );
  }

  @override
  Future<void> close() {
    _nextRoundTimer?.cancel();
    return super.close();
  }
}
