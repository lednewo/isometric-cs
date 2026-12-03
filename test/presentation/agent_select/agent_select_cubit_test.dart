import 'package:bloc_test/bloc_test.dart';
import 'package:isometric_cs/domain/entities/agent_kind.dart';
import 'package:isometric_cs/domain/entities/game_map.dart';
import 'package:isometric_cs/presentation/agent_select/view_model/agent_select_cubit.dart';
import 'package:isometric_cs/presentation/agent_select/view_model/agent_select_state.dart';

void main() {
  blocTest<AgentSelectCubit, AgentSelectState>(
    'ready, falha e nova tentativa',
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
    'trava o agente uma vez só',
    build: AgentSelectCubit.new,
    act: (cubit) => cubit
      ..lockAgent('arpao')
      ..lockAgent('nevoa'),
    expect: () => const [AgentSelectState(lockedAgent: AgentKind.arpao)],
  );

  blocTest<AgentSelectCubit, AgentSelectState>(
    'ignora agente desconhecido',
    build: AgentSelectCubit.new,
    act: (cubit) => cubit
      ..lockAgent('chefao')
      ..lockAgent(null)
      ..lockAgent(3),
    expect: () => const <AgentSelectState>[],
  );

  blocTest<AgentSelectCubit, AgentSelectState>(
    'trava agente e mapa juntos; mapa desconhecido fica para o sorteio',
    build: AgentSelectCubit.new,
    act: (cubit) => cubit
      ..lockAgent('nevoa', 'refinaria')
      ..lockAgent('arpao', 'canal'),
    expect: () => const [
      AgentSelectState(
        lockedAgent: AgentKind.nevoa,
        lockedMap: GameMap.refinaria,
      ),
    ],
  );

  blocTest<AgentSelectCubit, AgentSelectState>(
    'mapa desconhecido: trava só o agente',
    build: AgentSelectCubit.new,
    act: (cubit) => cubit.lockAgent('faisca', 'lua'),
    expect: () => const [AgentSelectState(lockedAgent: AgentKind.faisca)],
  );
}
