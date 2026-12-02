import 'package:flutter/foundation.dart';
import 'package:isometric_cs/domain/entities/match_progress.dart';
import 'package:isometric_cs/domain/entities/round_result.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';

/// Situação da cena WebView.
enum MatchWebStatus { loading, ready, failure }

/// Momento da partida.
enum MatchPhase {
  /// Aguardando a cena ficar pronta para iniciar o round.
  waiting,

  /// Round em andamento na cena.
  playing,

  /// Round pausado (botão de pausa, voltar ou app em segundo plano).
  paused,

  /// Round encerrado; o próximo começa sozinho após um intervalo curto.
  roundOver,

  /// Fim da primeira metade: troca de lados, aguarda o jogador continuar.
  halftime,

  /// Partida encerrada.
  finished,
}

/// Estado único da partida: a cena e o placar precisam sobreviver juntos a
/// qualquer transição (pausa, recarga da WebView, fim de round).
@immutable
class MatchState {
  const MatchState({
    required this.progress,
    this.webStatus = MatchWebStatus.loading,
    this.phase = MatchPhase.waiting,
    this.roundId = 0,
    this.lastRound,
  });

  final MatchProgress progress;
  final MatchWebStatus webStatus;
  final MatchPhase phase;

  /// Identificador do round enviado ao JS; respostas com outro id são
  /// ignoradas (ex.: um `roundEnded` atrasado depois de um `reload()`).
  final int roundId;

  /// Resultado do último round encerrado.
  final RoundResult? lastRound;

  TeamSide get playerSide => progress.playerSide;

  MatchState copyWith({
    MatchProgress? progress,
    MatchWebStatus? webStatus,
    MatchPhase? phase,
    int? roundId,
    RoundResult? lastRound,
  }) {
    return MatchState(
      progress: progress ?? this.progress,
      webStatus: webStatus ?? this.webStatus,
      phase: phase ?? this.phase,
      roundId: roundId ?? this.roundId,
      lastRound: lastRound ?? this.lastRound,
    );
  }

  @override
  bool operator ==(Object other) =>
      other is MatchState &&
      other.progress == progress &&
      other.webStatus == webStatus &&
      other.phase == phase &&
      other.roundId == roundId &&
      other.lastRound == lastRound;

  @override
  int get hashCode =>
      Object.hash(progress, webStatus, phase, roundId, lastRound);

  @override
  String toString() =>
      'MatchState(web: ${webStatus.name}, phase: ${phase.name}, '
      'roundId: $roundId, $progress, last: $lastRound)';
}
