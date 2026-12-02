import 'package:flutter_test/flutter_test.dart';
import 'package:isometric_cs/domain/entities/game_mode.dart';

void main() {
  test('fromWire converte e é tolerante', () {
    for (final mode in GameMode.values) {
      expect(GameMode.fromWire(mode.wireName), mode);
    }
    expect(GameMode.fromWire('outro'), isNull);
    expect(GameMode.fromWire(null), isNull);
  });
}
