import 'package:flutter_test/flutter_test.dart';
import 'package:isometric_cs/domain/entities/agent_kind.dart';
import 'package:isometric_cs/domain/entities/hud_event.dart';
import 'package:isometric_cs/domain/entities/hud_state.dart';
import 'package:isometric_cs/domain/entities/score_state.dart';
import 'package:isometric_cs/domain/entities/shop_state.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';

void main() {
  group('ShopState.fromWire', () {
    test('lê categorias e itens; ignora o inválido', () {
      final shop = ShopState.fromWire({
        'credits': 800,
        'infinite': false,
        'nextMinimum': 2000,
        'categories': [
          {
            'cat': 'pistols',
            'items': [
              {
                'id': 'sparrow',
                'kind': 'weapon',
                'name': 'Sparrow',
                'price': 0,
                'owned': true,
                'poor': false,
              },
              {'id': 'bad', 'kind': 'weapon'}, // sem preço
              {'id': 'x', 'kind': 'nave', 'price': 1}, // tipo desconhecido
            ],
          },
          {
            'cat': 'armor',
            'items': [
              {
                'id': 'heavyarmor',
                'kind': 'armor',
                'value': 100,
                'price': 1000,
              },
            ],
          },
          {
            'cat': 'abilities',
            'items': [
              {
                'id': 'ab_e',
                'kind': 'ability',
                'slot': 'e',
                'ability': 'coldfront',
                'name': 'Frente Fria',
                'price': 200,
                'poor': true,
              },
            ],
          },
          {'cat': 'naves', 'items': <Object?>[]},
          'lixo',
        ],
      })!;
      expect(shop.credits, 800);
      expect(shop.nextMinimum, 2000);
      expect(shop.categories.map((c) => c.kind), [
        ShopCategoryKind.pistols,
        ShopCategoryKind.armor,
        ShopCategoryKind.abilities,
      ]);
      expect(shop.categories.first.items, [
        const ShopItem(
          id: 'sparrow',
          kind: ShopItemKind.weapon,
          name: 'Sparrow',
          price: 0,
          owned: true,
        ),
      ]);
      expect(shop.categories[1].items.single.armor, 100);
      final ability = shop.categories[2].items.single;
      expect(ability.slot, AbilitySlot.e);
      expect(ability.ability, 'coldfront');
      expect(ability.poor, isTrue);
    });

    test('null, sem categorias ou desempate', () {
      expect(ShopState.fromWire(null), isNull);
      expect(ShopState.fromWire({'credits': 1}), isNull);
      final tie = ShopState.fromWire({
        'credits': null,
        'infinite': true,
        'nextMinimum': null,
        'categories': <Object?>[],
      })!;
      expect(tie.infinite, isTrue);
      expect(tie.credits, isNull);
      expect(tie.nextMinimum, isNull);
    });

    test('igualdade por valor', () {
      Map<String, Object?> json() => {
        'credits': 10,
        'categories': [
          {
            'cat': 'rifles',
            'items': [
              {'id': 'warden', 'kind': 'weapon', 'price': 2900},
            ],
          },
        ],
      };
      expect(ShopState.fromWire(json()), ShopState.fromWire(json()));
      expect(
        ShopState.fromWire(json()).hashCode,
        ShopState.fromWire(json()).hashCode,
      );
    });
  });

  group('ScoreState.fromWire', () {
    test('lê as duas equipes', () {
      final score = ScoreState.fromWire({
        'allySide': 'defense',
        'training': false,
        'infinite': false,
        'ally': [
          {
            'name': 'Você',
            'agent': 'nevoa',
            'score': 300,
            'k': 2,
            'd': 1,
            'a': 3,
            'credits': 2300,
            'isPlayer': true,
          },
          {'agent': 'aurora'}, // sem nome: ignorado
        ],
        'enemy': [
          {'name': 'Bot', 'agent': '???', 'score': 0, 'credits': null},
        ],
      })!;
      expect(score.allySide, TeamSide.defense);
      expect(
        score.ally.single,
        const ScoreRow(
          name: 'Você',
          agent: AgentKind.nevoa,
          score: 300,
          kills: 2,
          deaths: 1,
          assists: 3,
          credits: 2300,
          isPlayer: true,
        ),
      );
      expect(score.enemy.single.agent, isNull);
      expect(score.enemy.single.credits, isNull);
      expect(ScoreState.fromWire('x'), isNull);
    });
  });

  test('HudEvent: loja e placar', () {
    expect(
      HudEvent.fromWire({'kind': 'shop', 'open': true}),
      const HudShopToggle(open: true),
    );
    expect(
      HudEvent.fromWire({'kind': 'shop', 'open': 'toggle'}),
      const HudShopToggle(),
    );
    expect(HudEvent.fromWire({'kind': 'shop', 'open': 1}), isNull);
    expect(
      HudEvent.fromWire({'kind': 'scoreboard', 'open': false}),
      const HudScoreboardToggle(open: false),
    );
    expect(HudEvent.fromWire({'kind': 'scoreboard'}), isNull);
  });

  test('nomes dos agentes são os mesmos do JS', () {
    expect(AgentKind.values.map((a) => a.title), [
      'Faísca',
      'Arpão',
      'Aurora',
      'Névoa',
      'Ferrolho',
      'Vex',
      'Bedrock',
    ]);
  });
}
