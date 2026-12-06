import 'package:cupertino_ui/cupertino_ui.dart'
    show GlobalCupertinoLocalizations;
import 'package:flutter_localizations/flutter_localizations.dart'
    show GlobalWidgetsLocalizations;
import 'package:flutter_test/flutter_test.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/hud/view/round_controls.dart';
import 'package:isometric_cs/presentation/hud/view_model/hud_cubit.dart';
import 'package:material_ui/material_ui.dart';

Map<String, Object?> wire({
  bool alive = true,
  String? action = 'plant',
  bool canDrop = true,
  String? pickup = 'Hálux',
  bool walking = false,
  String? spare = 'Sparrow',
  bool knife = false,
  int? silencedLeft,
}) => {
  'mode': 'match',
  'phase': 'live',
  'playerSide': 'attack',
  'objective': {'kind': 'attack', 'site': 'A'},
  'player': {
    'alive': alive,
    'hp': 100,
    'weapon': 'warden',
    'spareWeapon': spare,
    'knife': knife,
  },
  'action': action,
  'canDropBomb': canDrop,
  'pickupWeapon': pickup,
  'walking': walking,
  'abilities': {
    'silenced': silencedLeft != null,
    'silencedLeft': silencedLeft,
    'slots': [
      {
        'slot': 'q',
        'name': 'Cortina Gélida',
        'charges': 3,
        'ready': true,
        'equipped': true,
      },
      {'slot': 'e', 'name': 'Frente Fria', 'charges': 0, 'ready': false},
      {
        'slot': 'c',
        'name': 'Geada',
        'charges': 0,
        'ready': false,
        'cooldown': 12,
      },
      {'slot': 'x', 'name': 'Nevasca', 'kills': 4, 'needed': 5},
    ],
  },
};

