import 'package:flutter/foundation.dart';
import 'package:isometric_cs/domain/entities/agent_kind.dart';

/// Estado da página `assets/webview/selecao.html` na WebView.
enum AgentSelectWebStatus { loading, ready, failure }

@immutable
class AgentSelectState {
  const AgentSelectState({
    this.webStatus = AgentSelectWebStatus.loading,
    this.lockedAgent,
  });

  final AgentSelectWebStatus webStatus;

  /// Agente travado pelo jogador; `null` enquanto ele escolhe.
  final AgentKind? lockedAgent;

  AgentSelectState copyWith({
    AgentSelectWebStatus? webStatus,
    AgentKind? lockedAgent,
  }) => AgentSelectState(
    webStatus: webStatus ?? this.webStatus,
    lockedAgent: lockedAgent ?? this.lockedAgent,
  );

  @override
  bool operator ==(Object other) =>
      other is AgentSelectState &&
      other.webStatus == webStatus &&
      other.lockedAgent == lockedAgent;

  @override
  int get hashCode => Object.hash(webStatus, lockedAgent);

  @override
  String toString() =>
      'AgentSelectState(webStatus: ${webStatus.name}, '
      'lockedAgent: ${lockedAgent?.name})';
}
