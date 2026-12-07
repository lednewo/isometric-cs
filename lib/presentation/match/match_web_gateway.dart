import 'dart:convert';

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
/// |              |              | canal, refinaria ou selva; sem =     |
/// |              |              | sorteio)                             |
/// | Flutter → JS | `startTraining` | `{playerAgent?}` (Estande de Treino) |
/// | Flutter → JS | `pause`      | —                                    |
/// | Flutter → JS | `resume`     | —                                    |
/// | Flutter → JS | `setPlayerName` | `{name}`: nome do jogador ("Você") |
/// | Flutter → JS | `input`      | botões do HUD: `{button: action,`    |
/// |              |              | `down}`, `{button: reload/drop/`     |
/// |              |              | `pickup/swap/knife}`, `{button:`     |
/// |              |              | `walk, on}`,                         |
/// |              |              | `{button: ability, slot: q/e/c/x}`   |
/// | Flutter → JS | `buy`        | `{item}`: compra/vende na loja (id   |
/// |              |              | do arsenal, `ab_e`, `ab_c`)          |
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

  /// Nome do jogador na tabela e no feed (localizado; vale na próxima
  /// partida/treino).
  Future<void> setPlayerName(String name) =>
      _run('setPlayerName', {'name': name});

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
  pickup('pickup'),

  /// Troca principal ↔ pistola (com a faca na mão, volta para a arma).
  swap('swap'),

  /// Puxa (ou guarda) a faca.
  knife('knife'),

  /// Morto: passa a câmera para o próximo aliado vivo.
  spectate('spectate');

  HudButton(this.wireName);

  final String wireName;
}
