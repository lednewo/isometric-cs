import 'package:isometric_cs/presentation/splash/view_model/splash_state.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

class SplashCubit extends Cubit<SplashState> {
  SplashCubit() : super(const SplashInitial());

  Future<void> initialize() async {
    emit(const SplashLoading());
    await Future<void>.delayed(const Duration(milliseconds: 500));
    emit(const SplashLoaded());
  }
}
