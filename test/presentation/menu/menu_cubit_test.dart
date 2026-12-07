import 'package:bloc_test/bloc_test.dart';
import 'package:isometric_cs/domain/entities/game_mode.dart';
import 'package:isometric_cs/domain/entities/menu_tab.dart';
import 'package:isometric_cs/presentation/menu/view_model/menu_cubit.dart';
import 'package:isometric_cs/presentation/menu/view_model/menu_state.dart';

void main() {
  blocTest<MenuCubit, MenuState>(
    'selectMode escolhe o modo',
    build: MenuCubit.new,
    act: (cubit) => cubit.selectMode(GameMode.offlineBots),
    expect: () => [const MenuState(mode: GameMode.offlineBots)],
  );

  blocTest<MenuCubit, MenuState>(
    'selectMode troca para o Estande de Treino',
    build: MenuCubit.new,
    act: (cubit) => cubit
      ..selectMode(GameMode.offlineBots)
      ..selectMode(GameMode.trainingRange),
    expect: () => [
      const MenuState(mode: GameMode.offlineBots),
      const MenuState(mode: GameMode.trainingRange),
    ],
  );

  blocTest<MenuCubit, MenuState>(
    'selectTab troca a aba e mantém o modo escolhido',
    build: MenuCubit.new,
    act: (cubit) => cubit
      ..selectMode(GameMode.offlineBots)
      ..selectTab(MenuTab.friends),
    expect: () => [
      const MenuState(mode: GameMode.offlineBots),
      const MenuState(mode: GameMode.offlineBots, tab: MenuTab.friends),
    ],
  );
}
