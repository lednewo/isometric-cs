import 'dart:math' as math;

import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:isometric_cs/common/services/storage_service.dart';
import 'package:isometric_cs/domain/entities/player_id.dart';
import 'package:isometric_cs/domain/entities/profile_avatar.dart';
import 'package:isometric_cs/presentation/friends/view_model/friends_state.dart';

/// Perfil e AMIGOS: o ID do jogador (nickname em Configurações), a foto de
/// perfil, enviar/cancelar solicitações e aceitar, recusar ou remover
/// amigos. Até o online, fica tudo no aparelho ([StorageService]); quando
/// houver servidor, só este cubit muda.
class FriendsCubit extends Cubit<FriendsState> {
  FriendsCubit(this._storage, {math.Random? random})
    : _random = random ?? math.Random(),
      super(const FriendsState());

  final StorageService _storage;
  final math.Random _random;

  static const String keyName = 'friends.me.name';
  static const String keyTag = 'friends.me.tag';
  static const String keyAvatar = 'friends.me.avatar';
  static const String keyIncoming = 'friends.incoming';
  static const String keyOutgoing = 'friends.outgoing';
  static const String keyFriends = 'friends.list';

  /// Lê o perfil e as listas; na primeira vez cria o ID (`JOGADOR#NNNN`).
  Future<void> load() async {
    var name = await _storage.getString(keyName);
    var tag = await _storage.getString(keyTag);
    if (name == null || !PlayerId.validName(name)) {
      name = 'JOGADOR';
      await _storage.setString(keyName, name);
    }
    if (tag == null || !RegExp(r'^[0-9]{4}$').hasMatch(tag)) {
      tag = _random.nextInt(10000).toString().padLeft(4, '0');
      await _storage.setString(keyTag, tag);
    }
    final avatar = ProfileAvatar.of(await _storage.getString(keyAvatar));
    final incoming = await _storage.getStringList(keyIncoming) ?? const [];
    final outgoing = await _storage.getStringList(keyOutgoing) ?? const [];
    final friends = await _storage.getStringList(keyFriends) ?? const [];
    if (isClosed) return;
    emit(
      FriendsState(
        me: PlayerId(name: name, tag: tag),
        avatar: avatar,
        incoming: List.unmodifiable(incoming),
        outgoing: List.unmodifiable(outgoing),
        friends: List.unmodifiable(friends),
      ),
    );
  }

  /// Troca o nome (o número fica). `false` se o nome não é válido.
  Future<bool> rename(String raw) async {
    final name = raw.trim().toUpperCase();
    final me = state.me;
    if (me == null || !PlayerId.validName(name)) return false;
    await _storage.setString(keyName, name);
    emit(state.copyWith(me: PlayerId(name: name, tag: me.tag)));
    return true;
  }

  /// Troca a foto de perfil (id de [ProfileAvatar]; desconhecido é ignorado).
  Future<void> setAvatar(String id) async {
    final avatar = ProfileAvatar.of(id);
    if (avatar.id != id) return;
    await _storage.setString(keyAvatar, id);
    emit(state.copyWith(avatar: avatar));
  }

  /// ENVIAR SOLICITAÇÃO para `NOME#1234`.
  Future<FriendRequestResult> sendRequest(String raw) async {
    final id = PlayerId.parse(PlayerId.sanitize(raw));
    final FriendRequestResult result;
    if (id == null) {
      result = FriendRequestResult.invalid;
    } else if (id == state.me) {
      result = FriendRequestResult.self;
    } else if (state.friends.contains(id.wire)) {
      result = FriendRequestResult.alreadyFriend;
    } else if (state.outgoing.contains(id.wire)) {
      result = FriendRequestResult.alreadySent;
    } else {
      result = FriendRequestResult.sent;
      final outgoing = List<String>.unmodifiable([...state.outgoing, id.wire]);
      await _storage.setStringList(keyOutgoing, outgoing);
      emit(state.copyWith(outgoing: outgoing, lastResult: result));
      return result;
    }
    emit(state.copyWith(lastResult: result));
    return result;
  }

  /// Apaga a mensagem embaixo do campo (o jogador voltou a digitar).
  void clearResult() {
    if (state.lastResult != null) emit(state.copyWith(clearResult: true));
  }

  /// CANCELAR uma solicitação enviada.
  Future<void> cancel(String id) async {
    final outgoing = _without(state.outgoing, id);
    await _storage.setStringList(keyOutgoing, outgoing);
    emit(state.copyWith(outgoing: outgoing));
  }

  /// ACEITAR: sai das recebidas e entra em amigos.
  Future<void> accept(String id) async {
    if (!state.incoming.contains(id)) return;
    final incoming = _without(state.incoming, id);
    final friends = List<String>.unmodifiable([
      ...state.friends.where((f) => f != id),
      id,
    ]);
    await _storage.setStringList(keyIncoming, incoming);
    await _storage.setStringList(keyFriends, friends);
    emit(state.copyWith(incoming: incoming, friends: friends));
  }

  /// RECUSAR uma solicitação recebida.
  Future<void> decline(String id) async {
    final incoming = _without(state.incoming, id);
    await _storage.setStringList(keyIncoming, incoming);
    emit(state.copyWith(incoming: incoming));
  }

  /// REMOVER um amigo.
  Future<void> remove(String id) async {
    final friends = _without(state.friends, id);
    await _storage.setStringList(keyFriends, friends);
    emit(state.copyWith(friends: friends));
  }

  static List<String> _without(List<String> list, String id) =>
      List.unmodifiable(list.where((e) => e != id));
}
