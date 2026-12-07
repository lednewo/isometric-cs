import 'package:flutter/foundation.dart';
import 'package:isometric_cs/domain/entities/game_mode.dart';
import 'package:isometric_cs/domain/entities/menu_tab.dart';

@immutable
class MenuState {
  const MenuState({this.mode, this.tab = MenuTab.play});

  /// Modo escolhido no menu; `null` até o jogador tocar em um.
  final GameMode? mode;

  /// Aba aberta (INÍCIO, MULTIPLAYER ou AMIGOS).
  final MenuTab tab;

  @override
  bool operator ==(Object other) =>
      other is MenuState && other.mode == mode && other.tab == tab;

  @override
  int get hashCode => Object.hash(mode, tab);

  @override
  String toString() => 'MenuState(mode: ${mode?.name}, tab: ${tab.name})';
}
