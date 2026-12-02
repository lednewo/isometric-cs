import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';
import 'package:isometric_cs/presentation/menu/view_model/menu_state.dart';

class MenuCubit extends Cubit<MenuState> {
  MenuCubit() : super(const MenuState());

  void selectSide(TeamSide side) => emit(MenuState(startingSide: side));
}
