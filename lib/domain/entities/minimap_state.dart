import 'dart:math' as math;

import 'package:flutter/foundation.dart';

/// O mapa visto de cima, uma letra por tile (mensagem `mapInfo`, uma vez por
/// partida): `#` parede, `x` caixa (só a casca), ` ` miolo vazio, `s` bomb
/// site, `p` zona roxa, `d` terra e `.` chão.
@immutable
class MinimapMap {
  const MinimapMap({
    required this.width,
    required this.height,
    required this.rows,
    required this.sites,
  });

  final int width;
  final int height;
  final List<String> rows;
  final List<MinimapSite> sites;

  /// `null` para mapa inválido (linhas que não batem com o tamanho).
  static MinimapMap? fromWire(Object? json) {
    if (json is! Map) return null;
    final width = json['width'];
    final height = json['height'];
    final rows = json['rows'];
    if (width is! int || height is! int || rows is! List) return null;
    if (width <= 0 || height <= 0 || rows.length != height) return null;
    final lines = <String>[];
    for (final r in rows) {
      if (r is! String || r.length != width) return null;
      lines.add(r);
    }
    return MinimapMap(
      width: width,
      height: height,
      rows: lines,
      sites: [
        if (json['sites'] case final List<Object?> list)
          for (final s in list)
            if (MinimapSite.fromWire(s) case final MinimapSite site) site,
      ],
    );
  }
}

/// Letra de um bomb site e o centro dele (metros).
@immutable
class MinimapSite {
  const MinimapSite({required this.name, required this.x, required this.y});

  final String name;
  final double x;
  final double y;

  static MinimapSite? fromWire(Object? json) {
    if (json is! Map) return null;
    final name = json['site'];
    final x = _num(json['x']);
    final y = _num(json['y']);
    if (name is! String || x == null || y == null) return null;
    return MinimapSite(name: name, x: x, y: y);
  }
}

/// Um agente (aliado ou você): posição em metros e ângulo em radianos.
@immutable
class MinimapAgent {
  const MinimapAgent({required this.x, required this.y, required this.angle});

  final double x;
  final double y;
  final double angle;

  static MinimapAgent? fromWire(Object? json) {
    if (json is! Map) return null;
    final x = _num(json['x']);
    final y = _num(json['y']);
    if (x == null || y == null) return null;
    return MinimapAgent(x: x, y: y, angle: _num(json['a']) ?? 0);
  }
}

/// Área do Pacificador (círculo em metros). [blink] é a opacidade da vez.
@immutable
class MinimapPeaceArea {
  const MinimapPeaceArea({
    required this.x,
    required this.y,
    required this.radius,
    required this.ally,
    required this.holding,
    required this.blink,
  });

  final double x;
  final double y;
  final double radius;

  /// Do seu time (azul-piscina) ou do inimigo (laranja).
  final bool ally;

  /// Ferrolho ainda segurando a ultimate (tracejado, sem contagem).
  final bool holding;
  final double blink;

  static MinimapPeaceArea? fromWire(Object? json) {
    if (json is! Map) return null;
    final x = _num(json['x']);
    final y = _num(json['y']);
    final r = _num(json['r']);
    if (x == null || y == null || r == null || r <= 0) return null;
    return MinimapPeaceArea(
      x: x,
      y: y,
      radius: r,
      ally: json['ally'] == true,
      holding: json['holding'] == true,
      blink: (_num(json['blink']) ?? 1).clamp(0, 1).toDouble(),
    );
  }
}

/// A bomba no mapa. [blink] pisca quando plantada; [defused] fica azul.
@immutable
class MinimapBomb {
  const MinimapBomb({
    required this.x,
    required this.y,
    required this.defused,
    required this.blink,
  });

  final double x;
  final double y;
  final bool defused;
  final double blink;

  static MinimapBomb? fromWire(Object? json) {
    if (json is! Map) return null;
    final x = _num(json['x']);
    final y = _num(json['y']);
    if (x == null || y == null) return null;
    return MinimapBomb(
      x: x,
      y: y,
      defused: json['defused'] == true,
      blink: (_num(json['blink']) ?? 1).clamp(0, 1).toDouble(),
    );
  }
}

/// O que se move no minimapa (mensagem `minimap`, ~30 por segundo). As
/// posições são em metros do mundo; o desenho é do Flutter.
@immutable
class MinimapState {
  const MinimapState({
    required this.focusX,
    required this.focusY,
    this.yaw = math.pi / 4,
    this.dark = false,
    this.player,
    this.allies = const [],
    this.bomb,
    this.storm = const [],
    this.peace = const [],
    this.stepRange,
    this.stepFade = 0,
  });

  /// Quem a câmera segue (o centro do minimapa).
  final double focusX;
  final double focusY;

  /// Giro da câmera em radianos: o minimapa gira igual (0 = norte para
  /// cima, câmera estilo Brawl Stars; π/4 = isométrica). Sem `yaw` no
  /// retrato, π/4.
  final double yaw;

  /// Dentro da Nevasca: minimapa todo preto.
  final bool dark;

  /// Você (só vivo): seta verde com o cone de visão.
  final MinimapAgent? player;
  final List<MinimapAgent> allies;
  final MinimapBomb? bomb;

  /// Tiles (índice `y * largura + x`) cobertos pela Nevasca do seu time.
  final List<int> storm;
  final List<MinimapPeaceArea> peace;

  /// Alcance do barulho dos passos (metros) e quanto ainda se vê (0 a 1).
  final double? stepRange;
  final double stepFade;

  /// `null` para retrato inválido.
  static MinimapState? fromWire(Object? json) {
    if (json is! Map) return null;
    final fx = _num(json['fx']);
    final fy = _num(json['fy']);
    if (fx == null || fy == null) return null;
    final steps = json['steps'];
    return MinimapState(
      focusX: fx,
      focusY: fy,
      yaw: _num(json['yaw']) ?? math.pi / 4,
      dark: json['dark'] == true,
      player: MinimapAgent.fromWire(json['player']),
      allies: [
        if (json['allies'] case final List<Object?> list)
          for (final a in list)
            if (MinimapAgent.fromWire(a) case final MinimapAgent agent) agent,
      ],
      bomb: MinimapBomb.fromWire(json['bomb']),
      storm: [
        if (json['storm'] case final List<Object?> list)
          for (final k in list)
            if (k is int) k,
      ],
      peace: [
        if (json['peace'] case final List<Object?> list)
          for (final p in list)
            if (MinimapPeaceArea.fromWire(p) case final MinimapPeaceArea area)
              area,
      ],
      stepRange: steps is Map ? _num(steps['r']) : null,
      stepFade: steps is Map
          ? (_num(steps['fade']) ?? 0).clamp(0, 1).toDouble()
          : 0,
    );
  }
}

double? _num(Object? v) => v is num && v.isFinite ? v.toDouble() : null;
