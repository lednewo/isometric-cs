import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:isometric_cs/domain/entities/world_label.dart';

/// Textos presos ao mundo (danos e contagem do Pacificador). Separado do
/// `HudCubit` porque chegam ~30 vezes por segundo.
class WorldLabelsCubit extends Cubit<List<WorldLabel>> {
  WorldLabelsCubit() : super(const []);

  /// Payload `labels` da mensagem `worldLabels`; cada mensagem é a lista
  /// inteira do momento (vazia = nenhum texto).
  void onWorldLabels(Object? json) {
    if (json is! List<Object?>) return;
    emit(WorldLabel.listFromWire(json));
  }

  /// Página nova (`ready`): nenhum texto.
  void clear() {
    if (state.isNotEmpty) emit(const []);
  }
}
