import 'package:flutter/painting.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:isometric_cs/domain/entities/agent_kind.dart';
import 'package:isometric_cs/domain/entities/game_map.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';
import 'package:isometric_cs/presentation/match/match_web_gateway.dart';
import 'package:mocktail/mocktail.dart';
import 'package:webview_flutter/webview_flutter.dart';

class MockWebViewController extends Mock implements WebViewController;

void main() {
  late MockWebViewController controller;
  late MatchWebGateway gateway;

  setUp(() {
    controller = MockWebViewController();
    when(() => controller.runJavaScript(any())).thenAnswer((_) async {});
    when(() => controller.reload()).thenAnswer((_) async {});
    gateway = MatchWebGateway(controller);
  });

  test('startRound serializa id e lado', () async {
    await gateway.startRound(roundId: 3, playerSide: TeamSide.defense);
    verify(
      () => controller.runJavaScript(
        'window.App?.startRound({"roundId":3,"playerSide":"defense"});',
      ),
    ).called(1);
  });

  test('startRound envia o agente do jogador quando há um', () async {
    await gateway.startRound(
      roundId: 1,
      playerSide: TeamSide.attack,
      matchRound: 1,
      playerAgent: AgentKind.arpao,
    );
    verify(
      () => controller.runJavaScript(
        'window.App?.startRound({"roundId":1,"playerSide":"attack",'
        '"matchRound":1,"playerAgent":"arpao"});',
      ),
    ).called(1);
  });

  test('botões do HUD viram o comando input', () async {
    await gateway.holdAction(down: true);
    await gateway.holdAction(down: false);
    await gateway.pressButton(HudButton.reload);
    await gateway.pressButton(HudButton.pickup);
    await gateway.setWalk(on: true);
    await gateway.buy('wasp');
    for (final js in [
      'window.App?.buy({"item":"wasp"});',
      'window.App?.input({"button":"action","down":true});',
      'window.App?.input({"button":"action","down":false});',
      'window.App?.input({"button":"reload"});',
      'window.App?.input({"button":"pickup"});',
      'window.App?.input({"button":"walk","on":true});',
    ]) {
      verify(() => controller.runJavaScript(js)).called(1);
    }
  });

  test('startRound envia o mapa escolhido', () async {
    await gateway.startRound(
      roundId: 1,
      playerSide: TeamSide.defense,
      map: GameMap.canal,
    );
    verify(
      () => controller.runJavaScript(
        'window.App?.startRound({"roundId":1,"playerSide":"defense",'
        '"map":"canal"});',
      ),
    ).called(1);
  });

  test('startTraining envia o agente', () async {
    await gateway.startTraining(playerAgent: AgentKind.nevoa);
    await gateway.startTraining();
    verify(
      () => controller.runJavaScript(
        'window.App?.startTraining({"playerAgent":"nevoa"});',
      ),
    ).called(1);
    verify(
      () => controller.runJavaScript('window.App?.startTraining({});'),
    ).called(1);
  });

  test('showMatchSummary envia o resultado e o placar', () async {
    await gateway.showMatchSummary(
      playerWon: true,
      playerScore: 8,
      enemyScore: 5,
    );
    verify(
      () => controller.runJavaScript(
        'window.App?.showMatchSummary({"playerWon":true,"playerScore":8,'
        '"enemyScore":5});',
      ),
    ).called(1);
  });

  test('pause e resume sem payload', () async {
    await gateway.pause();
    await gateway.resume();
    verify(() => controller.runJavaScript('window.App?.pause();')).called(1);
    verify(() => controller.runJavaScript('window.App?.resume();')).called(1);
  });

  test('setLabels escapa aspas e quebras de linha', () async {
    await gateway.setLabels({'plant': 'Diz "oi"\n</script>'});
    verify(
      () => controller.runJavaScript(
        r'window.App?.setLabels({"plant":"Diz \"oi\"\n</script>"});',
      ),
    ).called(1);
  });

  test('reload delega ao controller', () async {
    await gateway.reload();
    verify(() => controller.reload()).called(1);
  });

  test('setInsets envia as áreas seguras e a faixa do topo', () async {
    await gateway.setInsets(
      const EdgeInsets.only(left: 40.4, top: 24, right: 0, bottom: 12),
      bar: 32,
    );
    verify(
      () => controller.runJavaScript(
        'window.App?.setInsets({"top":24.0,"right":0.0,"bottom":12.0,'
        '"left":40.0,"bar":32.0});',
      ),
    ).called(1);
  });
}
