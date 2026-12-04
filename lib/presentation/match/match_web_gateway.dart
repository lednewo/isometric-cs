import 'dart:convert';

import 'package:flutter/painting.dart';
import 'package:isometric_cs/domain/entities/agent_kind.dart';
import 'package:isometric_cs/domain/entities/game_map.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';
import 'package:webview_flutter/webview_flutter.dart';

/// Único ponto de saída Flutter → JS da cena do jogo
/// (`assets/webview/game.js`, objeto `window.App`).
///
/// Contrato da ponte (mudou um lado, atualize o outro e os testes):
///
/// | Sentido      | Nome         | Payload                              |
/// |--------------|--------------|--------------------------------------|
/// | Flutter → JS | `startRound` | `{roundId, playerSide, matchRound?,` |
/// |              |              | `playerAgent?, map?}` (map: porto,   |
/// |              |              | canal ou refinaria; sem = sorteio)   |
/// | Flutter → JS | `startTraining` | `{playerAgent?}` (Estande de Treino) |
/// | Flutter → JS | `pause`      | —                                    |
/// | Flutter → JS | `resume`     | —                                    |
/// | Flutter → JS | `setLabels`  | `{chave: texto}` do HUD              |
/// | Flutter → JS | `showMatchSummary` | `{playerWon, playerScore,`     |
/// |              |              | `enemyScore}`: placar geral e MVPs   |
/// |              |              | no fim da partida (some no próximo   |
/// |              |              | `startRound`/`startTraining`)        |
/// | Flutter → JS | `setInsets`  | `{top, right, bottom, left, bar}`    |
/// |              |              | em px lógicos (áreas seguras + faixa |
/// |              |              | do Flutter no topo, no meio)         |
/// | JS → Flutter | `ready`      | —                                    |
/// | JS → Flutter | `roundEnded` | `{roundId, winner, reason}`          |
/// | JS → Flutter | `error`      | `{message}`                          |
///
/// `matchRound`: número do round na partida (1 = partida nova, o JS zera o
/// placar de abates). `playerAgent`: `wireName` de [AgentKind] (sem ele, o
/// JS usa a Faísca);
/// os bots ficam com os outros agentes. `winner`: `attack`/`defense`;
/// `reason`: `elimination`, `time`, `bomb`, `defuse`. O JS emite
/// `roundEnded` uma única vez por round e o Cubit
/// ignora `roundId` que não seja o atual.
class MatchWebGateway {
  MatchWebGateway(this._controller);

  final WebViewController _controller;

  Future<void> startRound({
    required int roundId,
    required TeamSide playerSide,
    int? matchRound,
    AgentKind? playerAgent,
    GameMap? map,
  }) => _run('startRound', {
    'roundId': roundId,
    'playerSide': playerSide.wireName,
    if (matchRound != null) 'matchRound': matchRound,
    if (playerAgent != null) 'playerAgent': playerAgent.wireName,
    if (map != null) 'map': map.wireName,
  });

  /// Estande de Treino: sala com bonecos, sem rounds (não há `roundEnded`).
  Future<void> startTraining({AgentKind? playerAgent}) => _run(
    'startTraining',
    {if (playerAgent != null) 'playerAgent': playerAgent.wireName},
  );

  /// Fim de partida: o JS mostra o placar geral e os MVPs (ele tem os
  /// abates de todo mundo); os botões ficam na barra do Flutter embaixo.
  Future<void> showMatchSummary({
    required bool playerWon,
    required int playerScore,
    required int enemyScore,
  }) => _run('showMatchSummary', {
    'playerWon': playerWon,
    'playerScore': playerScore,
    'enemyScore': enemyScore,
  });

  Future<void> pause() => _run('pause');

  Future<void> resume() => _run('resume');

  /// Textos do HUD já localizados; `{site}` e `{name}` são preenchidos no JS.
  Future<void> setLabels(Map<String, String> labels) =>
      _run('setLabels', labels);

  /// Áreas seguras (notch, barras do sistema) para o HUD do JS desviar,
  /// porque nem toda WebView Android informa o recorte da câmera no CSS.
  /// [bar] = altura que o Flutter ocupa no topo, no meio da tela (placar da
  /// partida, botão Sair do treino): o HUD do round desce por ela.
  Future<void> setInsets(EdgeInsets padding, {double bar = 0}) =>
      _run('setInsets', {
        'top': padding.top.roundToDouble(),
        'right': padding.right.roundToDouble(),
        'bottom': padding.bottom.roundToDouble(),
        'left': padding.left.roundToDouble(),
        'bar': bar.roundToDouble(),
      });

  Future<void> reload() => _controller.reload();

  Future<void> _run(String command, [Map<String, Object?>? payload]) {
    final arg = payload == null ? '' : jsonEncode(payload);
    return _controller.runJavaScript('window.App?.$command($arg);');
  }
}
