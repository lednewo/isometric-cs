import 'package:flutter/foundation.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:isometric_cs/domain/entities/minimap_state.dart';

/// O que o minimapa mostra: o mapa da partida e o último quadro.
@immutable
class MinimapView {
  const MinimapView({this.map, this.state});

  final MinimapMap? map;
  final MinimapState? state;
}

/// Minimapa do round. Separado do `HudCubit` porque o quadro chega ~30 vezes
/// por segundo e só o minimapa deve redesenhar.
class MinimapCubit extends Cubit<MinimapView> {
  MinimapCubit() : super(const MinimapView());

  /// Payload `map` da mensagem `mapInfo`; mapa inválido é ignorado.
  void onMapInfo(Object? json) {
    final map = MinimapMap.fromWire(json);
    if (map != null) emit(MinimapView(map: map, state: state.state));
  }

  /// Payload `state` da mensagem `minimap`; retrato inválido é ignorado.
  void onMinimap(Object? json) {
    final next = MinimapState.fromWire(json);
    if (next != null) emit(MinimapView(map: state.map, state: next));
  }

  /// Página nova (`ready`): ainda não há mapa nem round.
  void clear() {
    if (state.map != null || state.state != null) emit(const MinimapView());
  }
}
