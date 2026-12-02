import 'package:isometric_cs/presentation/login/view_model/login_state.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

class LoginCubit extends Cubit<LoginState> {
  LoginCubit({
    this._mockDelay = const Duration(milliseconds: 700),
  }) : super(const LoginInitial());

  static const String demoEmail = 'demo@baseapp.com';
  static const String demoPassword = '123456';

  final Duration _mockDelay;

  Future<void> loginWithEmail({
    required String email,
    required String password,
  }) async {
    final normalizedEmail = email.trim().toLowerCase();
    final emailError = _validateEmail(normalizedEmail);
    final passwordError = _validatePassword(password);

    if (emailError != null || passwordError != null) {
      emit(
        LoginValidationError(
          emailError: emailError,
          passwordError: passwordError,
        ),
      );
      return;
    }

    emit(const LoginLoading(method: LoginMethod.email));
    await Future<void>.delayed(_mockDelay);

    if (isClosed) return;

    if (normalizedEmail == demoEmail && password == demoPassword) {
      emit(const LoginSuccess(method: LoginMethod.email));
      return;
    }

    emit(
      const LoginError(reason: LoginErrorReason.invalidCredentials),
    );
  }

  Future<void> loginWithSocial(LoginMethod method) async {
    assert(
      method != LoginMethod.email,
      'Use loginWithEmail para autenticação por e-mail.',
    );

    emit(LoginLoading(method: method));
    await Future<void>.delayed(_mockDelay);

    if (isClosed) return;

    emit(LoginSuccess(method: method));
  }

  LoginEmailError? _validateEmail(String email) {
    if (email.isEmpty) return LoginEmailError.empty;

    final emailPattern = RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$');
    if (!emailPattern.hasMatch(email)) return LoginEmailError.invalid;

    return null;
  }

  LoginPasswordError? _validatePassword(String password) {
    if (password.isEmpty) return LoginPasswordError.empty;
    if (password.length < 6) return LoginPasswordError.tooShort;

    return null;
  }
}
