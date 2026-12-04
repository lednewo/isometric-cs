import 'package:flutter/foundation.dart';

enum WorldLabelKind {
  /// Número de dano (sobe e some).
  damage('damage'),

  /// Contagem do Pacificador em cima dele.
  peace('peace');

  WorldLabelKind(this.wireName);

  final String wireName;

  static WorldLabelKind? fromWire(Object? value) {
    for (final kind in values) {
      if (kind.wireName == value) return kind;
    }
    return null;
  }
}

/// Texto preso a um ponto do mundo (mensagem `worldLabels`). A cena é quem
/// sabe onde o ponto cai na tela (a câmera anda): manda [x] e [y] como
/// fração da tela, de 0 a 1.
@immutable
class WorldLabel {
  const WorldLabel({
    required this.id,
    required this.kind,
    required this.x,
    required this.y,
    required this.text,
    this.alpha = 1,
    this.big = false,
    this.enemy = false,
  });

  /// Distingue o texto entre um quadro e outro.
  final String id;
  final WorldLabelKind kind;
  final double x;
  final double y;
  final String text;
  final double alpha;

  /// Dano grande (50 ou mais).
  final bool big;

  /// Contagem do Pacificador inimigo (laranja; a do seu time é azul-piscina).
  final bool enemy;

  /// `null` para texto inválido.
  static WorldLabel? fromWire(Object? json) {
    if (json is! Map) return null;
    final id = json['id'];
    final kind = WorldLabelKind.fromWire(json['kind']);
    final x = json['x'];
    final y = json['y'];
    final text = json['text'];
    if (id is! String || kind == null || text is! String) return null;
    if (x is! num || !x.isFinite || y is! num || !y.isFinite) return null;
    final alpha = json['alpha'];
    return WorldLabel(
      id: id,
      kind: kind,
      x: x.toDouble(),
      y: y.toDouble(),
      text: text,
      alpha: alpha is num && alpha.isFinite ? alpha.clamp(0, 1).toDouble() : 1,
      big: json['big'] == true,
      enemy: json['enemy'] == true,
    );
  }

  /// A lista inteira; ignora o que for inválido.
  static List<WorldLabel> listFromWire(Object? json) => [
    if (json is List<Object?>)
      for (final l in json)
        if (fromWire(l) case final WorldLabel label) label,
  ];
}
