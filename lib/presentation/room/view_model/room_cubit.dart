import 'dart:math' as math;

import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:isometric_cs/presentation/room/view_model/room_state.dart';

/// Resposta ao + CONVIDAR numa vaga.
enum RoomInviteResult {
  /// Convidou o primeiro amigo que ainda não estava na sala.
  invited,

  /// Sem amigos na lista.
  noFriends,

  /// Todos os amigos já foram convidados.
  allInvited,

  /// O time já está cheio.
  teamFull,
}

/// Sala personalizada: criar, montar os dois times (o jogador, amigos e
/// bots) e sair. O lado do começo (ataque ou defesa) é sorteado na partida.
/// Por enquanto só local; o online entra depois (mesmos métodos).
class RoomCubit extends Cubit<RoomState> {
  RoomCubit({math.Random? random})
    : _random = random ?? math.Random(),
      super(const RoomState());

  final math.Random _random;

  static const String _codeChars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  /// CRIAR SALA: código novo, o jogador no time 1 e o resto vazio.
  void create() {
    final code = List.generate(
      6,
      (_) => _codeChars[_random.nextInt(_codeChars.length)],
    ).join();
    emit(RoomState(code: code, teamOne: const [RoomSlot.me()]));
  }

  /// SAIR DA SALA.
  void leave() => emit(const RoomState());

  /// TROCAR DE TIME (se o outro time tiver vaga).
  bool swapTeam() {
    if (!state.open) return false;
    final to = state.myTeam.other;
    if (state.isFull(to)) return false;
    final from = state.team(state.myTeam)
        .where((s) => s.kind != RoomSlotKind.me)
        .toList(growable: false);
    final dest = [const RoomSlot.me(), ...state.team(to)];
    emit(
      to == RoomTeam.one
          ? state.copyWith(myTeam: to, teamOne: dest, teamTwo: from)
          : state.copyWith(myTeam: to, teamOne: from, teamTwo: dest),
    );
    return true;
  }

  /// + BOT numa vaga do time.
  void addBot(RoomTeam team) => _add(team, const RoomSlot.bot());

  /// + CONVIDAR: chama o primeiro amigo que ainda não está na sala.
  RoomInviteResult invite(RoomTeam team, List<String> friends) {
    if (state.isFull(team)) return RoomInviteResult.teamFull;
    if (friends.isEmpty) return RoomInviteResult.noFriends;
    final invited = state.invited;
    final next = friends.where((f) => !invited.contains(f));
    if (next.isEmpty) return RoomInviteResult.allInvited;
    _add(team, RoomSlot.friend(next.first));
    return RoomInviteResult.invited;
  }

  /// TIRAR a vaga `index` do time (o dono não sai).
  void removeAt(RoomTeam team, int index) {
    final slots = state.team(team);
    if (index < 0 || index >= slots.length) return;
    if (slots[index].kind == RoomSlotKind.me) return;
    final next = [...slots]..removeAt(index);
    _set(team, next);
  }

  void _add(RoomTeam team, RoomSlot slot) {
    if (!state.open || state.isFull(team)) return;
    _set(team, [...state.team(team), slot]);
  }

  void _set(RoomTeam team, List<RoomSlot> slots) => emit(
    team == RoomTeam.one
        ? state.copyWith(teamOne: List.unmodifiable(slots))
        : state.copyWith(teamTwo: List.unmodifiable(slots)),
  );
}
