import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:isometric_cs/domain/entities/agent_kind.dart';
import 'package:isometric_cs/domain/entities/agent_profile.dart';

void main() {
  test('fromWire converte e é tolerante', () {
    for (final agent in AgentKind.values) {
      expect(AgentKind.fromWire(agent.wireName), agent);
    }
    expect(AgentKind.fromWire('chefao'), isNull);
    expect(AgentKind.fromWire(null), isNull);
  });

  test('mesmos agentes do config.js e da ficha da seleção', () {
    final game = File('assets/webview/config/config.js').readAsStringSync();
    final wire = AgentKind.values.map((a) => "'${a.wireName}'").join(', ');
    expect(game, contains('const AGENT_KINDS = [$wire];'));
    expect(
      AgentProfile.rosterOrder.toSet(),
      AgentKind.values.toSet(),
      reason: 'todo agente aparece na lista',
    );
    for (final kind in AgentKind.values) {
      expect(AgentProfile.of(kind).kind, kind);
      expect(AgentProfile.of(kind).abilities, hasLength(4));
    }
  });

  test('preços e abates da ficha são os do config.js', () {
    final game = File('assets/webview/config/config.js').readAsStringSync();
    expect(game, contains('abilityPrices: { e: 200, c: 500 }'));
    expect(game, contains('ultKills: ${AgentProfile.ultKills},'));
    for (final kind in AgentKind.values) {
      final a = AgentProfile.of(kind).abilities;
      // Vaga "EM BREVE" (Xereta: só a ultimate por enquanto) não tem preço.
      if (!a[0].isSoon) expect(a[0].cost, AbilityCostKind.signature);
      if (!a[1].isSoon) expect(a[1].price, 200);
      if (!a[2].isSoon) expect(a[2].price, 500);
      expect(a[3].isUltimate, isTrue);
    }
  });
}
