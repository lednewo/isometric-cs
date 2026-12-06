/// Mapas da partida (`MAPS` de `assets/webview/domain/maps.js`).
///
/// Escolhido na tela de seleção depois do agente; vai para o JS no
/// `startRound` (`map`). Sem mapa, o JS sorteia.
enum GameMap {
  /// Dois bomb sites (A e B) com rotas laterais.
  porto('porto', 'Porto'),

  /// Portal que leva o ataque de um lado ao outro.
  canal('canal', 'Canal'),

  /// Três bomb sites (A, B e C).
  refinaria('refinaria', 'Refinaria'),

  /// Rio com balsas no meio (a defesa atravessa de barco) e pontes no riacho.
  praia('praia', 'Praia');

  GameMap(this.wireName, this.title);

  /// Nome usado na rota (`?map=`), na página e no JS.
  final String wireName;

  /// Nome do mapa na tela (nome próprio, igual em todos os idiomas;
  /// o mesmo `name` de `MAPS` no JS).
  final String title;

  /// `null` para valor desconhecido.
  static GameMap? fromWire(Object? value) {
    for (final map in values) {
      if (map.wireName == value) return map;
    }
    return null;
  }
}
