import 'package:flutter/foundation.dart';
import 'package:isometric_cs/domain/entities/game_mode.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';

@immutable
class MenuState {
  const MenuState({this.startingSide = TeamSide.attack, this.mode});

  final TeamSide startingSide;

  /// Modo escolhido no menu; `null` até o jogador tocar em um.
  final GameMode? mode;

  MenuState copyWith({TeamSide? startingSide, GameMode? mode}) => MenuState(
    startingSide: startingSide ?? this.startingSide,
    mode: mode ?? this.mode,
  );

  @override
  bool operator ==(Object other) =>
      other is MenuState &&
      other.startingSide == startingSide &&
      other.mode == mode;

  @override
  int get hashCode => Object.hash(startingSide, mode);

  @override
  String toString() =>
      'MenuState(startingSide: ${startingSide.name}, mode: ${mode?.name})';
}
