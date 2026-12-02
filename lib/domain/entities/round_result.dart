import 'package:flutter/foundation.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';

/// Motivo pelo qual um round terminou.
enum RoundEndReason {
  /// A equipe adversária inteira foi eliminada.
  elimination('elimination'),

  /// O tempo do round acabou sem a bomba plantada.
  time('time'),

  /// A bomba detonou.
  bomb('bomb'),

  /// A bomba foi desarmada.
  defuse('defuse');

  RoundEndReason(this.wireName);

  final String wireName;

  static RoundEndReason? fromWire(Object? value) {
    for (final reason in values) {
      if (reason.wireName == value) return reason;
    }
    return null;
  }
}

/// Resultado de um round já validado pelo Flutter.
@immutable
class RoundResult {
  const RoundResult({
    required this.winnerSide,
    required this.reason,
    required this.playerWon,
  });

  final TeamSide winnerSide;
  final RoundEndReason reason;

  /// `true` quando a equipe do jogador venceu o round.
  final bool playerWon;

  @override
  bool operator ==(Object other) =>
      other is RoundResult &&
      other.winnerSide == winnerSide &&
      other.reason == reason &&
      other.playerWon == playerWon;

  @override
  int get hashCode => Object.hash(winnerSide, reason, playerWon);

  @override
  String toString() =>
      'RoundResult(winner: ${winnerSide.name}, reason: ${reason.name}, '
      'playerWon: $playerWon)';
}
