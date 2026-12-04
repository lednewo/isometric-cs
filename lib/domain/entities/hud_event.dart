import 'package:flutter/foundation.dart';
import 'package:isometric_cs/domain/entities/game_map.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';

/// Faixa do meio da tela; o texto vem do l10n.
enum HudBannerKind {
  /// Nome do mapa no começo da partida.
  map('map'),

  /// Quantos inimigos o Pacificador paralisou.
  pacified('pacified'),
  bombPlanted('bombPlanted'),
  ultReady('ultReady');

  HudBannerKind(this.wireName);

  final String wireName;

  static HudBannerKind? fromWire(Object? value) {
    for (final kind in values) {
      if (kind.wireName == value) return kind;
    }
    return null;
  }
}

/// Um nome no feed de abates, com o lado (cor).
@immutable
class HudFeedName {
  const HudFeedName({required this.name, required this.side});

  final String name;
  final TeamSide side;

  static HudFeedName? fromWire(Object? json) {
    if (json is! Map) return null;
    final name = json['name'];
    final side = TeamSide.fromWire(json['team']);
    if (name is! String || side == null) return null;
    return HudFeedName(name: name, side: side);
  }

  @override
  bool operator ==(Object other) =>
      other is HudFeedName && other.name == name && other.side == side;

  @override
  int get hashCode => Object.hash(name, side);
}

/// Evento do HUD mandado pela cena (`hudEvent`).
sealed class HudEvent {
  const HudEvent();

  /// `null` para evento desconhecido ou inválido (contrato tolerante).
  static HudEvent? fromWire(Object? json) {
    if (json is! Map) return null;
    switch (json['kind']) {
      case 'clear':
        return const HudClear();
      case 'kill':
        final victim = HudFeedName.fromWire(json['victim']);
        if (victim == null) return null;
        return HudKill(
          killer: HudFeedName.fromWire(json['killer']),
          victim: victim,
        );
      case 'banner':
        final kind = HudBannerKind.fromWire(json['banner']);
        final ms = json['ms'];
        if (kind == null || ms is! num || !ms.isFinite || ms <= 0) return null;
        final count = json['count'];
        return HudBanner(
          kind: kind,
          duration: Duration(milliseconds: ms.round().clamp(1, 10000)),
          map: GameMap.fromWire(json['map']),
          count: count is num && count.isFinite ? count.round() : 0,
        );
      case 'shop':
        // `true`/`false` abre/fecha; `'toggle'` (tecla B) alterna.
        final open = json['open'];
        if (open == 'toggle') return const HudShopToggle();
        if (open is! bool) return null;
        return HudShopToggle(open: open);
      case 'scoreboard':
        final open = json['open'];
        if (open is! bool) return null;
        return HudScoreboardToggle(open: open);
    }
    return null;
  }
}

/// Abre ([open] `true`), fecha (`false`) ou alterna (`null`) a loja.
@immutable
class HudShopToggle extends HudEvent {
  const HudShopToggle({this.open});

  final bool? open;

  @override
  bool operator ==(Object other) =>
      other is HudShopToggle && other.open == open;

  @override
  int get hashCode => open.hashCode;
}

/// Abre ou fecha o placar de abates (Tab segurado no teclado).
@immutable
class HudScoreboardToggle extends HudEvent {
  const HudScoreboardToggle({required this.open});

  final bool open;

  @override
  bool operator ==(Object other) =>
      other is HudScoreboardToggle && other.open == open;

  @override
  int get hashCode => open.hashCode;
}

/// Round novo: feed e faixa somem.
class HudClear extends HudEvent {
  const HudClear();
}

/// Abate. Sem [killer] = explosão da bomba.
@immutable
class HudKill extends HudEvent {
  const HudKill({required this.victim, this.killer});

  final HudFeedName? killer;
  final HudFeedName victim;

  @override
  bool operator ==(Object other) =>
      other is HudKill && other.killer == killer && other.victim == victim;

  @override
  int get hashCode => Object.hash(killer, victim);
}

/// Faixa no meio da tela por [duration].
@immutable
class HudBanner extends HudEvent {
  const HudBanner({
    required this.kind,
    required this.duration,
    this.map,
    this.count = 0,
  });

  final HudBannerKind kind;
  final Duration duration;

  /// Mapa (faixa [HudBannerKind.map]).
  final GameMap? map;

  /// Inimigos paralisados (faixa [HudBannerKind.pacified]).
  final int count;

  @override
  bool operator ==(Object other) =>
      other is HudBanner &&
      other.kind == kind &&
      other.duration == duration &&
      other.map == map &&
      other.count == count;

  @override
  int get hashCode => Object.hash(kind, duration, map, count);
}
