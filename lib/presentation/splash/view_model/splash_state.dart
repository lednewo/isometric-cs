import 'package:flutter/foundation.dart';

@immutable
sealed class SplashState {
  const SplashState();
}

class SplashInitial extends SplashState {
  const SplashInitial();
}

class SplashLoading extends SplashState {
  const SplashLoading();
}

class SplashLoaded extends SplashState {
  const SplashLoaded();
}

class SplashError extends SplashState {
  const SplashError(this.message);

  final String message;
}
