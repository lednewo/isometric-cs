import 'dart:math' as math;

import 'package:flutter_test/flutter_test.dart';
import 'package:isometric_cs/presentation/room/view_model/room_cubit.dart';
import 'package:isometric_cs/presentation/room/view_model/room_state.dart';

void main() {
  RoomCubit created() => RoomCubit(random: math.Random(7))..create();

  test('criar sala: código de 6 e o jogador no time 1', () {
    final cubit = created();
    expect(cubit.state.code, matches(RegExp(r'^[A-HJ-NP-Z2-9]{6}$')));
    expect(cubit.state.myTeam, RoomTeam.one);
    expect(cubit.state.teamOne, [const RoomSlot.me()]);
    expect(cubit.state.teamTwo, isEmpty);
    cubit.leave();
    expect(cubit.state.open, isFalse);
  });

  test('bots e vagas: no máximo 5 por time; o dono não sai', () {
    final cubit = created();
    for (var i = 0; i < 7; i++) {
      cubit.addBot(RoomTeam.two);
    }
    expect(cubit.state.teamTwo.length, RoomState.slotsPerTeam);
    cubit
      ..removeAt(RoomTeam.two, 0)
      ..removeAt(RoomTeam.one, 0);
    expect(cubit.state.teamTwo.length, 4);
    expect(cubit.state.teamOne, [const RoomSlot.me()]);
  });

  test('trocar de time leva o dono para o outro time (se tiver vaga)', () {
    final cubit = created()..addBot(RoomTeam.one);
    expect(cubit.swapTeam(), isTrue);
    expect(cubit.state.myTeam, RoomTeam.two);
    expect(cubit.state.teamTwo.first, const RoomSlot.me());
    expect(cubit.state.teamOne, [const RoomSlot.bot()]);
    for (var i = 0; i < 4; i++) {
      cubit.addBot(RoomTeam.one);
    }
    expect(cubit.swapTeam(), isFalse, reason: 'time 1 cheio');
  });

  test('convidar: sem amigos, um por vez, todos já convidados', () {
    final cubit = created();
    expect(cubit.invite(RoomTeam.one, []), RoomInviteResult.noFriends);
    final friends = ['ANA#0001', 'BRUNO#0002'];
    expect(cubit.invite(RoomTeam.one, friends), RoomInviteResult.invited);
    expect(cubit.invite(RoomTeam.two, friends), RoomInviteResult.invited);
    expect(cubit.state.invited, {'ANA#0001', 'BRUNO#0002'});
    expect(
      cubit.invite(RoomTeam.two, friends),
      RoomInviteResult.allInvited,
    );
  });
}
