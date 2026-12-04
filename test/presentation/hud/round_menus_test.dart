import 'package:cupertino_ui/cupertino_ui.dart'
    show GlobalCupertinoLocalizations;
import 'package:flutter_localizations/flutter_localizations.dart'
    show GlobalWidgetsLocalizations;
import 'package:flutter_test/flutter_test.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/hud/view/round_menus.dart';
import 'package:isometric_cs/presentation/hud/view_model/hud_cubit.dart';
import 'package:material_ui/material_ui.dart';

Map<String, Object?> hudWire({bool training = false, bool canShop = true}) => {
  'mode': training ? 'training' : 'match',
  'phase': 'freeze',
  'playerSide': 'attack',
  'objective': {'kind': 'attack', 'site': 'A'},
  'player': {'alive': true, 'hp': 100, 'weapon': 'sparrow'},
  'canShop': canShop,
};

Map<String, Object?> item(
  String id,
  String kind,
  int price, {
  String? name,
  bool owned = false,
  bool poor = false,
}) => {
  'id': id,
  'kind': kind,
  'name': ?name,
  'price': price,
  'owned': owned,
  'poor': poor,
  if (kind == 'armor') 'value': id == 'heavyarmor' ? 100 : 50,
  if (kind == 'ability') 'slot': id.substring(3),
};

/// A loja inteira, como a cena manda no primeiro round.
Map<String, Object?> shopWire() => {
  'credits': 800,
  'infinite': false,
  'nextMinimum': 2000,
  'categories': [
    {
      'cat': 'pistols',
      'items': [
        item('sparrow', 'weapon', 0, name: 'Sparrow', owned: true),
        item('wasp', 'weapon', 450, name: 'Wasp'),
        item('deadeye', 'weapon', 800, name: 'Deadeye'),
      ],
    },
    {
      'cat': 'smgs',
      'items': [
        item('rattler', 'weapon', 1600, name: 'Rattler', poor: true),
        item('hurricane', 'weapon', 2200, name: 'Hurricane', poor: true),
      ],
    },
    {
      'cat': 'rifles',
      'items': [
        item('warden', 'weapon', 2900, name: 'Warden', poor: true),
        item('tempest', 'weapon', 3100, name: 'Tempest', poor: true),
      ],
    },
    {
      'cat': 'shotguns',
      'items': [
        item('mule', 'weapon', 900, name: 'Mule', poor: true),
        item('thunder', 'weapon', 1800, name: 'Thunder', poor: true),
      ],
    },
    {
      'cat': 'snipers',
      'items': [
        item('falcon', 'weapon', 1100, name: 'Falcon', poor: true),
        item('leviathan', 'weapon', 4700, name: 'Leviathan', poor: true),
      ],
    },
    {
      'cat': 'armor',
      'items': [
        item('lightarmor', 'armor', 500),
        item('heavyarmor', 'armor', 1000, poor: true),
      ],
    },
    {
      'cat': 'abilities',
      'items': [
        item('ab_e', 'ability', 200, name: 'Frente Fria'),
        item('ab_c', 'ability', 300, name: 'Geada'),
      ],
    },
  ],
};

Map<String, Object?> row(String name, String agent, int score, {int? cr}) => {
  'name': name,
  'agent': agent,
  'score': score,
  'k': score ~/ 100,
  'd': 1,
  'a': 0,
  'credits': cr,
  'isPlayer': name == 'Você',
};

Map<String, Object?> scoreWire() => {
  'allySide': 'attack',
  'ally': [
    row('Você', 'faisca', 300, cr: 2300),
    for (final (i, a) in ['arpao', 'aurora', 'nevoa', 'ferrolho'].indexed)
      row('Aliado ${i + 1}', a, 200 - i * 50, cr: 1000),
  ],
  'enemy': [
    for (final (i, a) in [
      'faisca',
      'arpao',
      'aurora',
      'nevoa',
      'ferrolho',
    ].indexed)
      row('Inimigo com nome longo ${i + 1}', a, 100 - i * 10),
  ],
};

/// Os eventos do Cubit chegam à View um quadro depois: desenha dois.
Future<void> settle(WidgetTester tester) async {
  await tester.pump();
  await tester.pump();
}

