import 'package:flutter/foundation.dart';
import 'package:isometric_cs/domain/entities/agent_kind.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';

/// Uma linha do placar de abates.
@immutable
class ScoreRow {
  const ScoreRow({
    required this.name,
    required this.score,
    required this.kills,
    required this.deaths,
    required this.assists,
    this.agent,
    this.credits,
    this.isPlayer = false,
  });

  final String name;
  final AgentKind? agent;

  /// Pontos de combate.
  final int score;
  final int kills;
  final int deaths;
  final int assists;

  /// Só do seu time (e fora do desempate); `null` = não mostra.
  final int? credits;
  final bool isPlayer;

  static ScoreRow? fromWire(Object? json) {
    if (json is! Map) return null;
    final name = json['name'];
    if (name is! String) return null;
    int count(Object? v) => v is num && v.isFinite ? v.round() : 0;
    final credits = json['credits'];
    return ScoreRow(
      name: name,
      agent: AgentKind.fromWire(json['agent']),
      score: count(json['score']),
      kills: count(json['k']),
      deaths: count(json['d']),
      assists: count(json['a']),
      credits: credits is num && credits.isFinite ? credits.round() : null,
      isPlayer: json['isPlayer'] == true,
    );
  }

  @override
  bool operator ==(Object other) =>
      other is ScoreRow &&
      other.name == name &&
      other.agent == agent &&
      other.score == score &&
      other.kills == kills &&
      other.deaths == deaths &&
      other.assists == assists &&
      other.credits == credits &&
      other.isPlayer == isPlayer;

  @override
  int get hashCode => Object.hash(
    name,
    agent,
    score,
    kills,
    deaths,
    assists,
    credits,
    isPlayer,
  );
}

/// Placar de abates (mensagem `scoreState`): cada time ordenado por pontos.
@immutable
class ScoreState {
  const ScoreState({
    required this.allySide,
    required this.ally,
    required this.enemy,
    this.training = false,
    this.infinite = false,
  });

  /// Lado do seu time (cor do título).
  final TeamSide allySide;
  final List<ScoreRow> ally;
  final List<ScoreRow> enemy;

  /// Estande de Treino: sem placar.
  final bool training;

  /// Desempate: créditos infinitos.
  final bool infinite;

  /// MVP da partida (o melhor do time que venceu) e MVP da equipe (o melhor
  /// do time que perdeu). Cada time já vem ordenado por pontos.
  ({ScoreRow? match, ScoreRow? team}) mvps({required bool playerWon}) {
    final winners = playerWon ? ally : enemy;
    final losers = playerWon ? enemy : ally;
    return (
      match: winners.isEmpty ? null : winners.first,
      team: losers.isEmpty ? null : losers.first,
    );
  }

  static ScoreState? fromWire(Object? json) {
    if (json is! Map) return null;
    List<ScoreRow> rows(Object? list) => [
      if (list is List)
        for (final r in list)
          if (ScoreRow.fromWire(r) case final ScoreRow row) row,
    ];
    return ScoreState(
      allySide: TeamSide.fromWire(json['allySide']) ?? TeamSide.attack,
      ally: rows(json['ally']),
      enemy: rows(json['enemy']),
      training: json['training'] == true,
      infinite: json['infinite'] == true,
    );
  }

  @override
  bool operator ==(Object other) =>
      other is ScoreState &&
      other.allySide == allySide &&
      other.training == training &&
      other.infinite == infinite &&
      listEquals(other.ally, ally) &&
      listEquals(other.enemy, enemy);

  @override
  int get hashCode => Object.hash(
    allySide,
    training,
    infinite,
    Object.hashAll(ally),
    Object.hashAll(enemy),
  );
}
