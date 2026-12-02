import 'package:flutter/foundation.dart';
import 'package:isometric_cs/domain/entities/game_mode.dart';

@immutable
class MenuState {
  const MenuState({this.mode});

  /// Modo escolhido no menu; `null` até o jogador tocar em um.
  final GameMode? mode;

  @override
  bool operator ==(Object other) => other is MenuState && other.mode == mode;

  @override
  int get hashCode => mode.hashCode;

  @override
  String toString() => 'MenuState(mode: ${mode?.name})';
}