void main() {
  late List<String> bought;

  Future<HudCubit> pump(
    WidgetTester tester, {
    Size size = const Size(800, 360),
    double rightInset = 54,
  }) async {
    tester.view.physicalSize = size;
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    bought = [];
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
                behavior: HitTestBehavior.opaque,
                onTapDown: (_) => bought.add('scene'),
              ),
              RoundMenus(
                cubit: cubit,
                rightInset: rightInset,
                onBuy: bought.add,
              ),
            ],
          ),
        ),
      ),
    );
    return cubit;
  }

  Future<void> feed(WidgetTester tester, HudCubit cubit, {bool open = true}) {
    cubit
      ..onHudState(hudWire())
      ..onShopState(shopWire())
      ..onScoreState(scoreWire());
    if (open) cubit.onHudEvent({'kind': 'shop', 'open': true});
    return settle(tester);
  }

  for (final size in [const Size(800, 360), const Size(640, 360)]) {
    testWidgets('loja cabe e compra (${size.width.toInt()}×360)', (
      tester,
    ) async {
      final cubit = await pump(tester, size: size);
      await feed(tester, cubit);
      expect(tester.takeException(), isNull);
      expect(find.byKey(const Key('shop-panel')), findsOneWidget);
      expect(find.text('LOJA'), findsWidgets);
      expect(find.text('CRÉDITOS 800'), findsOneWidget);
      expect(find.text('PISTOLAS'), findsOneWidget);
      expect(find.text('COLETE LEVE +50'), findsOneWidget);
      expect(find.text('EQUIPADO'), findsOneWidget);
      expect(find.textContaining('2000'), findsOneWidget);
      final panel = tester.getRect(find.byKey(const Key('shop-panel')));
      expect(panel.bottom, lessThanOrEqualTo(size.height));
      // Toque num item compra; a loja continua aberta.
      await tester.tap(find.byKey(const Key('shop-item-wasp')));
      await tester.ensureVisible(find.byKey(const Key('shop-item-ab_c')));
      await tester.tap(find.byKey(const Key('shop-item-ab_c')));
      expect(bought, ['wasp', 'ab_c']);
      await settle(tester);
      expect(find.byKey(const Key('shop-panel')), findsOneWidget);
      // ✕ fecha; o botão LOJA abre de novo; tocar fora fecha.
      await tester.tap(find.byKey(const Key('shop-close')));
      await settle(tester);
      expect(find.byKey(const Key('shop-panel')), findsNothing);
      await tester.tap(find.byKey(const Key('btn-shop')));
      await settle(tester);
      expect(find.byKey(const Key('shop-panel')), findsOneWidget);
      await tester.tapAt(const Offset(2, 2));
      await settle(tester);
      expect(find.byKey(const Key('shop-panel')), findsNothing);
    });

    testWidgets('placar cabe e mostra as duas equipes '
        '(${size.width.toInt()}×360)', (tester) async {
      final cubit = await pump(tester, size: size);
      await feed(tester, cubit, open: false);
      await tester.tap(find.byKey(const Key('btn-score')));
      await settle(tester);
      expect(tester.takeException(), isNull);
      expect(find.byKey(const Key('score-panel')), findsOneWidget);
      expect(find.text('SEU TIME'), findsOneWidget);
      expect(find.text('INIMIGOS'), findsOneWidget);
      expect(find.text('FAÍSCA'), findsNWidgets(2));
      expect(find.text('2300'), findsOneWidget);
      expect(find.text('—'), findsNWidgets(5), reason: 'créditos do inimigo');
      expect(find.byKey(const Key('score-me')), findsOneWidget);
      // Tocar no painel fecha (como no JS).
      await tester.tap(find.byKey(const Key('score-panel')));
      await settle(tester);
      expect(find.byKey(const Key('score-panel')), findsNothing);
    });
  }

  testWidgets('botões: placar à esquerda da pausa; loja só na compra', (
    tester,
  ) async {
    final cubit = await pump(tester);
    await feed(tester, cubit, open: false);
    final score = tester.getRect(find.byKey(const Key('btn-score')));
    final shop = tester.getRect(find.byKey(const Key('btn-shop')));
    expect(score.right, lessThanOrEqualTo(800 - 54));
    expect(shop.right, lessThanOrEqualTo(score.left));
    // Round começou: sem loja.
    cubit
      ..onHudState(hudWire(canShop: false))
      ..onShopState(null);
    await settle(tester);
    expect(find.byKey(const Key('btn-shop')), findsNothing);
    expect(find.byKey(const Key('btn-score')), findsOneWidget);
  });

  testWidgets('Estande de Treino: sem botão de placar', (tester) async {
    final cubit = await pump(tester, rightInset: 0);
    cubit
      ..onHudState(hudWire(training: true))
      ..onShopState(shopWire());
    await settle(tester);
    expect(find.byKey(const Key('btn-score')), findsNothing);
    expect(find.byKey(const Key('btn-shop')), findsOneWidget);
  });

  testWidgets('sem painel aberto, só os botões pegam toques', (tester) async {
    final cubit = await pump(tester);
    await feed(tester, cubit, open: false);
    await tester.tapAt(const Offset(400, 200));
    expect(bought, ['scene'], reason: 'o meio da tela fica para a cena');
    expect(find.byKey(const Key('shop-scrim')), findsNothing);
    // Com a loja aberta, o toque não chega à cena.
    cubit.toggleShop();
    await settle(tester);
    await tester.tapAt(const Offset(2, 200));
    expect(bought, ['scene']);
  });
}
