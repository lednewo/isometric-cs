import 'package:flutter_test/flutter_test.dart';
import 'package:isometric_cs/domain/entities/minimap_state.dart';

Map<String, Object?> mapWire() => {
  'width': 4,
  'height': 3,
  'rows': ['####', '#.s#', '####'],
  'sites': [
    {'site': 'A', 'x': 2.5, 'y': 1.5},
    {'site': 'B'}, // sem posição: ignorado
  ],
};

void main() {
  group('MinimapMap.fromWire', () {
    test('lê a grade e os sites', () {
      final map = MinimapMap.fromWire(mapWire())!;
      expect(map.width, 4);
      expect(map.rows, ['####', '#.s#', '####']);
      expect(map.sites.single.name, 'A');
      expect(map.sites.single.x, 2.5);
    });

    test('grade que não bate com o tamanho é inválida', () {
      expect(MinimapMap.fromWire(null), isNull);
      expect(MinimapMap.fromWire({...mapWire(), 'height': 2}), isNull);
      expect(
        MinimapMap.fromWire({
          ...mapWire(),
          'rows': ['####', '#.s', '####'],
        }),
        isNull,
      );
      expect(MinimapMap.fromWire({...mapWire(), 'width': 0}), isNull);
    });
  });

  group('MinimapState.fromWire', () {
    test('lê tudo o que se move', () {
      final s = MinimapState.fromWire({
        'fx': 10.5,
        'fy': 4,
        'yaw': 0,
        'player': {'x': 10.5, 'y': 4, 'a': 1.57},
        'allies': [
          {'x': 1, 'y': 2, 'a': 0},
          {'x': 'lixo', 'y': 2},
        ],
        'bomb': {'x': 5, 'y': 6, 'defused': false, 'blink': 0.7},
        'storm': [3, 4, 'x'],
        'peace': [
          {'x': 1, 'y': 1, 'r': 5, 'ally': true, 'holding': true, 'blink': 1},
          {'x': 1, 'y': 1, 'r': 0},
        ],
        'steps': {'r': 9, 'fade': 0.5},
      })!;
      expect(s.focusX, 10.5);
      expect(s.yaw, 0);
      expect(s.player!.angle, 1.57);
      expect(s.allies, hasLength(1));
      expect(s.bomb!.blink, 0.7);
      expect(s.storm, [3, 4]);
      expect(s.peace.single.holding, isTrue);
      expect(s.stepRange, 9);
      expect(s.stepFade, 0.5);
      expect(s.dark, isFalse);
    });

    test('Nevasca: só o foco e dark; inválido vira null', () {
      final s = MinimapState.fromWire({'fx': 1, 'fy': 2, 'dark': true})!;
      expect(s.dark, isTrue);
      expect(s.yaw, closeTo(0.785, 0.001), reason: 'sem yaw: isométrica');
      expect(s.player, isNull);
      expect(s.stepRange, isNull);
      expect(MinimapState.fromWire({'fx': 1}), isNull);
      expect(MinimapState.fromWire('x'), isNull);
    });
  });
}
