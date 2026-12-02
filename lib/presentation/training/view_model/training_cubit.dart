import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:isometric_cs/presentation/training/view_model/training_state.dart';

/// Estande de Treino: não tem rounds nem placar; só acompanha a WebView.
/// A View manda `startTraining` quando a cena fica pronta.
class TrainingCubit extends Cubit<TrainingWebStatus> {
  TrainingCubit() : super(TrainingWebStatus.loading);

  void setWebReady() => emit(TrainingWebStatus.ready);

  void reportWebFailure() => emit(TrainingWebStatus.failure);

  /// Volta para `loading`; a View chama `reload()` na WebView.
  void retry() => emit(TrainingWebStatus.loading);
}
