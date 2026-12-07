import 'package:flutter/foundation.dart';

/// Os dois times da sala. Quem começa no ataque ou na defesa é sorteado
/// quando a partida começa.
enum RoomTeam {
  one,
  two;

  RoomTeam get other => this == one ? two : one;
}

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
    this.myTeam = RoomTeam.one,
    this.teamOne = const [],
    this.teamTwo = const [],
  });

  /// Vagas por time.
  static const int slotsPerTeam = 5;

  /// Código de 6 letras/números (sem 0, O, 1 e I para não confundir).
  final String? code;

  /// Time do dono da sala.
  final RoomTeam myTeam;

  final List<RoomSlot> teamOne;
  final List<RoomSlot> teamTwo;

  bool get open => code != null;

  List<RoomSlot> team(RoomTeam team) =>
      team == RoomTeam.one ? teamOne : teamTwo;

  bool isFull(RoomTeam team) => this.team(team).length >= slotsPerTeam;

  /// Amigos já convidados (nos dois times).
  Set<String> get invited => {
    for (final s in [...teamOne, ...teamTwo])
      if (s.friendId != null) s.friendId!,
  };

  RoomState copyWith({
    String? code,
    RoomTeam? myTeam,
    List<RoomSlot>? teamOne,
    List<RoomSlot>? teamTwo,
  }) => RoomState(
    code: code ?? this.code,
    myTeam: myTeam ?? this.myTeam,
    teamOne: teamOne ?? this.teamOne,
    teamTwo: teamTwo ?? this.teamTwo,
  );

  @override
  bool operator ==(Object other) =>
      other is RoomState &&
      other.code == code &&
      other.myTeam == myTeam &&
      listEquals(other.teamOne, teamOne) &&
      listEquals(other.teamTwo, teamTwo);

  @override
  int get hashCode => Object.hash(
    code,
    myTeam,
    Object.hashAll(teamOne),
    Object.hashAll(teamTwo),
  );

  @override
  String toString() =>
      'RoomState(code: $code, myTeam: ${myTeam.name}, teamOne: $teamOne, '
      'teamTwo: $teamTwo)';
}
