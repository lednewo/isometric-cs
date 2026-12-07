import 'package:flutter/foundation.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';

/// Quem ocupa uma vaga da sala.
enum RoomSlotKind {
  /// O dono da sala (o próprio jogador).
  me,

  /// Bot que completa a vaga.
  bot,

  /// Amigo convidado (entra de verdade quando o online estiver no ar).
  friend,
}

/// Uma vaga ocupada.
@immutable
class RoomSlot {
  const RoomSlot.me() : kind = RoomSlotKind.me, friendId = null;
  const RoomSlot.bot() : kind = RoomSlotKind.bot, friendId = null;
  const RoomSlot.friend(String this.friendId) : kind = RoomSlotKind.friend;

  final RoomSlotKind kind;

  /// `NOME#1234` do amigo convidado.
  final String? friendId;

  @override
  bool operator ==(Object other) =>
      other is RoomSlot && other.kind == kind && other.friendId == friendId;

  @override
  int get hashCode => Object.hash(kind, friendId);

  @override
  String toString() => friendId == null ? kind.name : '${kind.name}($friendId)';
}

/// Sala personalizada. `code == null`: nenhuma sala aberta.
@immutable
class RoomState {
  const RoomState({
    this.code,
    this.mySide = TeamSide.attack,
    this.attack = const [],
    this.defense = const [],
  });

  /// Vagas por time.
  static const int slotsPerTeam = 5;

  /// Código de 6 letras/números (sem 0, O, 1 e I para não confundir).
  final String? code;

  /// Time do dono da sala.
  final TeamSide mySide;

  final List<RoomSlot> attack;
  final List<RoomSlot> defense;

  bool get open => code != null;

  List<RoomSlot> team(TeamSide side) =>
      side == TeamSide.attack ? attack : defense;

  bool isFull(TeamSide side) => team(side).length >= slotsPerTeam;

  /// Amigos já convidados (nos dois times).
  Set<String> get invited => {
    for (final s in [...attack, ...defense])
      if (s.friendId != null) s.friendId!,
  };

  RoomState copyWith({
    String? code,
    TeamSide? mySide,
    List<RoomSlot>? attack,
    List<RoomSlot>? defense,
  }) => RoomState(
    code: code ?? this.code,
    mySide: mySide ?? this.mySide,
    attack: attack ?? this.attack,
    defense: defense ?? this.defense,
  );

  @override
  bool operator ==(Object other) =>
      other is RoomState &&
      other.code == code &&
      other.mySide == mySide &&
      listEquals(other.attack, attack) &&
      listEquals(other.defense, defense);

  @override
  int get hashCode => Object.hash(
    code,
    mySide,
    Object.hashAll(attack),
    Object.hashAll(defense),
  );

  @override
  String toString() =>
      'RoomState(code: $code, mySide: ${mySide.name}, attack: $attack, '
      'defense: $defense)';
}
