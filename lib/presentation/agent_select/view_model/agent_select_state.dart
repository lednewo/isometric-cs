import 'package:flutter/foundation.dart';
import 'package:isometric_cs/domain/entities/agent_kind.dart';
import 'package:isometric_cs/domain/entities/game_map.dart';

/// Estado da página `assets/webview/selecao.html` na WebView.
enum AgentSelectWebStatus { loading, ready, failure }

@immutable
class AgentSelectState {
  const AgentSelectState({
    this.webStatus = AgentSelectWebStatus.loading,
    this.lockedAgent,
    this.lockedMap,
  });

  final AgentSelectWebStatus webStatus;

  /// Agente travado pelo jogador; `null` enquanto ele escolhe.
  final AgentKind? lockedAgent;

  /// Mapa escolhido depois do agente; `null` = o JS sorteia (e no treino).
  final GameMap? lockedMap;

  AgentSelectState copyWith({
    AgentSelectWebStatus? webStatus,
    AgentKind? lockedAgent,
    GameMap? lockedMap,
  }) => AgentSelectState(
    webStatus: webStatus ?? this.webStatus,
    lockedAgent: lockedAgent ?? this.lockedAgent,
    lockedMap: lockedMap ?? this.lockedMap,
  );

  @override
  bool operator ==(Object other) =>
      other is AgentSelectState &&
      other.webStatus == webStatus &&
      other.lockedAgent == lockedAgent &&
      other.lockedMap == lockedMap;

  @override
  int get hashCode => Object.hash(webStatus, lockedAgent, lockedMap);

  @override
  String toString() =>
      'AgentSelectState(webStatus: ${webStatus.name}, '
      'lockedAgent: ${lockedAgent?.name}, lockedMap: ${lockedMap?.name})';
}
