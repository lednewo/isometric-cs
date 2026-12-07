import 'dart:async';
import 'dart:math';

import 'package:bloc_test/bloc_test.dart';
import 'package:fake_async/fake_async.dart';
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

  test('travar: mostra o time e, na partida, abre a votação do mapa', () {
    fakeAsync((async) {
      final cubit = AgentSelectCubit(random: _FixedRandom(0))
        ..start(mode: GameMode.offlineBots);
      cubit
        ..selectAgent(AgentKind.arpao)
        ..lock();
      expect(cubit.state.phase, AgentSelectPhase.locked);
      // Travado: não troca mais de agente nem trava de novo.
      cubit
        ..selectAgent(AgentKind.aurora)
        ..lock();
      expect(cubit.state.current, AgentKind.arpao);
      async.elapse(AgentSelectCubit.teamDelay);
      expect(cubit.state.phase, AgentSelectPhase.choosingMap);
      expect(cubit.state.voteSecondsLeft, mapVoteSeconds);
      // O voto pode mudar até o fim; o lado é opcional fora da sala.
      cubit
        ..pickMap(GameMap.canal)
        ..pickMap(GameMap.refinaria)
        ..pickSide(TeamSide.defense);
      async.elapse(const Duration(seconds: mapVoteSeconds - 1));
      expect(cubit.state.voteSecondsLeft, 1);
      expect(cubit.state.mapConfirmed, isFalse);
      async.elapse(const Duration(seconds: 1));
      // Fim: resultado na tela, voto e lado travados.
      expect(cubit.state.mapConfirmed, isTrue);
      expect(cubit.state.chosenMap, GameMap.refinaria);
      expect(cubit.state.chosenSide, TeamSide.defense);
      expect(cubit.state.lockedAgent, isNull, reason: 'mostrando o resultado');
      cubit
        ..pickMap(GameMap.porto)
        ..pickSide(TeamSide.attack);
      expect(cubit.state.chosenMap, GameMap.refinaria);
      async.elapse(AgentSelectCubit.resultDelay);
      expect(cubit.state.lockedAgent, AgentKind.arpao);
      expect(cubit.state.lockedMap, GameMap.refinaria);
      unawaited(cubit.close());
      async.flushMicrotasks();
    });
  });

  test('votação sem voto: mapa e lado sorteados', () {
    fakeAsync((async) {
      final cubit = AgentSelectCubit(random: _FixedRandom(1))
        ..start(mode: GameMode.offlineBots)
        ..lock();
      async.elapse(
        AgentSelectCubit.teamDelay +
            const Duration(seconds: mapVoteSeconds) +
            AgentSelectCubit.resultDelay,
      );
      expect(cubit.state.lockedMap, GameMap.values[1]);
      expect(cubit.state.chosenSide, TeamSide.values[1]);
      unawaited(cubit.close());
      async.flushMicrotasks();
    });
  });

  test('sala personalizada: o lado é sempre sorteado', () {
    fakeAsync((async) {
      final cubit = AgentSelectCubit(random: _FixedRandom(0))
        ..start(mode: GameMode.customRoom)
        ..lock();
      expect(cubit.sideIsDrawn, isTrue);
      async.elapse(AgentSelectCubit.teamDelay);
      cubit
        ..pickMap(GameMap.selva)
        ..pickSide(TeamSide.defense);
      expect(cubit.state.chosenSide, isNull, reason: 'não escolhe o lado');
      async.elapse(const Duration(seconds: mapVoteSeconds));
      expect(cubit.state.chosenMap, GameMap.selva);
      expect(cubit.state.chosenSide, TeamSide.values[0]);
      unawaited(cubit.close());
      async.flushMicrotasks();
    });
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

/// `nextInt` sempre devolve [value] (limitado a `max - 1`).
class _FixedRandom implements Random {
  _FixedRandom(this.value);

  final int value;

  @override
  int nextInt(int max) => value < max ? value : max - 1;

  @override
  double nextDouble() => 0;

  @override
  bool nextBool() => false;
}
