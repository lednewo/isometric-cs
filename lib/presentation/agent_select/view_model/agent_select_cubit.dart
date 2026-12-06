import 'dart:async';

import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:isometric_cs/domain/entities/agent_kind.dart';
import 'package:isometric_cs/domain/entities/game_map.dart';
import 'package:isometric_cs/domain/entities/game_mode.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';
import 'package:isometric_cs/presentation/agent_select/view_model/agent_select_state.dart';

/// Seleção de agentes: escolha, cronômetro de 30 s, travar, time e mapa.
///
/// Não conhece a WebView (ela só mostra o modelo 3D): a View avisa quando a
/// prévia está pronta e navega quando há agente travado. Na galeria
/// ([browseOnly]) não há cronômetro nem como travar.
class AgentSelectCubit extends Cubit<AgentSelectState> {
  AgentSelectCubit() : super(const AgentSelectState());

  /// Quanto o time aparece antes do mapa (ou do treino abrir).
  static const Duration teamDelay = Duration(milliseconds: 2300);

  /// Pausa depois de JOGAR, antes de abrir a partida.
  static const Duration playDelay = Duration(milliseconds: 250);

  GameMode _mode = GameMode.offlineBots;
  bool _browseOnly = false;
  Timer? _ticker;
  Timer? _advance;

  GameMode get mode => _mode;
  bool get browseOnly => _browseOnly;

  /// Começa a seleção (o cronômetro só corre fora da galeria).
  void start({required GameMode mode, bool browseOnly = false}) {
    _mode = mode;
    _browseOnly = browseOnly;
    _ticker?.cancel();
    if (browseOnly) return;
    _ticker = Timer.periodic(const Duration(seconds: 1), (_) => _tick());
  }

  void _tick() {
    if (state.phase != AgentSelectPhase.picking) return;
    final left = state.secondsLeft - 1;
    emit(state.copyWith(secondsLeft: left));
    if (left <= 0) lock();
  }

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

  /// Troca o agente na tela (só enquanto escolhe).
  void selectAgent(AgentKind agent) {
    if (state.phase != AgentSelectPhase.picking || agent == state.current) {
      return;
    }
    emit(state.copyWith(current: agent, abilityIndex: 0));
  }

  /// Abre a habilidade [index] (0 a 3) no painel; valor inválido é ignorado.
  void selectAbility(int index) {
    if (index < 0 || index > 3 || index == state.abilityIndex) return;
    emit(state.copyWith(abilityIndex: index));
  }

  /// Trava o agente (botão ou fim do cronômetro). Não trava na galeria nem
  /// duas vezes. No treino abre o treino depois do time; na partida segue
  /// para a escolha do mapa.
  void lock() {
    if (_browseOnly || state.phase != AgentSelectPhase.picking) return;
    _ticker?.cancel();
    emit(state.copyWith(phase: AgentSelectPhase.locked));
    _advance?.cancel();
    _advance = Timer(teamDelay, () {
      if (_mode == GameMode.trainingRange) {
        emit(state.copyWith(lockedAgent: state.current));
      } else {
        emit(state.copyWith(phase: AgentSelectPhase.choosingMap));
      }
    });
  }

  /// Marca o mapa (antes de JOGAR); ignorado fora da escolha do mapa.
  void pickMap(GameMap map) {
    if (state.phase != AgentSelectPhase.choosingMap || state.mapConfirmed) {
      return;
    }
    emit(state.copyWith(chosenMap: map));
  }

  /// Marca o lado do começo (depois do mapa, antes de JOGAR).
  void pickSide(TeamSide side) {
    if (state.phase != AgentSelectPhase.choosingMap ||
        state.mapConfirmed ||
        state.chosenMap == null) {
      return;
    }
    emit(state.copyWith(chosenSide: side));
  }

  /// JOGAR: abre a partida com o mapa e o lado marcados.
  void confirmMap() {
    final map = state.chosenMap;
    if (state.phase != AgentSelectPhase.choosingMap ||
        state.mapConfirmed ||
        map == null ||
        state.chosenSide == null) {
      return;
    }
    emit(state.copyWith(mapConfirmed: true));
    _advance?.cancel();
    _advance = Timer(playDelay, () {
      emit(state.copyWith(lockedAgent: state.current, lockedMap: map));
    });
  }

  @override
  Future<void> close() {
    _ticker?.cancel();
    _advance?.cancel();
    return super.close();
  }
}
