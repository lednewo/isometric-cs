import 'dart:async';

import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:isometric_cs/common/widgets/feedback/app_snackbar.dart';
import 'package:isometric_cs/config/inject/app_injector.dart';
import 'package:isometric_cs/config/routes/app_routes.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/login/view_model/login_cubit.dart';
import 'package:isometric_cs/presentation/login/view_model/login_state.dart';
import 'package:isometric_cs/presentation/login/widgets/login_form.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

class LoginView extends StatefulWidget {
  const LoginView({super.key});

  @override
  State<LoginView> createState() => _LoginViewState();
}

class _LoginViewState extends State<LoginView> {
  final LoginCubit _cubit = AppInjector.inject.get<LoginCubit>();

  void _showUnavailableAction() {
    AppSnackbar.showInfo(
      context,
      message: context.l10n.loginUnavailableActionMessage,
    );
  }

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;

    return BlocProvider.value(
      value: _cubit,
      child: Scaffold(
        body: DecoratedBox(
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              colors: [
                colorScheme.primaryContainer.withValues(alpha: 0.35),
                colorScheme.surface,
              ],
            ),
          ),
          child: SafeArea(
            child: BlocConsumer<LoginCubit, LoginState>(
              listener: (context, state) {
                if (state is LoginSuccess) {
                  context.go(AppRoutes.home);
                }
                if (state is LoginError) {
                  final message = switch (state.reason) {
                    LoginErrorReason.invalidCredentials =>
                      context.l10n.loginInvalidCredentialsError,
                  };
                  AppSnackbar.showError(
                    context,
                    message: message,
                  );
                }
              },
              builder: (context, state) {
                final validationError = state is LoginValidationError
                    ? state
                    : null;
                final loadingMethod = state is LoginLoading
                    ? state.method
                    : null;

                return SingleChildScrollView(
                  padding: const EdgeInsets.symmetric(
                    horizontal: AppSpacing.xl,
                    vertical: AppSpacing.xxl,
                  ),
                  child: Center(
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 520),
                      child: LoginForm(
                        demoEmail: LoginCubit.demoEmail,
                        demoPassword: LoginCubit.demoPassword,
                        emailError: validationError?.emailError,
                        passwordError: validationError?.passwordError,
                        loadingMethod: loadingMethod,
                        onEmailLogin: (email, password) =>
                            context.read<LoginCubit>().loginWithEmail(
                              email: email,
                              password: password,
                            ),
                        onSocialLogin: (method) =>
                            context.read<LoginCubit>().loginWithSocial(method),
                        onForgotPassword: _showUnavailableAction,
                        onCreateAccount: _showUnavailableAction,
                      ),
                    ),
                  ),
                );
              },
            ),
          ),
        ),
      ),
    );
  }

  @override
  void dispose() {
    unawaited(_cubit.close());
    super.dispose();
  }
}
