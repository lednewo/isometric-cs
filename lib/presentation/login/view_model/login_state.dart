import 'package:flutter/foundation.dart';

enum LoginEmailError { empty, invalid }

enum LoginPasswordError { empty, tooShort }

enum LoginMethod { email, apple, google }

enum LoginErrorReason { invalidCredentials }

@immutable
sealed class LoginState {
  const LoginState();

  @override
  String toString();
}

class LoginInitial extends LoginState {
  const LoginInitial();

  @override
  String toString() => 'LoginInitial';
}

class LoginValidationError extends LoginState {
  const LoginValidationError({
    this.emailError,
    this.passwordError,
  });

  final LoginEmailError? emailError;
  final LoginPasswordError? passwordError;

  @override
  String toString() =>
      'LoginValidationError('
      'emailError: $emailError, passwordError: $passwordError)';
}

class LoginLoading extends LoginState {
  const LoginLoading({required this.method});

  final LoginMethod method;

  @override
  String toString() => 'LoginLoading(method: $method)';
}

class LoginSuccess extends LoginState {
  const LoginSuccess({required this.method});

  final LoginMethod method;

  @override
  String toString() => 'LoginSuccess(method: $method)';
}

class LoginError extends LoginState {
  const LoginError({required this.reason});

  final LoginErrorReason reason;

  @override
  String toString() => 'LoginError(reason: $reason)';
}
