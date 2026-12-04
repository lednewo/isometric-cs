import 'package:fake_async/fake_async.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:isometric_cs/domain/entities/game_map.dart';
import 'package:isometric_cs/domain/entities/hud_event.dart';
import 'package:isometric_cs/presentation/hud/view_model/hud_cubit.dart';
import 'package:isometric_cs/presentation/hud/view_model/hud_view_state.dart';

Map<String, Object?> wire({int timer = 10}) => {
  'mode': 'match',
  'phase': 'freeze',
  'playerSide': 'defense',
  'timer': timer,
  'objective': {
    'kind': 'defense',
    'sites': ['A', 'B'],
  },
};

Map<String, Object?> kill(String victim) => {
  'kind': 'kill',
  'killer': {'name': 'Eu', 'team': 'defense'},
  'victim': {'name': victim, 'team': 'attack'},
};

void main() {
  shopAndScoreTests();

  test('guarda o retrato válido, ignora o inválido e limpa no ready', () async {
    final cubit = HudCubit();
    addTearDown(cubit.close);
    final emitted = <HudViewState>[];
    final sub = cubit.stream.listen(emitted.add);
    addTearDown(sub.cancel);

    expect(cubit.state.hud, isNull);
    cubit.onHudState(wire());
    expect(cubit.state.hud?.timer, 10);
    cubit
      ..onHudState(wire()) // igual: não emite de novo
      ..onHudState({'phase': 'live'}); // inválido: mantém o anterior
    expect(cubit.state.hud?.timer, 10);
    cubit.onHudState(wire(timer: 9));
    expect(cubit.state.hud?.timer, 9);
    cubit.clear();
    expect(cubit.state, const HudViewState());
    await Future<void>.delayed(Duration.zero);
    expect(emitted, hasLength(3));
  });

  test('feed: mais novo em cima, no máximo 4, cada um some em 5 s', () {
    fakeAsync((async) {
      final cubit = HudCubit()..onHudEvent(kill('A1'));
      async.elapse(const Duration(seconds: 2));
      for (final v in ['A2', 'A3', 'A4', 'A5']) {
        cubit.onHudEvent(kill(v));
      }
      expect(cubit.state.feed.map((e) => e.kill.victim.name), [
        'A5',
        'A4',
        'A3',
        'A2',
      ]);
      async.elapse(const Duration(seconds: 3));
      expect(cubit.state.feed, hasLength(4), reason: 'A1 já tinha saído');
      async.elapse(const Duration(seconds: 2));
      expect(cubit.state.feed, isEmpty);
      // Bomba: sem matador.
      cubit.onHudEvent({
        'kind': 'kill',
        'killer': null,
        'victim': {'name': 'B1', 'team': 'defense'},
      });
      expect(cubit.state.feed.single.kill.killer, isNull);
      unawaitedClose(cubit);
      async.flushTimers();
    });
  });

  test('faixa dura o tempo pedido; clear limpa feed e faixa', () {
    fakeAsync((async) {
      final cubit = HudCubit()
        ..onHudEvent({
          'kind': 'banner',
          'banner': 'map',
          'map': 'canal',
          'ms': 2200,
        });
      expect(
        cubit.state.banner,
        const HudBanner(
          kind: HudBannerKind.map,
          duration: Duration(milliseconds: 2200),
          map: GameMap.canal,
        ),
      );
      async.elapse(const Duration(milliseconds: 2199));
      expect(cubit.state.banner, isNotNull);
      async.elapse(const Duration(milliseconds: 1));
      expect(cubit.state.banner, isNull);

      cubit
        ..onHudState(wire())
        ..onHudEvent(kill('A1'))
        ..onHudEvent({'kind': 'banner', 'banner': 'bombPlanted', 'ms': 1800})
        ..onHudEvent({'kind': 'clear'});
      expect(cubit.state.feed, isEmpty);
      expect(cubit.state.banner, isNull);
      expect(cubit.state.hud, isNotNull, reason: 'o retrato continua');
      cubit
        ..onHudEvent({'kind': 'banner', 'banner': 'desconhecida', 'ms': 1})
        ..onHudEvent({'kind': 'explosao'})
        ..onHudEvent('x');
      expect(cubit.state.banner, isNull);
      unawaitedClose(cubit);
      async.flushTimers();
    });
  });
}

void unawaitedClose(HudCubit cubit) {
  // Dentro do fakeAsync: fecha sem esperar (os timers são cancelados).
  cubit.close().ignore();
}

Map<String, Object?> shopWire({int credits = 800}) => {
  'credits': credits,
  'categories': [
    {
      'cat': 'pistols',
      'items': [
        {'id': 'sparrow', 'kind': 'weapon', 'name': 'Sparrow', 'price': 0},
      ],
    },
  ],
};

void shopAndScoreTests() {
  test('loja: abre pelo evento, fecha quando a cena manda null', () async {
    final cubit = HudCubit();
    addTearDown(cubit.close);
    // Começo do round: o evento chega antes do primeiro shopState.
    cubit.onHudEvent({'kind': 'shop', 'open': true});
    expect(cubit.state.shopOpen, isTrue);
    expect(cubit.state.showShop, isFalse, reason: 'sem loja ainda');
    cubit.onShopState(shopWire());
    expect(cubit.state.showShop, isTrue);
    // O clear do mesmo começo de round não fecha a loja.
    cubit.onHudEvent({'kind': 'clear'});
    expect(cubit.state.showShop, isTrue);
    cubit.onShopState(shopWire(credits: 350));
    expect(cubit.state.shop!.credits, 350);
    // Fim da fase de compra.
    cubit.onShopState(null);
    expect(cubit.state.shop, isNull);
    expect(cubit.state.shopOpen, isFalse);
  });

  test('loja e placar: um fecha o outro; B alterna; Tab segura', () {
    final cubit = HudCubit();
    addTearDown(cubit.close);
    cubit
      ..onShopState(shopWire())
      ..onScoreState({
        'allySide': 'attack',
        'ally': <Object?>[],
        'enemy': <Object?>[],
      })
      ..toggleShop();
    expect(cubit.state.showShop, isTrue);
    cubit.setScoreboard(open: true);
    expect(cubit.state.showScore, isTrue);
    expect(cubit.state.shopOpen, isFalse);
    cubit.onHudEvent({'kind': 'shop', 'open': 'toggle'});
    expect(cubit.state.showShop, isTrue);
    expect(cubit.state.scoreOpen, isFalse);
    cubit.onHudEvent({'kind': 'shop', 'open': 'toggle'});
    expect(cubit.state.shopOpen, isFalse);
    cubit.onHudEvent({'kind': 'scoreboard', 'open': true});
    expect(cubit.state.showScore, isTrue);
    cubit.onHudEvent({'kind': 'scoreboard', 'open': false});
    expect(cubit.state.scoreOpen, isFalse);
  });

  test('placar não aparece no Estande de Treino', () {
    final cubit = HudCubit();
    addTearDown(cubit.close);
    cubit
      ..onScoreState({'allySide': 'attack', 'training': true})
      ..setScoreboard(open: true);
    expect(cubit.state.showScore, isFalse);
  });
}
