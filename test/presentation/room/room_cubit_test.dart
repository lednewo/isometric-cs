import 'dart:math' as math;

import 'package:flutter_test/flutter_test.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';
import 'package:isometric_cs/presentation/room/view_model/room_cubit.dart';
import 'package:isometric_cs/presentation/room/view_model/room_state.dart';

void main() {
  RoomCubit created() => RoomCubit(random: math.Random(7))..create();

  test('criar sala: código de 6 e o jogador no ataque', () {
    final cubit = created();
    expect(cubit.state.code, matches(RegExp(r'^[A-HJ-NP-Z2-9]{6}$')));
    expect(cubit.state.mySide, TeamSide.attack);
    expect(cubit.state.attack, [const RoomSlot.me()]);
    expect(cubit.state.defense, isEmpty);
    cubit.leave();
    expect(cubit.state.open, isFalse);
  });

  test('bots e vagas: no máximo 5 por time; o dono não sai', () {
    final cubit = created();
    for (var i = 0; i < 7; i++) {
      cubit.addBot(TeamSide.defense);
    }
    expect(cubit.state.defense.length, RoomState.slotsPerTeam);
    cubit
      ..removeAt(TeamSide.defense, 0)
      ..removeAt(TeamSide.attack, 0);
    expect(cubit.state.defense.length, 4);
    expect(cubit.state.attack, [const RoomSlot.me()]);
  });

  test('trocar de lado leva o dono para o outro time (se tiver vaga)', () {
    final cubit = created()..addBot(TeamSide.attack);
    expect(cubit.swapSide(), isTrue);
    expect(cubit.state.mySide, TeamSide.defense);
    expect(cubit.state.defense.first, const RoomSlot.me());
    expect(cubit.state.attack, [const RoomSlot.bot()]);
    for (var i = 0; i < 4; i++) {
      cubit.addBot(TeamSide.attack);
    }
    expect(cubit.swapSide(), isFalse, reason: 'ataque cheio');
  });

  test('convidar: sem amigos, um por vez, todos já convidados', () {
    final cubit = created();
    expect(cubit.invite(TeamSide.attack, []), RoomInviteResult.noFriends);
    final friends = ['ANA#0001', 'BRUNO#0002'];
    expect(cubit.invite(TeamSide.attack, friends), RoomInviteResult.invited);
    expect(cubit.invite(TeamSide.defense, friends), RoomInviteResult.invited);
    expect(cubit.state.invited, {'ANA#0001', 'BRUNO#0002'});
    expect(
      cubit.invite(TeamSide.defense, friends),
      RoomInviteResult.allInvited,
    );
  });
}
