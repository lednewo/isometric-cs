import 'dart:async';

import 'package:isometric_cs/domain/interfaces/home_repository.dart';
import 'package:isometric_cs/presentation/home/view_model/home_state.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

class HomeCubit extends Cubit<HomeState> {
  HomeCubit(this._homeRepository) : super(const HomeInitial());

  final HomeRepository _homeRepository;

  Future<void> loadHome() async {
    emit(const HomeLoading());

    final result = await _homeRepository.loadHomeData();

    result.when(
      ok: (homeData) => emit(
        HomeLoaded(
          message: homeData.message,
          items: homeData.items,
        ),
      ),
      error: (e) => emit(HomeError('Erro ao carregar home: $e')),
    );
  }

  Future<void> refresh() async {
    emit(const HomeLoading());

    final result = await _homeRepository.refreshHomeData();

    result.when(
      ok: (homeData) => emit(
        HomeLoaded(
          message: homeData.message,
          items: homeData.items,
        ),
      ),
      error: (e) => emit(HomeError('Erro ao atualizar home: $e')),
    );
  }
}
