import 'package:flutter_test/flutter_test.dart';
import 'package:isometric_cs/domain/entities/world_label.dart';

void main() {
  test('lê danos e contagens; ignora o inválido', () {
    final labels = WorldLabel.listFromWire([
      {
        'id': 'd1',
        'kind': 'damage',
        'x': 0.5,
        'y': 0.25,
        'text': '26',
        'alpha': 0.8,
        'big': false,
      },
      {
        'id': 'p3',
        'kind': 'peace',
        'x': 0.1,
        'y': 0.9,
        'text': '7',
        'alpha': 1,
        'enemy': true,
      },
      {'id': 'x', 'kind': 'nave', 'x': 0, 'y': 0, 'text': '?'},
      {'id': 'y', 'kind': 'damage', 'x': 'a', 'y': 0, 'text': '1'},
      {'kind': 'damage', 'x': 0, 'y': 0, 'text': '1'},
      'lixo',
    ]);
    expect(labels.map((l) => l.id), ['d1', 'p3']);
    expect(labels[0].kind, WorldLabelKind.damage);
    expect(labels[0].alpha, 0.8);
    expect(labels[1].enemy, isTrue);
    expect(WorldLabel.listFromWire('x'), isEmpty);
  });

  test('a opacidade fica entre 0 e 1', () {
    final l = WorldLabel.fromWire({
      'id': 'a',
      'kind': 'damage',
      'x': 0,
      'y': 0,
      'text': '1',
      'alpha': 7,
    })!;
    expect(l.alpha, 1);
  });
}
