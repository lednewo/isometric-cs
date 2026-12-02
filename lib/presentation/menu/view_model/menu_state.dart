import 'package:flutter/foundation.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';

@immutable
class MenuState {
  const MenuState({this.startingSide = TeamSide.attack});

  final TeamSide startingSide;

  @override
  bool operator ==(Object other) =>
      other is MenuState && other.startingSide == startingSide;

  @override
  int get hashCode => startingSide.hashCode;

  @override
  String toString() => 'MenuState(startingSide: ${startingSide.name})';
}
