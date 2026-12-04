import 'dart:async';

import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:isometric_cs/domain/entities/hud_event.dart';
import 'package:isometric_cs/domain/entities/hud_state.dart';
import 'package:isometric_cs/domain/entities/score_state.dart';
import 'package:isometric_cs/domain/entities/shop_state.dart';
import 'package:isometric_cs/presentation/hud/view_model/hud_view_state.dart';

/// HUD do round no Flutter (partida e Estande de Treino). Recebe da cena o
/// retrato `hudState`, a loja (`shopState`), o placar (`scoreState`) e os
/// eventos `hudEvent` (feed de abates, faixas, abrir/fechar loja e placar).
class HudCubit extends Cubit<HudViewState> {
  HudCubit({this.feedLifetime = const Duration(seconds: 5)})
    : super(const HudViewState());

  /// Quanto tempo cada abate fica no feed.
  final Duration feedLifetime;

  /// Linhas guardadas no feed (a View mostra 3 ou 4, conforme a altura).
  static const int maxFeed = 4;

  final Map<int, Timer> _feedTimers = {};
  Timer? _bannerTimer;
  int _nextFeedId = 0;

  /// Payload `state` da mensagem `hudState`; retrato inválido é ignorado.
  void onHudState(Object? json) {
    final hud = HudState.fromWire(json);
    if (hud != null && hud != state.hud) emit(state.copyWith(hud: hud));
  }

  /// Payload `state` da mensagem `shopState`. `null` (sem fase de compra ou
  /// jogador morto) fecha a loja.
  void onShopState(Object? json) {
    final shop = ShopState.fromWire(json);
    if (shop == state.shop && (shop != null || !state.shopOpen)) return;
    emit(
      state.copyWith(
        shop: () => shop,
        shopOpen: shop != null && state.shopOpen,
      ),
    );
  }

  /// Payload `state` da mensagem `scoreState`.
  void onScoreState(Object? json) {
    final score = ScoreState.fromWire(json);
    if (score != state.score) emit(state.copyWith(score: () => score));
  }

  /// Botão da loja: abre/fecha. Abrir fecha o placar.
  void toggleShop() => _setShop(open: !state.shopOpen);

  /// Botão do placar (e Tab): abre/fecha. Abrir fecha a loja.
  void setScoreboard({required bool open}) {
    if (open == state.scoreOpen && (!open || !state.shopOpen)) return;
    emit(state.copyWith(scoreOpen: open, shopOpen: open ? false : null));
  }

  void _setShop({required bool open}) {
    if (open == state.shopOpen && (!open || !state.scoreOpen)) return;
    emit(state.copyWith(shopOpen: open, scoreOpen: open ? false : null));
  }

  /// Payload `event` da mensagem `hudEvent`; evento desconhecido é ignorado.
  void onHudEvent(Object? json) {
    switch (HudEvent.fromWire(json)) {
      case HudClear():
        // Só o feed e a faixa: a loja abre no mesmo começo de round.
        _clearTransient();
        emit(state.copyWith(feed: const [], banner: () => null));
      case HudShopToggle(:final open):
        _setShop(open: open ?? !state.shopOpen);
      case HudScoreboardToggle(:final open):
        setScoreboard(open: open);
      case final HudKill kill:
        _addKill(kill);
      case final HudBanner banner:
        _bannerTimer?.cancel();
        _bannerTimer = Timer(banner.duration, () {
          if (!isClosed) emit(state.copyWith(banner: () => null));
        });
        emit(state.copyWith(banner: () => banner));
      case null:
        break;
    }
  }

  /// Página nova (`ready`): ainda não há round.
  void clear() {
    _clearTransient();
    if (state != const HudViewState()) emit(const HudViewState());
  }

  void _addKill(HudKill kill) {
    final id = _nextFeedId++;
    final feed = [HudFeedEntry(id: id, kill: kill), ...state.feed];
    for (final old in feed.skip(maxFeed)) {
      _feedTimers.remove(old.id)?.cancel();
    }
    _feedTimers[id] = Timer(feedLifetime, () {
      _feedTimers.remove(id);
      if (isClosed) return;
      emit(
        state.copyWith(feed: [...state.feed.where((e) => e.id != id)]),
      );
    });
    emit(state.copyWith(feed: feed.take(maxFeed).toList()));
  }

  void _clearTransient() {
    for (final t in _feedTimers.values) {
      t.cancel();
    }
    _feedTimers.clear();
    _bannerTimer?.cancel();
    _bannerTimer = null;
  }

  @override
  Future<void> close() {
    _clearTransient();
    return super.close();
  }
}
