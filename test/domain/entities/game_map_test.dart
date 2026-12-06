import 'package:flutter_test/flutter_test.dart';
import 'package:isometric_cs/domain/entities/game_map.dart';

void main() {
  test('fromWire converte e é tolerante', () {
    for (final map in GameMap.values) {
      expect(GameMap.fromWire(map.wireName), map);
    }
    expect(
      GameMap.values.map((m) => m.wireName),
      ['porto', 'canal', 'refinaria', 'praia'],
    );
    expect(GameMap.fromWire('lua'), isNull);
    expect(GameMap.fromWire(null), isNull);
  });
}
