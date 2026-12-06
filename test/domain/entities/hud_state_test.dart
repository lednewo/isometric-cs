import 'package:flutter_test/flutter_test.dart';
import 'package:isometric_cs/domain/entities/agent_kind.dart';
import 'package:isometric_cs/domain/entities/hud_state.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';

/// Retrato como o `hud_state.js` manda (ver scene_smoke_test.js).
Map<String, Object?> wire() => {
  'mode': 'match',
  'phase': 'live',
  'playerSide': 'attack',
  'timer': 87,
  'bombPlanted': false,
  'aliveAttack': 4,
  'aliveDefense': 5,
  'objective': {'kind': 'attack', 'site': 'B'},
  'player': {
    'alive': true,
    'agent': 'nevoa',
    'hp': 73,
    'armor': 50,
    'weapon': 'wasp',
    'weaponName': 'Wasp',
    'ammo': 12,
    'reserve': 36,
    'reloading': false,
    'hasBomb': true,
    'spareWeapon': 'Sparrow',
    'knife': true,
  },
  'credits': 2400,
  'creditsGain': 0,
  'infiniteCredits': false,
  'action': 'plant',
  'actionActive': true,
  'progress': {'kind': 'planting', 'value': 0.4},
  'canDropBomb': true,
  'pickupWeapon': null,
  'canShop': false,
  'statuses': [
    {'kind': 'detained', 'seconds': 3},
    {'kind': 'blind'},
    {'kind': 'flying'},
  ],
  'equippedAbility': 'Geada',
  'spectating': null,
  'effects': {'blind': 0.5, 'frost': true, 'shock': false, 'voltage': 0},
  'abilities': {
    'silenced': false,
    'slots': [
      {
        'slot': 'q',
        'ability': 'smoke',
        'name': 'Cortina Gélida',
        'charges': 3,
        'ready': true,
        'equipped': true,
        'cooldown': null,
      },
      {'slot': 'e', 'name': 'Frente Fria', 'charges': 0, 'ready': false},
      {'slot': 'z', 'name': '???'},
      {
        'slot': 'x',
        'name': 'Nevasca',
        'kills': 3,
        'needed': 5,
        'ready': false,
        'active': false,
      },
    ],
  },
};

void main() {
  test('lê o retrato completo', () {
    final hud = HudState.fromWire(wire())!;
    expect(hud.training, isFalse);
    expect(hud.phase, HudPhase.live);
    expect(hud.playerSide, TeamSide.attack);
    expect(hud.timer, 87);
    expect(hud.aliveAttack, 4);
    expect(
      hud.objective,
      const HudObjective(kind: HudObjectiveKind.attack, site: 'B'),
    );
    expect(hud.player!.agent, AgentKind.nevoa);
    expect(hud.player!.hp, 73);
    expect(hud.player!.weaponName, 'Wasp');
    expect(hud.player!.spareWeapon, 'Sparrow');
    expect(hud.player!.knife, isTrue);
    expect(hud.credits, 2400);
    expect(hud.action, HudAction.plant);
    expect(hud.actionActive, isTrue);
    expect(
      hud.progress,
      const HudProgress(action: HudAction.plant, value: 0.4),
    );
    expect(hud.statuses, const [
      HudStatus(kind: HudStatusKind.detained, seconds: 3),
      HudStatus(kind: HudStatusKind.blind),
    ], reason: 'estado desconhecido é ignorado');
    expect(hud.equippedAbility, 'Geada');
    expect(hud.effects, const HudEffects(blind: 0.5, frost: true));
  });

  test('barra de habilidades: lê os slots e ignora o desconhecido', () {
    final bar = HudState.fromWire(wire())!.abilities!;
    expect(bar.slots.map((a) => a.slot), [
      AbilitySlot.q,
      AbilitySlot.e,
      AbilitySlot.x,
    ]);
    expect(bar.slots.first.charges, 3);
    expect(bar.slots.first.equipped, isTrue);
    expect(bar.slots.last.isUltimate, isTrue);
    expect(bar.slots.last.kills, 3);
    expect(
      HudState.fromWire({...wire(), 'abilities': null})!.abilities,
      isNull,
    );
  });

  test('silenciado (Pássaro Inibidor): lê a contagem regressiva', () {
    final slots = [
      {'slot': 'q', 'name': 'Drone Libélula', 'ready': true},
    ];
    final locked = HudAbilities.fromWire({
      'silenced': true,
      'silencedLeft': 12,
      'slots': slots,
    })!;
    expect(locked.silenced, isTrue);
    expect(locked.silencedLeft, 12);
    final bad = HudAbilities.fromWire({
      'silenced': true,
      'silencedLeft': 'doze',
      'slots': slots,
    })!;
    expect(bad.silencedLeft, isNull);
    expect(locked == bad, isFalse);
  });

  test('igualdade por valor', () {
    expect(HudState.fromWire(wire()), HudState.fromWire(wire()));
  });

  test('sem o essencial, ignora', () {
    expect(HudState.fromWire(null), isNull);
    expect(HudState.fromWire('x'), isNull);
    expect(HudState.fromWire({...wire(), 'phase': 'pausa'}), isNull);
    expect(HudState.fromWire({...wire(), 'playerSide': null}), isNull);
    expect(HudState.fromWire({...wire(), 'objective': 'A'}), isNull);
  });

  test('tipos errados viram padrão (contrato tolerante)', () {
    final hud = HudState.fromWire({
      ...wire(),
      'timer': null,
      'credits': '9000',
      'player': 'eu',
      'progress': {'kind': 'dançando', 'value': 2},
      'statuses': 3,
      'effects': {'blind': 7, 'voltage': double.nan},
      'objective': {
        'kind': 'defense',
        'sites': ['A', 1, 'B'],
      },
    })!;
    expect(hud.timer, isNull, reason: 'bomba plantada: sem contagem');
    expect(hud.credits, 0);
    expect(hud.player, isNull);
    expect(hud.progress, isNull);
    expect(hud.statuses, isEmpty);
    expect(hud.effects.blind, 1);
    expect(hud.effects.voltage, 0);
    expect(hud.objective.sites, ['A', 'B']);
  });

  test('treino', () {
    final hud = HudState.fromWire({
      ...wire(),
      'mode': 'training',
      'objective': {'kind': 'training'},
    })!;
    expect(hud.training, isTrue);
    expect(hud.objective.kind, HudObjectiveKind.training);
  });

  test('morto assistindo um aliado: lê o aliado e mostra os dados dele', () {
    final hud = HudState.fromWire({
      ...wire(),
      'player': {'alive': false, 'hp': 0},
      'viewed': {'alive': true, 'hp': 73, 'armor': 25, 'ammo': 12},
      'canSpectateNext': true,
    })!;
    expect(hud.viewed?.hp, 73);
    expect(hud.canSpectateNext, isTrue);
    expect(hud.shownPlayer?.hp, 73);
    expect(hud.shownPlayer?.ammo, 12);
    final alive = HudState.fromWire(wire())!;
    expect(alive.shownPlayer, alive.player);
    expect(alive.canSpectateNext, isFalse);
  });
}
