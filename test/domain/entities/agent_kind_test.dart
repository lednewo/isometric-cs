import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:isometric_cs/domain/entities/agent_kind.dart';

void main() {
  test('fromWire converte e é tolerante', () {
    for (final agent in AgentKind.values) {
      expect(AgentKind.fromWire(agent.wireName), agent);
    }
    expect(AgentKind.fromWire('chefao'), isNull);
    expect(AgentKind.fromWire(null), isNull);
  });

  test('mesmos agentes do config.js e da seleção (selecao.js)', () {
    final game = File('assets/webview/config/config.js').readAsStringSync();
    final select = File('assets/webview/presentation/agent_select/selecao.js')
        .readAsStringSync();
    final wire = AgentKind.values.map((a) => "'${a.wireName}'").join(', ');
    expect(game, contains('const AGENT_KINDS = [$wire];'));
    for (final agent in AgentKind.values) {
      expect(select, contains("id:'${agent.wireName}'"));
    }
  });
}
