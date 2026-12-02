import 'package:bloc_test/bloc_test.dart';
import 'package:isometric_cs/presentation/training/view_model/training_cubit.dart';
import 'package:isometric_cs/presentation/training/view_model/training_state.dart';

void main() {
  blocTest<TrainingCubit, TrainingWebStatus>(
    'ready, falha e nova tentativa',
    build: TrainingCubit.new,
    act: (cubit) => cubit
      ..setWebReady()
      ..reportWebFailure()
      ..retry(),
    expect: () => const [
      TrainingWebStatus.ready,
      TrainingWebStatus.failure,
      TrainingWebStatus.loading,
    ],
  );
}
