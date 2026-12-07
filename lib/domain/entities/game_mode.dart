/// Modos de jogo do menu principal.
enum GameMode {
  /// 5x5 offline: o jogador escolhe o agente e os bots ficam com os outros.
  offlineBots('offline-bots'),

  /// Estande de Treino: sala com bonecos parados, dinheiro e habilidades
  /// infinitos.
  trainingRange('training'),

  /// Sala personalizada (aba MULTIPLAYER): por enquanto contra bots; o mapa
  /// vai a voto e o lado do começo é sorteado (o jogador não escolhe).
  customRoom('custom-room');

  GameMode(this.wireName);

  /// Nome usado na rota (`?mode=`).
  final String wireName;

  /// `null` para valor desconhecido.
  static GameMode? fromWire(Object? value) {
    for (final mode in values) {
      if (mode.wireName == value) return mode;
    }
    return null;
  }
}
