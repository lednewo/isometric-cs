import 'dart:ui' as ui;

import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:isometric_cs/presentation/hud/view/round_minimap.dart';
import 'package:isometric_cs/presentation/hud/view_model/minimap_cubit.dart';
import 'package:material_ui/material_ui.dart';

Map<String, Object?> mapWire() => {
  'width': 6,
  'height': 5,
  'rows': ['######', '#.sp.#', '#d..x#', '#.. .#', '######'],
  'sites': [
    {'site': 'A', 'x': 1.5, 'y': 3.5},
  ],
};

Map<String, Object?> miniWire({bool dark = false}) => {
  'fx': 3.0,
  'fy': 2.0,
  if (dark) 'dark': true,
  if (!dark) ...{
    'player': {'x': 3.0, 'y': 2.0, 'a': 0.5},
    'allies': [
      {'x': 2.0, 'y': 2.0, 'a': 1.0},
    ],
    'bomb': {'x': 2.5, 'y': 1.5, 'defused': false, 'blink': 0.8},
    'storm': [8, 9],
    'peace': [
      {
        'x': 4.0,
        'y': 3.0,
        'r': 2.0,
        'ally': false,
        'holding': false,
        'blink': 0.7,
      },
      {'x': 3.0, 'y': 2.0, 'r': 2.0, 'ally': true, 'holding': true, 'blink': 1},
    ],
    'steps': {'r': 9.0, 'fade': 0.5},
  },
};

void main() {
  test('cubit: ignora mapa e quadro inválidos e zera no ready', () {
    final cubit = MinimapCubit();
    addTearDown(cubit.close);
    cubit
      ..onMapInfo({'width': 1})
      ..onMinimap({'fx': 1});
    expect(cubit.state.map, isNull);
    expect(cubit.state.state, isNull);
    cubit
      ..onMapInfo(mapWire())
      ..onMinimap(miniWire());
    expect(cubit.state.map, isNotNull);
    expect(cubit.state.state, isNotNull);
    // Quadro novo mantém o mapa.
    cubit.onMinimap(miniWire(dark: true));
    expect(cubit.state.map, isNotNull);
    expect(cubit.state.state!.dark, isTrue);
    cubit.clear();
    expect(cubit.state.map, isNull);
    expect(cubit.state.state, isNull);
  });

  for (final size in [const Size(800, 360), const Size(800, 600)]) {
    testWidgets('desenha no canto, não pega toques (${size.height.toInt()} px '
        'de altura)', (tester) async {
      tester.view.physicalSize = size;
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      final cubit = MinimapCubit();
      addTearDown(cubit.close);
      var taps = 0;
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Stack(
              fit: StackFit.expand,
              children: [
                GestureDetector(
                  behavior: HitTestBehavior.opaque,
                  onTapDown: (_) => taps++,
                ),
                RoundMinimap(cubit: cubit),
              ],
            ),
          ),
        ),
      );
      // Sem mapa ainda: nada.
      expect(find.byKey(const Key('minimap')), findsNothing);
      cubit
        ..onMapInfo(mapWire())
        ..onMinimap(miniWire());
      await tester.pump();
      expect(tester.takeException(), isNull);
      final rect = tester.getRect(find.byKey(const Key('minimap')));
      expect(rect.size.width, size.height <= 430 ? 118 : 160);
      expect(rect.topLeft, const Offset(10, 8));
      // Os quadros seguintes (e o preto da Nevasca) desenham sem erro.
      for (var i = 0; i < 3; i++) {
        cubit.onMinimap(miniWire(dark: i == 1));
        await tester.pump();
      }
      expect(tester.takeException(), isNull);
      await tester.tapAt(rect.center);
      expect(taps, 1, reason: 'o toque passa para a cena');
    });
  }

  testWidgets('pinta você no centro, em verde, e a Nevasca em preto', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(800, 600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final cubit = MinimapCubit();
    addTearDown(cubit.close);
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: Align(
            alignment: Alignment.topLeft,
            child: RoundMinimap(cubit: cubit),
          ),
        ),
      ),
    );
    Future<List<int>> centerPixel() async {
      final boundary = tester.renderObject<RenderRepaintBoundary>(
        find
            .descendant(
              of: find.byKey(const Key('minimap')),
              matching: find.byType(RepaintBoundary),
            )
            .first,
      );
      late List<int> rgb;
      await tester.runAsync(() async {
        final image = await boundary.toImage();
        final data = (await image.toByteData(
          format: ui.ImageByteFormat.rawRgba,
        ))!;
        final i = (image.height ~/ 2 * image.width + image.width ~/ 2) * 4;
        rgb = [data.getUint8(i), data.getUint8(i + 1), data.getUint8(i + 2)];
      });
      return rgb;
    }

    cubit
      ..onMapInfo(mapWire())
      ..onMinimap(miniWire());
    await tester.pump();
    await tester.pump();
    expect(await centerPixel(), [0x3E, 0xE0, 0x6B]);
    cubit.onMinimap(miniWire(dark: true));
    await tester.pump();
    await tester.pump(); // o Cubit entrega o quadro um passo depois
    expect(await centerPixel(), [0, 0, 0]);
  });
}
