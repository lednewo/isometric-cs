import 'dart:math' as math;

import 'package:flutter_test/flutter_test.dart';
import 'package:isometric_cs/domain/entities/player_id.dart';
import 'package:isometric_cs/domain/entities/profile_avatar.dart';
import 'package:isometric_cs/presentation/friends/view_model/friends_cubit.dart';
import 'package:isometric_cs/presentation/friends/view_model/friends_state.dart';

import '../../helpers/memory_storage.dart';

void main() {
  late MemoryStorage storage;

  setUp(() => storage = MemoryStorage());

  Future<FriendsCubit> loaded() async {
    final cubit = FriendsCubit(storage, random: math.Random(1));
    await cubit.load();
    return cubit;
  }

  test('primeira vez: cria JOGADOR#NNNN e guarda', () async {
    final cubit = await loaded();
    final me = cubit.state.me!;
    expect(me.name, 'JOGADOR');
    expect(me.tag, matches(RegExp(r'^[0-9]{4}$')));
    expect(storage.values[FriendsCubit.keyTag], me.tag);
    // Abrir de novo mantém o mesmo ID.
    final again = await loaded();
    expect(again.state.me, me);
  });

  test('enviar solicitação: valida formato, próprio ID e repetidos', () async {
    final cubit = await loaded();
    final me = cubit.state.me!;
    expect(await cubit.sendRequest('amigo'), FriendRequestResult.invalid);
    expect(await cubit.sendRequest(me.wire), FriendRequestResult.self);
    expect(await cubit.sendRequest('amigo#1234'), FriendRequestResult.sent);
    expect(cubit.state.outgoing, ['AMIGO#1234']);
    expect(cubit.state.lastResult, FriendRequestResult.sent);
    expect(
      await cubit.sendRequest('AMIGO#1234'),
      FriendRequestResult.alreadySent,
    );
    expect(storage.values[FriendsCubit.keyOutgoing], ['AMIGO#1234']);
    await cubit.cancel('AMIGO#1234');
    expect(cubit.state.outgoing, isEmpty);
    cubit.clearResult();
    expect(cubit.state.lastResult, isNull);
  });

  test('aceitar, recusar e remover', () async {
    storage.values[FriendsCubit.keyIncoming] = ['ANA#0001', 'BRUNO#0002'];
    final cubit = await loaded();
    await cubit.accept('ANA#0001');
    await cubit.decline('BRUNO#0002');
    expect(cubit.state.incoming, isEmpty);
    expect(cubit.state.friends, ['ANA#0001']);
    expect(
      await cubit.sendRequest('ANA#0001'),
      FriendRequestResult.alreadyFriend,
    );
    await cubit.remove('ANA#0001');
    expect(cubit.state.friends, isEmpty);
  });

  test('mudar nome: 3 a 16 de letras, números e _', () async {
    final cubit = await loaded();
    final tag = cubit.state.me!.tag;
    expect(await cubit.rename('ab'), isFalse);
    expect(await cubit.rename('carlos_1'), isTrue);
    expect(cubit.state.me, PlayerId(name: 'CARLOS_1', tag: tag));
  });

  test('foto de perfil: padrão Faísca, troca e fica salva', () async {
    final cubit = await loaded();
    expect(cubit.state.avatar, ProfileAvatar.fallback);
    await cubit.setAvatar('ability:bear');
    expect(cubit.state.avatar.name, 'Ursa Menor');
    await cubit.setAvatar('nada');
    expect(cubit.state.avatar.id, 'ability:bear', reason: 'id desconhecido');
    final again = await loaded();
    expect(again.state.avatar.id, 'ability:bear');
  });

  test('PlayerId: lê e escreve NOME#1234', () {
    expect(PlayerId.parse('CARLOS#0042')?.wire, 'CARLOS#0042');
    expect(PlayerId.parse('CA#0042'), isNull);
    expect(PlayerId.parse('CARLOS#42'), isNull);
    expect(PlayerId.sanitize('ca rlos#12-34'), 'CARLOS#1234');
  });
}
