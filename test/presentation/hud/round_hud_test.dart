import 'package:cupertino_ui/cupertino_ui.dart'
    show GlobalCupertinoLocalizations;
import 'package:flutter_localizations/flutter_localizations.dart'
    show GlobalWidgetsLocalizations;
import 'package:flutter_test/flutter_test.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/hud/view/round_hud.dart';
import 'package:isometric_cs/presentation/hud/view_model/hud_cubit.dart';
import 'package:material_ui/material_ui.dart';

Map<String, Object?> wire({
  String mode = 'match',
  int? timer = 87,
  Map<String, Object?>? objective,
}) => {
  'mode': mode,
  'phase': 'live',
  'playerSide': 'attack',
  'timer': timer,
  'bombPlanted': timer == null,
  'aliveAttack': 4,
  'aliveDefense': 5,
  'objective': objective ?? {'kind': 'attack', 'site': 'B'},
  'player': {
    'alive': true,
    'agent': 'faisca',
    'hp': 73,
    'armor': 50,
    'weapon': 'wasp',
    'weaponName': 'Wasp',
    'ammo': 12,
    'reserve': 36,
    'reloading': false,
    'hasBomb': true,
  },
  'credits': 2400,
  'progress': {'kind': 'planting', 'value': 0.4},
  'statuses': <Object?>[],
  'effects': <String, Object?>{},
};

Future<HudCubit> pumpHud(
  WidgetTester tester,
  Size size, {
  double topBar = 32,
}) async {
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1;
  tester.view.padding = const FakeViewPadding(left: 40, top: 24);
  addTearDown(tester.view.reset);
  final cubit = HudCubit();
  addTearDown(cubit.close);
  await tester.pumpWidget(
    MaterialApp(
      localizationsDelegates: const [
        AppLocalizations.delegate,
        GlobalMaterialLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
      ],
      supportedLocales: AppLocalizations.supportedLocales,
      locale: const Locale('pt'),
      home: Scaffold(
        body: RoundHud(cubit: cubit, topBar: topBar),
      ),
    ),
  );
  return cubit;
}

void main() {
  testWidgets('sem retrato da cena, não mostra nada', (tester) async {
    await pumpHud(tester, const Size(800, 360));
    expect(find.byType(Text), findsNothing);
  });

  for (final size in [const Size(800, 360), const Size(640, 360)]) {
    testWidgets(
      'mostra o round e cabe no celular deitado '
      '${size.width.toInt()}×360',
      (tester) async {
        final cubit = await pumpHud(tester, size);
        cubit
          ..onHudState(wire())
          ..onHudEvent({
            'kind': 'kill',
            'killer': {'name': 'Bruma', 'team': 'attack'},
            'victim': {'name': 'Vigia', 'team': 'defense'},
          })
          ..onHudEvent({
            'kind': 'banner',
            'banner': 'pacified',
            'count': 2,
            'ms': 2200,
          });
        await tester.pump();

        expect(find.text('1:27'), findsOneWidget);
        expect(find.text('Leve a bomba ao site B e plante'), findsOneWidget);
        expect(find.text('Plantando a bomba…'), findsOneWidget);
        expect(find.byType(LinearProgressIndicator), findsOneWidget);
        expect(find.text('✚ 73'), findsOneWidget);
        expect(find.text('◈ 50'), findsOneWidget);
        expect(find.text('WASP'), findsOneWidget);
        expect(find.text('12 / 36'), findsOneWidget);
        expect(find.textContaining('2400'), findsOneWidget);
        expect(
          find.textContaining('Vigia', findRichText: true),
          findsOneWidget,
        );
        expect(find.text('2 INIMIGOS PARALISADOS'), findsOneWidget);
        expect(tester.takeException(), isNull);
        await tester.pump(const Duration(seconds: 6)); // feed e faixa somem
        expect(find.textContaining('Vigia', findRichText: true), findsNothing);
      },
    );
  }

  testWidgets('Curto Circuito: barra de descarga embaixo', (tester) async {
    final cubit = await pumpHud(tester, const Size(640, 360));
    cubit.onHudState({
      ...wire(),
      'effects': {'voltage': 0.5},
    });
    await tester.pump();
    expect(find.byType(FractionallySizedBox), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('morto assistindo aliado: vida e munição do aliado', (
    tester,
  ) async {
    final cubit = await pumpHud(tester, const Size(640, 360));
    cubit.onHudState({
      ...wire(),
      'player': {'alive': false, 'hp': 0},
      'viewed': {
        'alive': true,
        'hp': 41,
        'armor': 0,
        'weapon': 'warden',
        'weaponName': 'Warden',
        'ammo': 9,
        'reserve': 24,
      },
      'spectating': 'Bot Ana',
    });
    await tester.pump();
    expect(find.text('✚ 41'), findsOneWidget);
    expect(find.text('9 / 24'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('bomba plantada: sem contagem', (tester) async {
    final cubit = await pumpHud(tester, const Size(800, 360));
    cubit.onHudState(wire(timer: null));
    await tester.pump();
    expect(find.text('• • •'), findsOneWidget);
  });

  testWidgets('treino: sem cronômetro, só o objetivo', (tester) async {
    final cubit = await pumpHud(tester, const Size(640, 360));
    cubit.onHudState(
      wire(mode: 'training', objective: {'kind': 'training'}),
    );
    await tester.pump();
    expect(find.byKey(const Key('hud-timer')), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('não pega toques (os controles da cena ficam por baixo)', (
    tester,
  ) async {
    final cubit = await pumpHud(tester, const Size(800, 360));
    cubit.onHudState(wire());
    await tester.pump();
    expect(
      find.descendant(
        of: find.byType(RoundHud),
        matching: find.byType(IgnorePointer),
      ),
      findsWidgets,
    );
    final ignore = tester.widget<IgnorePointer>(
      find
          .descendant(
            of: find.byType(RoundHud),
            matching: find.byType(IgnorePointer),
          )
          .first,
    );
    expect(ignore.ignoring, isTrue);
  });
}
