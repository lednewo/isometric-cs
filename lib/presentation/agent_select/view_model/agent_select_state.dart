import 'package:flutter/foundation.dart';
import 'package:isometric_cs/domain/entities/agent_kind.dart';
import 'package:isometric_cs/domain/entities/game_map.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';

/// Estado da prévia 3D (`assets/webview/preview.html`) na WebView.
enum AgentSelectWebStatus { loading, ready, failure }

/// Em que ponto da seleção o jogador está.
enum AgentSelectPhase {
  /// Escolhendo o agente (com o cronômetro correndo, fora da galeria).
  picking,

  /// Agente travado: o time aparece por um instante.
  locked,

  /// Escolhendo o mapa (só na partida).
  choosingMap,
}

/// Tempo para escolher o agente, em segundos.
const int agentPickSeconds = 30;

@immutable
class AgentSelectState {
  const AgentSelectState({
    this.webStatus = AgentSelectWebStatus.loading,
    this.current = AgentKind.faisca,
    this.abilityIndex = 0,
    this.phase = AgentSelectPhase.picking,
    this.secondsLeft = agentPickSeconds,
    this.chosenMap,
    this.chosenSide,
    this.mapConfirmed = false,
    this.lockedAgent,
    this.lockedMap,
  });

  final AgentSelectWebStatus webStatus;

  /// Agente na tela (ainda não travado).
  final AgentKind current;

  /// Habilidade aberta no painel (0 a 3 = Q, E, C, X).
  final int abilityIndex;
  final AgentSelectPhase phase;

  /// Cronômetro da escolha.
  final int secondsLeft;

  /// Mapa marcado na tela de mapas; `null` até escolher.
  final GameMap? chosenMap;

  /// Lado em que a partida começa (ataque ou defesa), escolhido depois do
  /// mapa; `null` até o jogador escolher.
  final TeamSide? chosenSide;

  /// JOGAR apertado: carregando a partida.
  final bool mapConfirmed;

  /// Resultado: agente travado; `null` enquanto ele escolhe. Quando muda, a
  /// View abre a partida (ou o treino).
  final AgentKind? lockedAgent;

  /// Resultado: mapa escolhido; `null` = o JS sorteia (e no treino).
  final GameMap? lockedMap;

  AgentSelectState copyWith({
    AgentSelectWebStatus? webStatus,
    AgentKind? current,
    int? abilityIndex,
    AgentSelectPhase? phase,
    int? secondsLeft,
    GameMap? chosenMap,
    TeamSide? chosenSide,
    bool? mapConfirmed,
    AgentKind? lockedAgent,
    GameMap? lockedMap,
  }) => AgentSelectState(
    webStatus: webStatus ?? this.webStatus,
    current: current ?? this.current,
    abilityIndex: abilityIndex ?? this.abilityIndex,
    phase: phase ?? this.phase,
    secondsLeft: secondsLeft ?? this.secondsLeft,
    chosenMap: chosenMap ?? this.chosenMap,
    chosenSide: chosenSide ?? this.chosenSide,
    mapConfirmed: mapConfirmed ?? this.mapConfirmed,
    lockedAgent: lockedAgent ?? this.lockedAgent,
    lockedMap: lockedMap ?? this.lockedMap,
  );

  @override
  bool operator ==(Object other) =>
      other is AgentSelectState &&
      other.webStatus == webStatus &&
      other.current == current &&
      other.abilityIndex == abilityIndex &&
      other.phase == phase &&
      other.secondsLeft == secondsLeft &&
      other.chosenMap == chosenMap &&
      other.chosenSide == chosenSide &&
      other.mapConfirmed == mapConfirmed &&
      other.lockedAgent == lockedAgent &&
      other.lockedMap == lockedMap;

  @override
  int get hashCode => Object.hash(
    webStatus,
    current,
    abilityIndex,
    phase,
    secondsLeft,
    chosenMap,
    chosenSide,
    mapConfirmed,
    lockedAgent,
    lockedMap,
  );

  @override
  String toString() =>
      'AgentSelectState(web: ${webStatus.name}, current: ${current.name}, '
      'ability: $abilityIndex, phase: ${phase.name}, left: $secondsLeft, '
      'map: ${chosenMap?.name}, side: ${chosenSide?.name}, '
      'confirmed: $mapConfirmed, '
      'locked: ${lockedAgent?.name}, lockedMap: ${lockedMap?.name})';
}
