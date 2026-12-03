import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:isometric_cs/domain/entities/agent_kind.dart';
import 'package:isometric_cs/domain/entities/game_map.dart';
import 'package:isometric_cs/presentation/agent_select/view_model/agent_select_state.dart';

/// Seleção de agentes do modo OFFLINE BOTS.
///
/// Não conhece a WebView: a View repassa para cá os eventos da página
/// (`ready` e `agentLocked`) e navega para a partida quando há agente travado.
class AgentSelectCubit extends Cubit<AgentSelectState> {
  AgentSelectCubit() : super(const AgentSelectState());

  void setWebReady() {
    emit(state.copyWith(webStatus: AgentSelectWebStatus.ready));
  }

  void reportWebFailure() {
    emit(state.copyWith(webStatus: AgentSelectWebStatus.failure));
  }

  /// Volta para `loading`; a View chama `reload()` na WebView.
  void retry() {
    emit(state.copyWith(webStatus: AgentSelectWebStatus.loading));
  }

  /// Agente (e mapa) travados na página. Ignora agente desconhecido e um
  /// segundo travamento; mapa desconhecido vira `null` (o JS sorteia).
  void lockAgent(Object? wireName, [Object? mapWireName]) {
    if (state.lockedAgent != null) return;
    final agent = AgentKind.fromWire(wireName);
    if (agent == null) return;
    emit(
      state.copyWith(
        lockedAgent: agent,
        lockedMap: GameMap.fromWire(mapWireName),
      ),
    );
  }
}
