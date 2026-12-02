import 'package:bloc_test/bloc_test.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';
import 'package:isometric_cs/presentation/menu/view_model/menu_cubit.dart';
import 'package:isometric_cs/presentation/menu/view_model/menu_state.dart';

void main() {
  blocTest<MenuCubit, MenuState>(
    'selectSide troca o lado inicial',
    build: MenuCubit.new,
    act: (cubit) => cubit.selectSide(TeamSide.defense),
    expect: () => [const MenuState(startingSide: TeamSide.defense)],
  );
}
