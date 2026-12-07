import 'package:flutter/foundation.dart';
import 'package:isometric_cs/domain/entities/player_id.dart';

/// Resposta ao ENVIAR SOLICITAÇÃO.
enum FriendRequestResult {
  /// Enviada: aparece em ENVIADAS.
  sent,

  /// O texto não está no formato `NOME#1234`.
  invalid,

  /// É o próprio ID do jogador.
  self,

  /// Já está na lista de amigos.
  alreadyFriend,

  /// Já tinha uma solicitação enviada para esse ID.
  alreadySent,
}

/// Amigos do jogador. Até o online, tudo fica guardado só neste aparelho.
@immutable
class FriendsState {
  const FriendsState({
    this.me,
    this.incoming = const [],
    this.outgoing = const [],
    this.friends = const [],
    this.lastResult,
  });

  /// O ID do jogador (`null` até carregar).
  final PlayerId? me;

  /// Solicitações recebidas (`NOME#1234`).
  final List<String> incoming;

  /// Solicitações enviadas, esperando o outro aceitar.
  final List<String> outgoing;

  /// Amigos (aceitos dos dois lados).
  final List<String> friends;

  /// Resultado da última solicitação enviada (para a mensagem embaixo do
  /// campo); `null` quando não há mensagem.
  final FriendRequestResult? lastResult;

  FriendsState copyWith({
    PlayerId? me,
    List<String>? incoming,
    List<String>? outgoing,
    List<String>? friends,
    FriendRequestResult? lastResult,
    bool clearResult = false,
  }) => FriendsState(
    me: me ?? this.me,
    incoming: incoming ?? this.incoming,
    outgoing: outgoing ?? this.outgoing,
    friends: friends ?? this.friends,
    lastResult: clearResult ? null : (lastResult ?? this.lastResult),
  );

  @override
  bool operator ==(Object other) =>
      other is FriendsState &&
      other.me == me &&
      listEquals(other.incoming, incoming) &&
      listEquals(other.outgoing, outgoing) &&
      listEquals(other.friends, friends) &&
      other.lastResult == lastResult;

  @override
  int get hashCode => Object.hash(
    me,
    Object.hashAll(incoming),
    Object.hashAll(outgoing),
    Object.hashAll(friends),
    lastResult,
  );

  @override
  String toString() =>
      'FriendsState(me: $me, incoming: $incoming, outgoing: $outgoing, '
      'friends: $friends, lastResult: ${lastResult?.name})';
}
