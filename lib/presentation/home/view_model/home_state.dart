import 'package:flutter/foundation.dart';

@immutable
sealed class HomeState {
  const HomeState();
}

class HomeInitial extends HomeState {
  const HomeInitial();
}

class HomeLoading extends HomeState {
  const HomeLoading();
}

class HomeLoaded extends HomeState {
  const HomeLoaded({
    required this.message,
    required this.items,
  });

  final String message;
  final List<String> items;
}

class HomeError extends HomeState {
  const HomeError(this.message);

  final String message;
}
