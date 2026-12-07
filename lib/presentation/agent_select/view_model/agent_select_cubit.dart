import 'dart:async';
import 'dart:math';

import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:isometric_cs/domain/entities/agent_kind.dart';
import 'package:isometric_cs/domain/entities/game_map.dart';
import 'package:isometric_cs/domain/entities/game_mode.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';
import 'package:isometric_cs/presentation/agent_select/view_model/agent_select_state.dart';

/// Seleção de agentes: escolha, cronômetro de 30 s, travar, time e a
/// votação do mapa (5 s; só o jogador vota, bots não votam).
///
/// Não conhece a WebView (ela só mostra o modelo 3D): a View avisa quando a
/// prévia está pronta e navega quando há agente travado. Na galeria
/// ([browseOnly]) não há cronômetro nem como travar.
class AgentSelectCubit extends Cubit<AgentSelectState> {
  AgentSelectCubit({Random? random})
    : _random = random ?? Random(),
      super(const AgentSelectState());

  final Random _random;

  /// Quanto o time aparece antes do mapa (ou do treino abrir).
  static const Duration teamDelay = Duration(milliseconds: 2300);

  /// Quanto o resultado da votação (mapa e lado) fica na tela antes de abrir
  /// a partida.
  static const Duration resultDelay = Duration(milliseconds: 1800);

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

  /// Na sala personalizada o lado do começo é sempre sorteado.
  bool get sideIsDrawn => _mode == GameMode.customRoom;

  void _voteTick() {
    if (state.phase != AgentSelectPhase.choosingMap || state.mapConfirmed) {
      _ticker?.cancel();
      return;
    }
    final left = state.voteSecondsLeft - 1;
    emit(state.copyWith(voteSecondsLeft: left));
    if (left <= 0) _endVote();
  }

  /// Fim da votação: o mapa mais votado (sem voto, sorteado) e o lado
  /// (sorteado na sala ou se o jogador não escolheu). Mostra o resultado e
  /// depois abre a partida.
  void _endVote() {
    _ticker?.cancel();
    final maps = GameMap.values;
    final sides = TeamSide.values;
    final map = state.chosenMap ?? maps[_random.nextInt(maps.length)];
    final picked = sideIsDrawn ? null : state.chosenSide;
    final side = picked ?? sides[_random.nextInt(sides.length)];
    emit(
      state.copyWith(
        chosenMap: map,
        chosenSide: side,
        voteSecondsLeft: 0,
        mapConfirmed: true,
      ),
    );
    _advance?.cancel();
    _advance = Timer(resultDelay, () {
      emit(state.copyWith(lockedAgent: state.current, lockedMap: map));
    });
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
        emit(
          state.copyWith(
            phase: AgentSelectPhase.choosingMap,
            voteSecondsLeft: mapVoteSeconds,
          ),
        );
        _ticker?.cancel();
        _ticker = Timer.periodic(
          const Duration(seconds: 1),
          (_) => _voteTick(),
        );
      }
    });
  }

  /// Vota no mapa (dá para trocar o voto até o fim); ignorado fora da
  /// votação.
  void pickMap(GameMap map) {
    if (state.phase != AgentSelectPhase.choosingMap || state.mapConfirmed) {
      return;
    }
    emit(state.copyWith(chosenMap: map));
  }

  /// Marca o lado do começo (opcional, só fora da sala personalizada).
  void pickSide(TeamSide side) {
    if (sideIsDrawn ||
        state.phase != AgentSelectPhase.choosingMap ||
        state.mapConfirmed) {
      return;
    }
    emit(state.copyWith(chosenSide: side));
  }

  @override
  Future<void> close() {
    _ticker?.cancel();
    _advance?.cancel();
    return super.close();
  }
}
