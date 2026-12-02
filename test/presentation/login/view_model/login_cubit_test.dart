import 'dart:async';

import 'package:isometric_cs/presentation/login/view_model/login_cubit.dart';
import 'package:isometric_cs/presentation/login/view_model/login_state.dart';
import 'package:bloc_test/bloc_test.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  late LoginCubit cubit;

  setUp(() {
    cubit = LoginCubit(mockDelay: Duration.zero);
  });

  tearDown(() {
    unawaited(cubit.close());
  });

  test('initialState_whenCubitIsCreated_isLoginInitial', () {
    expect(cubit.state, isA<LoginInitial>());
  });

  group('loginWithEmail validation', () {
    blocTest<LoginCubit, LoginState>(
      'loginWithEmail_whenEmailIsEmpty_emitsEmailRequiredError',
      build: () => cubit,
      act: (cubit) => cubit.loginWithEmail(
        email: '',
        password: LoginCubit.demoPassword,
      ),
      expect: () => [
        isA<LoginValidationError>()
            .having(
              (state) => state.emailError,
              'emailError',
              LoginEmailError.empty,
            )
            .having(
              (state) => state.passwordError,
              'passwordError',
              isNull,
            ),
      ],
    );

    blocTest<LoginCubit, LoginState>(
      'loginWithEmail_whenEmailIsInvalid_emitsInvalidEmailError',
      build: () => cubit,
      act: (cubit) => cubit.loginWithEmail(
        email: 'invalid-email',
        password: LoginCubit.demoPassword,
      ),
      expect: () => [
        isA<LoginValidationError>().having(
          (state) => state.emailError,
          'emailError',
          LoginEmailError.invalid,
        ),
      ],
    );

    blocTest<LoginCubit, LoginState>(
      'loginWithEmail_whenPasswordIsEmpty_emitsPasswordRequiredError',
      build: () => cubit,
      act: (cubit) => cubit.loginWithEmail(
        email: LoginCubit.demoEmail,
        password: '',
      ),
      expect: () => [
        isA<LoginValidationError>().having(
          (state) => state.passwordError,
          'passwordError',
          LoginPasswordError.empty,
        ),
      ],
    );

    blocTest<LoginCubit, LoginState>(
      'loginWithEmail_whenPasswordIsShort_emitsShortPasswordError',
      build: () => cubit,
      act: (cubit) => cubit.loginWithEmail(
        email: LoginCubit.demoEmail,
        password: '12345',
      ),
      expect: () => [
        isA<LoginValidationError>().having(
          (state) => state.passwordError,
          'passwordError',
          LoginPasswordError.tooShort,
        ),
      ],
    );
  });

  group('loginWithEmail authentication', () {
    blocTest<LoginCubit, LoginState>(
      'loginWithEmail_whenCredentialsMatch_emitsLoadingAndSuccess',
      build: () => cubit,
      act: (cubit) => cubit.loginWithEmail(
        email: LoginCubit.demoEmail,
        password: LoginCubit.demoPassword,
      ),
      expect: () => [
        isA<LoginLoading>(),
        isA<LoginSuccess>().having(
          (state) => state.method,
          'method',
          LoginMethod.email,
        ),
      ],
    );

    blocTest<LoginCubit, LoginState>(
      'loginWithEmail_whenCredentialsDiffer_emitsLoadingAndError',
      build: () => cubit,
      act: (cubit) => cubit.loginWithEmail(
        email: 'other@baseapp.com',
        password: '654321',
      ),
      expect: () => [
        isA<LoginLoading>(),
        isA<LoginError>().having(
          (state) => state.reason,
          'reason',
          LoginErrorReason.invalidCredentials,
        ),
      ],
    );

    blocTest<LoginCubit, LoginState>(
      'loginWithEmail_whenRetriedAfterValidationError_replacesErrorWithSuccess',
      build: () => cubit,
      act: (cubit) async {
        await cubit.loginWithEmail(
          email: 'invalid-email',
          password: LoginCubit.demoPassword,
        );
        await cubit.loginWithEmail(
          email: LoginCubit.demoEmail,
          password: LoginCubit.demoPassword,
        );
      },
      expect: () => [
        isA<LoginValidationError>(),
        isA<LoginLoading>(),
        isA<LoginSuccess>(),
      ],
    );
  });

  group('loginWithSocial', () {
    blocTest<LoginCubit, LoginState>(
      'loginWithSocial_whenProviderIsApple_emitsLoadingAndSuccess',
      build: () => cubit,
      act: (cubit) => cubit.loginWithSocial(LoginMethod.apple),
      expect: () => [
        isA<LoginLoading>(),
        isA<LoginSuccess>().having(
          (state) => state.method,
          'method',
          LoginMethod.apple,
        ),
      ],
    );

    blocTest<LoginCubit, LoginState>(
      'loginWithSocial_whenProviderIsGoogle_emitsLoadingAndSuccess',
      build: () => cubit,
      act: (cubit) => cubit.loginWithSocial(LoginMethod.google),
      expect: () => [
        isA<LoginLoading>(),
        isA<LoginSuccess>().having(
          (state) => state.method,
          'method',
          LoginMethod.google,
        ),
      ],
    );
  });
}
