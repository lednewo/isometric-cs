import 'package:flutter/foundation.dart';
import 'package:isometric_cs/domain/entities/hud_event.dart';
import 'package:isometric_cs/domain/entities/hud_state.dart';
import 'package:isometric_cs/domain/entities/score_state.dart';
import 'package:isometric_cs/domain/entities/shop_state.dart';

/// Linha do feed de abates; [id] distingue abates iguais.
@immutable
class HudFeedEntry {
  const HudFeedEntry({required this.id, required this.kill});

  final int id;
  final HudKill kill;

  @override
  bool operator ==(Object other) =>
      other is HudFeedEntry && other.id == id && other.kill == kill;

  @override
  int get hashCode => Object.hash(id, kill);
}

/// O que o HUD do Flutter mostra: o último retrato da cena, o feed de
/// abates (mais novo primeiro), a faixa do meio da tela, a loja e o placar.
@immutable
class HudViewState {
  const HudViewState({
    this.hud,
    this.feed = const [],
    this.banner,
    this.shop,
    this.score,
    this.shopOpen = false,
    this.scoreOpen = false,
  });

  /// `null` = ainda sem round na cena.
  final HudState? hud;
  final List<HudFeedEntry> feed;
  final HudBanner? banner;

  /// A loja agora; `null` = o jogador não pode comprar.
  final ShopState? shop;
  final ScoreState? score;

  /// Pedido de loja aberta (só aparece se houver [shop]).
  final bool shopOpen;
  final bool scoreOpen;

  /// Loja na tela agora.
  bool get showShop => shopOpen && shop != null;

  /// Placar na tela agora (não há placar no Estande de Treino).
  bool get showScore => scoreOpen && score != null && !score!.training;

  HudViewState copyWith({
    HudState? hud,
    List<HudFeedEntry>? feed,
    HudBanner? Function()? banner,
    ShopState? Function()? shop,
    ScoreState? Function()? score,
    bool? shopOpen,
    bool? scoreOpen,
  }) => HudViewState(
    hud: hud ?? this.hud,
    feed: feed ?? this.feed,
    banner: banner != null ? banner() : this.banner,
    shop: shop != null ? shop() : this.shop,
    score: score != null ? score() : this.score,
    shopOpen: shopOpen ?? this.shopOpen,
    scoreOpen: scoreOpen ?? this.scoreOpen,
  );

  @override
  bool operator ==(Object other) =>
      other is HudViewState &&
      other.hud == hud &&
      listEquals(other.feed, feed) &&
      other.banner == banner &&
      other.shop == shop &&
      other.score == score &&
      other.shopOpen == shopOpen &&
      other.scoreOpen == scoreOpen;

  @override
  int get hashCode => Object.hash(
    hud,
    Object.hashAll(feed),
    banner,
    shop,
    score,
    shopOpen,
    scoreOpen,
  );
}
