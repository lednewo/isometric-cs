import 'package:bloc_test/bloc_test.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:isometric_cs/domain/entities/agent_kind.dart';
import 'package:isometric_cs/domain/entities/game_map.dart';
import 'package:isometric_cs/domain/entities/game_mode.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';
import 'package:isometric_cs/presentation/agent_select/view_model/agent_select_cubit.dart';
import 'package:isometric_cs/presentation/agent_select/view_model/agent_select_state.dart';

void main() {
  blocTest<AgentSelectCubit, AgentSelectState>(
    'prévia: ready, falha e nova tentativa',
    build: AgentSelectCubit.new,
    act: (cubit) => cubit
      ..reportWebFailure()
      ..retry()
      ..setWebReady(),
    expect: () => const [
      AgentSelectState(webStatus: AgentSelectWebStatus.failure),
      AgentSelectState(),
      AgentSelectState(webStatus: AgentSelectWebStatus.ready),
    ],
  );

  blocTest<AgentSelectCubit, AgentSelectState>(
    'escolhe agente e habilidade; trocar de agente volta para a Q',
    build: AgentSelectCubit.new,
    act: (cubit) => cubit
      ..selectAbility(2)
      ..selectAbility(2)
      ..selectAbility(9)
      ..selectAbility(-1)
      ..selectAgent(AgentKind.nevoa)
      ..selectAgent(AgentKind.nevoa),
    expect: () => const [
      AgentSelectState(abilityIndex: 2),
      AgentSelectState(current: AgentKind.nevoa),
    ],
  );

  test('travar: mostra o time e, na partida, vai para o mapa', () async {
    final cubit = AgentSelectCubit()..start(mode: GameMode.offlineBots);
    addTearDown(cubit.close);
    cubit
      ..selectAgent(AgentKind.arpao)
      ..lock();
    expect(cubit.state.phase, AgentSelectPhase.locked);
    // Travado: não troca mais de agente nem trava de novo.
    cubit
      ..selectAgent(AgentKind.aurora)
      ..lock();
    expect(cubit.state.current, AgentKind.arpao);
    await Future<void>.delayed(AgentSelectCubit.teamDelay);
    expect(cubit.state.phase, AgentSelectPhase.choosingMap);
    expect(cubit.state.lockedAgent, isNull, reason: 'falta o mapa');
    // JOGAR sem mapa marcado não faz nada.
    cubit.confirmMap();
    expect(cubit.state.mapConfirmed, isFalse);
    // Lado só depois do mapa.
    cubit.pickSide(TeamSide.defense);
    expect(cubit.state.chosenSide, isNull, reason: 'falta o mapa');
    cubit
      ..pickMap(GameMap.canal)
      ..pickMap(GameMap.refinaria)
      ..confirmMap();
    expect(cubit.state.mapConfirmed, isFalse, reason: 'falta o lado');
    cubit
      ..pickSide(TeamSide.defense)
      ..confirmMap();
    expect(cubit.state.mapConfirmed, isTrue);
    cubit
      ..pickMap(GameMap.porto)
      ..pickSide(TeamSide.attack);
    expect(cubit.state.chosenMap, GameMap.refinaria, reason: 'já confirmado');
    expect(cubit.state.chosenSide, TeamSide.defense);
    await Future<void>.delayed(AgentSelectCubit.playDelay);
    expect(cubit.state.lockedAgent, AgentKind.arpao);
    expect(cubit.state.lockedMap, GameMap.refinaria);
  });

  test('treino: depois do time abre direto, sem mapa', () async {
    final cubit = AgentSelectCubit()..start(mode: GameMode.trainingRange);
    addTearDown(cubit.close);
    cubit
      ..selectAgent(AgentKind.ferrolho)
      ..lock();
    await Future<void>.delayed(AgentSelectCubit.teamDelay);
    expect(cubit.state.lockedAgent, AgentKind.ferrolho);
    expect(cubit.state.lockedMap, isNull);
  });

  test('galeria: não trava e não tem cronômetro', () async {
    final cubit = AgentSelectCubit()
      ..start(mode: GameMode.offlineBots, browseOnly: true);
    addTearDown(cubit.close);
    cubit.lock();
    expect(cubit.state.phase, AgentSelectPhase.picking);
    cubit.selectAgent(AgentKind.aurora);
    expect(cubit.state.current, AgentKind.aurora);
  });

  test('cronômetro: desce um por segundo', () async {
    final cubit = AgentSelectCubit()..start(mode: GameMode.offlineBots);
    addTearDown(cubit.close);
    await Future<void>.delayed(const Duration(milliseconds: 1100));
    expect(cubit.state.secondsLeft, agentPickSeconds - 1);
    expect(cubit.state.phase, AgentSelectPhase.picking);
  });
}