void main() {
  late List<String> calls;

  Future<HudCubit> pump(WidgetTester tester, Size size) async {
    tester.view.physicalSize = size;
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    calls = [];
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
          body: Stack(
            fit: StackFit.expand,
            children: [
              GestureDetector(
                key: const Key('scene'),
                behavior: HitTestBehavior.opaque,
                onTapDown: (_) => calls.add('scene'),
              ),
              RoundControls(
                cubit: cubit,
                onAction: (down) => calls.add('action:$down'),
                onReload: () => calls.add('reload'),
                onDropBomb: () => calls.add('drop'),
                onPickup: () => calls.add('pickup'),
                onWalk: (on) => calls.add('walk:$on'),
                onAbility: (slot) => calls.add('ability:${slot.wireName}'),
                onSwap: () => calls.add('swap'),
                onKnife: () => calls.add('knife'),
                onSpectateNext: () => calls.add('spectate'),
              ),
            ],
          ),
        ),
      ),
    );
    return cubit;
  }

  testWidgets('habilidades trancadas (Pássaro Inibidor): cadeado com a contagem', (
    tester,
  ) async {
    final cubit = await pump(tester, const Size(800, 360));
    cubit.onHudState(wire(silencedLeft: 9));
    await tester.pump();
    expect(find.byKey(const Key('ability-lock')), findsNWidgets(4));
    expect(find.text('9s'), findsNWidgets(4));
    expect(tester.takeException(), isNull);
    cubit.onHudState(wire());
    await tester.pump();
    expect(find.byKey(const Key('ability-lock')), findsNothing);
  });

  for (final size in [const Size(800, 360), const Size(640, 360)]) {
    testWidgets('botões respondem no toque (${size.width.toInt()}×360)', (
      tester,
    ) async {
      final cubit = await pump(tester, size);
      cubit.onHudState(wire());
      await tester.pump();
      expect(find.text('PLANTAR'), findsOneWidget);
      expect(find.text('SOLTAR BOMBA'), findsOneWidget);
      expect(find.text('PEGAR HÁLUX'), findsOneWidget);
      expect(find.text('ANDAR'), findsOneWidget);
      expect(tester.takeException(), isNull);

      final hold = await tester.startGesture(
        tester.getCenter(find.byKey(const Key('btn-action'))),
      );
      expect(calls, ['action:true']);
      await hold.up();
      expect(calls, ['action:true', 'action:false']);
      await tester.tap(find.byKey(const Key('btn-reload')));
      await tester.tap(find.byKey(const Key('btn-drop')));
      await tester.tap(find.byKey(const Key('btn-pickup')));
      await tester.tap(find.byKey(const Key('btn-walk')));
      await tester.tap(find.byKey(const Key('ability-q')));
      await tester.tap(find.byKey(const Key('ability-x')));
      await tester.tap(find.byKey(const Key('btn-swap')));
      await tester.tap(find.byKey(const Key('btn-knife')));
      expect(calls.skip(2), [
        'reload',
        'drop',
        'pickup',
        'walk:true',
        'ability:q',
        'ability:x',
        'swap',
        'knife',
      ]);
      // Textos da barra (PRONTA ×3, —, 12s, FALTA 1) e as teclas.
      expect(find.text('PRONTA ×3'), findsOneWidget);
      expect(find.text('—'), findsOneWidget);
      expect(find.text('12s'), findsOneWidget);
      expect(find.text('FALTA 1'), findsOneWidget);
      for (final key in ['Q', 'E', 'C', 'X']) {
        expect(find.text(key), findsOneWidget);
      }
      // Nada se sobrepõe: barra, ação, R e SOLTAR BOMBA têm áreas separadas.
      final rects = [
        for (final k in [
          'ability-q',
          'ability-x',
          'btn-action',
          'btn-reload',
          'btn-drop',
          'btn-pickup',
          'btn-walk',
          'btn-swap',
          'btn-knife',
        ])
          tester.getRect(find.byKey(Key(k))),
      ];
      for (var i = 0; i < rects.length; i++) {
        for (var j = i + 1; j < rects.length; j++) {
          expect(
            rects[i].overlaps(rects[j]),
            isFalse,
            reason: 'botões $i e $j se sobrepõem: ${rects[i]} ${rects[j]}',
          );
        }
      }
      expect(
        calls,
        isNot(contains('scene')),
        reason: 'o botão não vaza para a cena',
      );
    });
  }

  testWidgets('fora dos botões, o toque vai para a cena', (tester) async {
    final cubit = await pump(tester, const Size(800, 360));
    cubit.onHudState(wire());
    await tester.pump();
    await tester.tapAt(const Offset(300, 150));
    expect(calls, ['scene']);
  });

  testWidgets('ANDAR ligado desliga no toque; sem ação/bomba/arma, somem', (
    tester,
  ) async {
    final cubit = await pump(tester, const Size(800, 360));
    cubit.onHudState(
      wire(walking: true, action: null, canDrop: false, pickup: null),
    );
    await tester.pump();
    expect(find.byKey(const Key('btn-action')), findsNothing);
    expect(find.byKey(const Key('btn-drop')), findsNothing);
    expect(find.byKey(const Key('btn-pickup')), findsNothing);
    await tester.tap(find.byKey(const Key('btn-walk')));
    expect(calls, ['walk:false']);
  });

  testWidgets('só uma arma: sem TROCAR; com a faca na mão, TROCAR volta', (
    tester,
  ) async {
    final cubit = await pump(tester, const Size(800, 360));
    cubit.onHudState(wire(spare: null));
    await tester.pump();
    expect(find.byKey(const Key('btn-swap')), findsNothing);
    expect(find.byKey(const Key('btn-knife')), findsOneWidget);
    cubit.onHudState(wire(spare: null, knife: true));
    await tester.pump();
    expect(find.byKey(const Key('btn-swap')), findsOneWidget);
  });

  testWidgets('morto: sem botões', (tester) async {
    final cubit = await pump(tester, const Size(800, 360));
    cubit.onHudState(wire(alive: false));
    await tester.pump();
    expect(find.byKey(const Key('btn-reload')), findsNothing);
  });

  testWidgets('morto assistindo aliado: habilidades dele e PRÓXIMO', (
    tester,
  ) async {
    final cubit = await pump(tester, const Size(800, 360));
    cubit.onHudState({
      ...wire(alive: false),
      'viewed': {'alive': true, 'hp': 80, 'weapon': 'warden'},
      'canSpectateNext': true,
    });
    await tester.pump();
    expect(find.byKey(const Key('btn-reload')), findsNothing);
    expect(find.text('Cortina Gélida'), findsOneWidget);
    expect(find.text('PRÓXIMO ›'), findsOneWidget);
    await tester.tap(find.byKey(const Key('btn-spectate-next')));
    expect(calls, ['spectate']);
    cubit.onHudState({
      ...wire(alive: false),
      'viewed': {'alive': true, 'hp': 80, 'weapon': 'warden'},
    });
    await tester.pump();
    expect(find.byKey(const Key('btn-spectate-next')), findsNothing);
  });
}
