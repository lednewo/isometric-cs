/// Mapas da partida (`MAPS` do `assets/webview/game.js`).
///
/// Escolhido na tela de seleção depois do agente; vai para o JS no
/// `startRound` (`map`). Sem mapa, o JS sorteia.
enum GameMap {
  /// Dois bomb sites (A e B) com rotas laterais.
  porto('porto'),

  /// Portal que leva o ataque de um lado ao outro.
  canal('canal'),

  /// Três bomb sites (A, B e C).
  refinaria('refinaria');

  const GameMap(this.wireName);

  /// Nome usado na rota (`?map=`), na página e no JS.
  final String wireName;

  /// `null` para valor desconhecido.
  static GameMap? fromWire(Object? value) {
    for (final map in values) {
      if (map.wireName == value) return map;
    }
    return null;
  }
}
