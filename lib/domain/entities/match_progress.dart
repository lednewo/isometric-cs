import 'package:flutter/foundation.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';

/// Placar e regras da partida 5x5.
///
/// - Cada metade tem [roundsPerHalf] rounds; depois do round 6 as equipes
///   trocam de função.
/// - Vence quem chegar a [roundsToWin] rounds.
/// - A partir de 6x6, é preciso vencer dois rounds consecutivos. Isso equivale
///   a abrir [overtimeLead] de vantagem a partir do empate, por isso a regra
///   única é `maior >= 7 && maior - menor >= 2`.
/// - Na prorrogação as funções alternam a cada round (round 13 com a função
///   inicial, round 14 com a oposta…): os dois rounds consecutivos exigem
///   vencer uma vez atacando e uma vez defendendo.
@immutable
class MatchProgress {
  const MatchProgress({
    required this.startingSide,
    this.playerScore = 0,
    this.enemyScore = 0,
  });

  static const int roundsPerHalf = 6;
  static const int roundsToWin = 7;
  static const int overtimeLead = 2;

  /// Função da equipe do jogador no primeiro round.
  final TeamSide startingSide;
  final int playerScore;
  final int enemyScore;

  int get roundsPlayed => playerScore + enemyScore;

  /// Número (1-based) do próximo round a ser jogado.
  int get currentRound => roundsPlayed + 1;

  /// Função da equipe do jogador no round [round] (1-based).
  TeamSide sideForRound(int round) {
    if (round <= roundsPerHalf) return startingSide;
    if (round <= roundsPerHalf * 2) return startingSide.opposite;
    final overtimeIndex = round - roundsPerHalf * 2 - 1;
    return overtimeIndex.isEven ? startingSide : startingSide.opposite;
  }

  /// Função da equipe do jogador no round atual.
  TeamSide get playerSide => sideForRound(currentRound);

  bool get isOvertime => roundsPlayed >= roundsPerHalf * 2;

  bool get isOver {
    final high = playerScore > enemyScore ? playerScore : enemyScore;
    final low = playerScore > enemyScore ? enemyScore : playerScore;
    return high >= roundsToWin && high - low >= overtimeLead;
  }

  /// `true` quando a partida acabou com vitória do jogador.
  bool get playerWonMatch => isOver && playerScore > enemyScore;

  /// `true` logo após o último round da primeira metade (troca de lado).
  bool get isHalftime => roundsPlayed == roundsPerHalf && !isOver;

  /// Registra o resultado do round atual.
  MatchProgress recordRound({required bool playerWon}) {
    if (isOver) {
      throw StateError('A partida já terminou');
    }
    return copyWith(
      playerScore: playerWon ? playerScore + 1 : playerScore,
      enemyScore: playerWon ? enemyScore : enemyScore + 1,
    );
  }

  MatchProgress copyWith({
    TeamSide? startingSide,
    int? playerScore,
    int? enemyScore,
  }) {
    return MatchProgress(
      startingSide: startingSide ?? this.startingSide,
      playerScore: playerScore ?? this.playerScore,
      enemyScore: enemyScore ?? this.enemyScore,
    );
  }

  @override
  bool operator ==(Object other) =>
      other is MatchProgress &&
      other.startingSide == startingSide &&
      other.playerScore == playerScore &&
      other.enemyScore == enemyScore;

  @override
  int get hashCode => Object.hash(startingSide, playerScore, enemyScore);

  @override
  String toString() =>
      'MatchProgress($playerScore x $enemyScore, round $currentRound, '
      'start: ${startingSide.name})';
}
