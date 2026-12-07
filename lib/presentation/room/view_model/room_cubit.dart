import 'dart:math' as math;

import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';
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

/// Sala personalizada: criar, montar os times (o jogador, amigos e bots) e
/// sair. Por enquanto só local; o online entra depois (mesmos métodos).
class RoomCubit extends Cubit<RoomState> {
  RoomCubit({math.Random? random})
    : _random = random ?? math.Random(),
      super(const RoomState());

  final math.Random _random;

  static const String _codeChars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  /// CRIAR SALA: código novo, o jogador no ataque e o resto vazio.
  void create() {
    final code = List.generate(
      6,
      (_) => _codeChars[_random.nextInt(_codeChars.length)],
    ).join();
    emit(RoomState(code: code, attack: const [RoomSlot.me()]));
  }

  /// SAIR DA SALA.
  void leave() => emit(const RoomState());

  /// TROCAR DE LADO (se o outro time tiver vaga).
  bool swapSide() {
    if (!state.open) return false;
    final to = state.mySide == TeamSide.attack
        ? TeamSide.defense
        : TeamSide.attack;
    if (state.isFull(to)) return false;
    final from = state.team(state.mySide)
        .where((s) => s.kind != RoomSlotKind.me)
        .toList(growable: false);
    final dest = [const RoomSlot.me(), ...state.team(to)];
    emit(
      to == TeamSide.attack
          ? state.copyWith(mySide: to, attack: dest, defense: from)
          : state.copyWith(mySide: to, attack: from, defense: dest),
    );
    return true;
  }

  /// + BOT numa vaga do time.
  void addBot(TeamSide side) => _add(side, const RoomSlot.bot());

  /// + CONVIDAR: chama o primeiro amigo que ainda não está na sala.
  RoomInviteResult invite(TeamSide side, List<String> friends) {
    if (state.isFull(side)) return RoomInviteResult.teamFull;
    if (friends.isEmpty) return RoomInviteResult.noFriends;
    final invited = state.invited;
    final next = friends.where((f) => !invited.contains(f));
    if (next.isEmpty) return RoomInviteResult.allInvited;
    _add(side, RoomSlot.friend(next.first));
    return RoomInviteResult.invited;
  }

  /// TIRAR a vaga `index` do time (o dono não sai).
  void removeAt(TeamSide side, int index) {
    final team = state.team(side);
    if (index < 0 || index >= team.length) return;
    if (team[index].kind == RoomSlotKind.me) return;
    final next = [...team]..removeAt(index);
    _set(side, next);
  }

  void _add(TeamSide side, RoomSlot slot) {
    if (!state.open || state.isFull(side)) return;
    _set(side, [...state.team(side), slot]);
  }

  void _set(TeamSide side, List<RoomSlot> team) => emit(
    side == TeamSide.attack
        ? state.copyWith(attack: List.unmodifiable(team))
        : state.copyWith(defense: List.unmodifiable(team)),
  );
}
