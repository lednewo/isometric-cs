import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:isometric_cs/presentation/hud/view/round_overlays.dart';
import 'package:isometric_cs/presentation/hud/view_model/hud_cubit.dart';
import 'package:isometric_cs/presentation/hud/view_model/world_labels_cubit.dart';
import 'package:material_ui/material_ui.dart';

Map<String, Object?> hudWire({
  double blind = 0,
  bool frost = false,
  bool shock = false,
}) => {
  'mode': 'match',
  'phase': 'live',
  'playerSide': 'attack',
  'objective': {'kind': 'attack', 'site': 'A'},
  'player': {'alive': true, 'hp': 100, 'weapon': 'sparrow'},
  'effects': {'blind': blind, 'frost': frost, 'shock': shock, 'voltage': 0},
};

Future<void> settle(WidgetTester tester) async {
  await tester.pump(); // o Cubit entrega o retrato um passo depois
  await tester.pump(); // a View começa a animar
  await tester.pump(const Duration(milliseconds: 400));
}

void main() {
  const size = Size(800, 360);

  Future<void> host(WidgetTester tester, Widget child) async {
    tester.view.physicalSize = size;
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          backgroundColor: Colors.black,
          body: RepaintBoundary(
            key: const Key('root'),
            child: Stack(fit: StackFit.expand, children: [child]),
          ),
        ),
      ),
    );
  }

  Future<List<int>> pixel(WidgetTester tester, Offset at) async {
    final boundary = tester.renderObject<RenderRepaintBoundary>(
      find.byKey(const Key('root')),
    );
    late List<int> rgb;
    await tester.runAsync(() async {
      final image = await boundary.toImage();
      final data = (await image.toByteData())!;
      final i = (at.dy.toInt() * image.width + at.dx.toInt()) * 4;
      rgb = [data.getUint8(i), data.getUint8(i + 1), data.getUint8(i + 2)];
    });
    return rgb;
  }

  testWidgets('cego: clarão branco que acompanha o retrato', (tester) async {
    final cubit = HudCubit();
    addTearDown(cubit.close);
    await host(tester, RoundEffects(cubit: cubit));
    cubit.onHudState(hudWire());
    await settle(tester);
    expect(await pixel(tester, const Offset(400, 180)), [0, 0, 0]);
    cubit.onHudState(hudWire(blind: 1));
    await settle(tester);
    final white = await pixel(tester, const Offset(400, 180));
    expect(white.every((c) => c > 240), isTrue, reason: '$white');
    cubit.onHudState(hudWire());
    await settle(tester);
    expect(await pixel(tester, const Offset(400, 180)), [0, 0, 0]);
  });

  testWidgets('gelo e choque: pintam a borda e deixam o meio livre', (
    tester,
  ) async {
    final cubit = HudCubit();
    addTearDown(cubit.close);
    await host(tester, RoundEffects(cubit: cubit));
    cubit.onHudState(hudWire(frost: true));
    await settle(tester);
    final edge = await pixel(tester, const Offset(2, 180));
    final middle = await pixel(tester, const Offset(400, 180));
    expect(edge.reduce((a, b) => a + b), greaterThan(300), reason: '$edge');
    expect(middle, [0, 0, 0]);
    cubit.onHudState(hudWire(shock: true));
    await settle(tester);
    final shocked = await pixel(tester, const Offset(2, 180));
    expect(
      shocked.reduce((a, b) => a + b),
      greaterThan(100),
      reason: '$shocked',
    );
    expect(await pixel(tester, const Offset(400, 180)), [0, 0, 0]);
    // Sai o choque: o piscar para (sem timers pendentes no fim do teste).
    cubit.onHudState(hudWire());
    await settle(tester);
    expect(tester.takeException(), isNull);
  });

  testWidgets('textos do mundo: no ponto da tela, sem pegar toques', (
    tester,
  ) async {
    final cubit = WorldLabelsCubit();
    addTearDown(cubit.close);
    var taps = 0;
    await host(
      tester,
      Stack(
        fit: StackFit.expand,
        children: [
          GestureDetector(
            behavior: HitTestBehavior.opaque,
            onTapDown: (_) => taps++,
          ),
          RoundWorldLabels(cubit: cubit),
        ],
      ),
    );
    expect(find.text('26'), findsNothing);
    cubit.onWorldLabels([
      {
        'id': 'd1',
        'kind': 'damage',
        'x': 0.5,
        'y': 0.5,
        'text': '26',
        'alpha': 1,
        'big': false,
      },
      {
        'id': 'p1',
        'kind': 'peace',
        'x': 0.25,
        'y': 0.25,
        'text': '9',
        'alpha': 1,
        'enemy': false,
      },
    ]);
    await tester.pump();
    await tester.pump();
    expect(find.text('26'), findsOneWidget);
    expect(find.text('9'), findsOneWidget);
    // O ponto é o centro do texto.
    final c = tester.getCenter(find.text('26'));
    expect((c.dx - 400).abs(), lessThan(1));
    expect((c.dy - 180).abs(), lessThan(1));
    await tester.tapAt(const Offset(400, 180));
    expect(taps, 1, reason: 'o toque passa para a cena');
    // Lista vazia tira tudo; mensagem inválida é ignorada.
    cubit.onWorldLabels('lixo');
    await tester.pump();
    await tester.pump();
    expect(find.text('26'), findsOneWidget);
    cubit.onWorldLabels(<Object?>[]);
    await tester.pump();
    await tester.pump();
    expect(find.text('26'), findsNothing);
  });
}
