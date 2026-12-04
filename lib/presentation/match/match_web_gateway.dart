import 'dart:convert';

import 'package:flutter/painting.dart';
import 'package:isometric_cs/domain/entities/agent_kind.dart';
import 'package:isometric_cs/domain/entities/game_map.dart';
import 'package:isometric_cs/domain/entities/hud_state.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';
import 'package:webview_flutter/webview_flutter.dart';

/// Único ponto de saída Flutter → JS da cena do jogo
/// (`assets/webview/presentation/match/commands.js` e `main.js`, objeto `window.App`).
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
/// | Flutter → JS | `input`      | botões do HUD: `{button: action,`    |
/// |              |              | `down}`, `{button: reload/drop/`     |
/// |              |              | `pickup}`, `{button: walk, on}`,     |
/// |              |              | `{button: ability, slot: q/e/c/x}`   |
/// | Flutter → JS | `buy`        | `{item}`: compra/vende na loja (id   |
/// |              |              | do arsenal, `ab_e`, `ab_c`)          |
/// | Flutter → JS | `setInsets`  | `{top, right, bottom, left, bar}`    |
/// |              |              | em px lógicos (áreas seguras + faixa |
/// |              |              | do Flutter no topo, no meio)         |
/// | JS → Flutter | `ready`      | —                                    |
/// | JS → Flutter | `roundEnded` | `{roundId, winner, reason}`          |
/// | JS → Flutter | `hudState`   | `{state}`: retrato do HUD, só dados  |
/// |              |              | (ver `HudState`); sai quando muda,   |
/// |              |              | no máximo ~15 por segundo            |
/// | JS → Flutter | `hudEvent`   | `{event}`: `{kind: clear}`,          |
/// |              |              | `{kind: kill, killer?, victim}`      |
/// |              |              | (`{name, team}`), `{kind: banner,`   |
/// |              |              | `banner, ms, map?, count?}`,         |
/// |              |              | `{kind: shop, open: bool/'toggle'}`, |
/// |              |              | `{kind: scoreboard, open}`           |
/// | JS → Flutter | `mapInfo`    | `{map}`: grade do minimapa           |
/// | JS → Flutter | `minimap`    | `{state}`: o que se move no minimapa |
/// |              |              | (ver `MinimapState`), ~30 por segundo|
/// | JS → Flutter | `worldLabels`| `{labels}`: danos e contagem do      |
/// |              |              | Pacificador, na tela (ver            |
/// |              |              | `WorldLabel`), ~30 por segundo       |
/// | JS → Flutter | `shopState`  | `{state}`: loja (ver `ShopState`) ou |
/// |              |              | `null` sem fase de compra            |
/// | JS → Flutter | `scoreState` | `{state}`: placar (ver `ScoreState`) |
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

  /// Segura (`true`) ou solta o botão de plantar/desarmar.
  Future<void> holdAction({required bool down}) =>
      _run('input', {'button': 'action', 'down': down});

  /// Toque num botão de uma vez só do HUD.
  Future<void> pressButton(HudButton button) =>
      _run('input', {'button': button.wireName});

  /// Toque na habilidade: prepara (ou cancela); o próximo tiro usa.
  Future<void> useAbility(AbilitySlot slot) =>
      _run('input', {'button': 'ability', 'slot': slot.wireName});

  /// Liga/desliga o andar sem som (botão ANDAR).
  Future<void> setWalk({required bool on}) =>
      _run('input', {'button': 'walk', 'on': on});

  /// Compra (ou vende, se já comprou neste round) o item da loja: id do
  /// arsenal ou `ab_e`/`ab_c`.
  Future<void> buy(String item) => _run('buy', {'item': item});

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

/// Botões de um toque do HUD que vão para a cena (`input`).
enum HudButton {
  reload('reload'),
  drop('drop'),
  pickup('pickup');

  HudButton(this.wireName);

  final String wireName;
}
