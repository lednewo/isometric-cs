# Exemplo: Formulário com Validação e Submit

Cenário: tela de login com email/senha, validação de campos e envio para API.

**Referências**: `view.md`, `view-model.md`, `widget.md`

> Este exemplo mostra o padrão de **formulário**. Para o fluxo completo de autenticação — guardar token,
> interceptor, refresh, redirect em 401 — use a skill `implement-auth-token-flow`.

---

## Estrutura

```
lib/presentation/login/
├── view/login_view.dart
├── view_model/login_cubit.dart
├── view_model/login_state.dart
└── widgets/login_form.dart
```

---

## State

```dart
// lib/presentation/login/view_model/login_state.dart
import 'package:flutter/foundation.dart';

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

class LoginSubmitting extends LoginState {
  const LoginSubmitting();

  @override
  String toString() => 'LoginSubmitting';
}

class LoginSuccess extends LoginState {
  const LoginSuccess();

  @override
  String toString() => 'LoginSuccess';
}

class LoginError extends LoginState {
  const LoginError(this.kind, {this.error});

  final LoginErrorKind kind;
  final Object? error;

  @override
  String toString() => 'LoginError(kind: $kind, error: $error)';
}

class LoginFieldError extends LoginState {
  const LoginFieldError({this.emailError, this.passwordError});

  final FieldErrorKind? emailError;
  final FieldErrorKind? passwordError;

  @override
  String toString() =>
      'LoginFieldError(emailError: $emailError, '
      'passwordError: $passwordError)';
}

enum LoginErrorKind { invalidCredentials, offline, generic }

/// Erro de validação também é causa, não texto: o `errorText` do campo é
/// resolvido no widget com context.l10n.
enum FieldErrorKind { required, invalidEmail, tooShort }
```

---

## Cubit

```dart
// lib/presentation/login/view_model/login_cubit.dart
import 'package:isometric_cs/config/error/app_exception.dart';
import 'package:isometric_cs/domain/interfaces/auth_repository.dart';
import 'package:isometric_cs/presentation/login/view_model/login_state.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

class LoginCubit extends Cubit<LoginState> {
  LoginCubit(this._repository) : super(const LoginInitial());

  final AuthRepository _repository;

  Future<void> submit({
    required String email,
    required String password,
  }) async {
    if (state is LoginSubmitting) return; // ignora toque duplo

    // Validação local antes de chamar a API
    final emailError = _validateEmail(email);
    final passwordError = _validatePassword(password);

    if (emailError != null || passwordError != null) {
      emit(
        LoginFieldError(emailError: emailError, passwordError: passwordError),
      );
      return;
    }

    emit(const LoginSubmitting());

    final result = await _repository.login(email: email, password: password);
    if (isClosed) return;

    result.when(
      ok: (_) => emit(const LoginSuccess()),
      error: (e) => emit(
        LoginError(
          switch (e) {
            NetworkException() => LoginErrorKind.offline,
            UnauthorizedException() => LoginErrorKind.invalidCredentials,
            _ => LoginErrorKind.generic,
          },
          error: e,
        ),
      ),
    );
  }

  // Validadores devolvem a causa; o widget traduz.
  FieldErrorKind? _validateEmail(String email) {
    if (email.isEmpty) return FieldErrorKind.required;
    if (!email.contains('@')) return FieldErrorKind.invalidEmail;
    return null;
  }

  FieldErrorKind? _validatePassword(String password) {
    if (password.isEmpty) return FieldErrorKind.required;
    if (password.length < 6) return FieldErrorKind.tooShort;
    return null;
  }
}
```

---

## Widget de Formulário (StatefulWidget com controllers)

```dart
// lib/presentation/login/widgets/login_form.dart
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/login/view_model/login_state.dart';
import 'package:flutter/material.dart';

class LoginForm extends StatefulWidget {
  const LoginForm({
    required this.onSubmit,
    this.fieldError,
    this.isSubmitting = false,
    super.key,
  });

  final void Function(String email, String password) onSubmit;
  final LoginFieldError? fieldError;
  final bool isSubmitting;

  @override
  State<LoginForm> createState() => _LoginFormState();
}

class _LoginFormState extends State<LoginForm> {
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  void _handleSubmit() {
    widget.onSubmit(_emailController.text.trim(), _passwordController.text);
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;

    return Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          TextField(
            controller: _emailController,
            keyboardType: TextInputType.emailAddress,
            textInputAction: TextInputAction.next,
            autofillHints: const [AutofillHints.email],
            decoration: InputDecoration(
              labelText: l10n.emailLabel,
              // traduz a causa aqui, onde o l10n existe
              errorText: _fieldErrorText(l10n, widget.fieldError?.emailError),
            ),
          ),
          const SizedBox(height: 16),
          TextField(
            controller: _passwordController,
            obscureText: true,
            textInputAction: TextInputAction.done,
            autofillHints: const [AutofillHints.password],
            decoration: InputDecoration(
              labelText: l10n.passwordLabel,
              errorText: _fieldErrorText(
                l10n,
                widget.fieldError?.passwordError,
              ),
            ),
            onSubmitted: (_) => _handleSubmit(),
          ),
          const SizedBox(height: 24),
          FilledButton(
            onPressed: widget.isSubmitting ? null : _handleSubmit,
            child: widget.isSubmitting
                ? const SizedBox.square(
                    dimension: 20,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : Text(l10n.loginButton),
          ),
        ],
      ),
    );
  }

  /// Traduz a causa vinda do Cubit. Retorna String, não Widget —
  /// não é um `Widget _buildXxx()`, então é permitido no arquivo.
  String? _fieldErrorText(AppLocalizations l10n, FieldErrorKind? kind) =>
      switch (kind) {
        null => null,
        FieldErrorKind.required => l10n.fieldRequired,
        FieldErrorKind.invalidEmail => l10n.fieldInvalidEmail,
        FieldErrorKind.tooShort => l10n.fieldTooShort,
      };
}
```

---

## View

```dart
// lib/presentation/login/view/login_view.dart
import 'dart:async';

import 'package:isometric_cs/common/widgets/feedback/app_snackbar.dart';
import 'package:isometric_cs/config/inject/app_injector.dart';
import 'package:isometric_cs/config/routes/app_routes.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/login/view_model/login_cubit.dart';
import 'package:isometric_cs/presentation/login/view_model/login_state.dart';
import 'package:isometric_cs/presentation/login/widgets/login_form.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';

class LoginView extends StatefulWidget {
  const LoginView({super.key});

  @override
  State<LoginView> createState() => _LoginViewState();
}

class _LoginViewState extends State<LoginView> {
  final LoginCubit _cubit = AppInjector.inject.get<LoginCubit>();

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;

    return Scaffold(
      appBar: AppBar(title: Text(l10n.loginTitle)),
      body: SafeArea(
        top: false,
        // BlocConsumer: listener reage a estados + builder constrói a UI
        child: BlocConsumer<LoginCubit, LoginState>(
          bloc: _cubit,
          listener: (context, state) {
            if (state is LoginSuccess) {
              // `go`: a LoginView é descartada, ninguém volta para ela
              context.go(AppRoutes.home);
            }
            if (state is LoginError) {
              AppSnackbar.showError(
                context,
                message: switch (state.kind) {
                  LoginErrorKind.invalidCredentials =>
                    l10n.loginInvalidCredentials,
                  LoginErrorKind.offline => l10n.errorOffline,
                  LoginErrorKind.generic => l10n.errorGeneric,
                },
              );
            }
          },
          builder: (context, state) {
            // O formulário é o mesmo widget em todos os estados: os
            // controllers vivem nele, então o texto digitado não se perde
            // quando o State muda. Rola quando o teclado reduz a altura.
            return SingleChildScrollView(
              child: LoginForm(
                onSubmit: (email, password) => unawaited(
                  _cubit.submit(email: email, password: password),
                ),
                fieldError: state is LoginFieldError ? state : null,
                isSubmitting: state is LoginSubmitting,
              ),
            );
          },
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
```

---

## DI

```dart
// lib/config/inject/app_injector.dart
inject.registerFactory<LoginCubit>(() => LoginCubit(inject()));
```

---

## Pontos-chave deste padrão

| Aspecto | Decisão |
|---|---|
| Validação | No Cubit — emite `LoginFieldError` com a **causa** por campo (`FieldErrorKind`); o widget traduz |
| Controllers | No widget `LoginForm` (StatefulWidget) — não na View; o texto sobrevive às trocas de State |
| Submit loader | `isSubmitting: state is LoginSubmitting` passado como parâmetro; botão desabilitado enquanto envia |
| Toque duplo | O Cubit ignora `submit` enquanto está em `LoginSubmitting` |
| Navegação pós-login | `listener` do `BlocConsumer` reage ao `LoginSuccess` com `context.go` (a View é descartada) |
| Erro de API | `listener` traduz `LoginError.kind` via `context.l10n` e mostra em SnackBar; o formulário continua na tela |
| Teclado | `SingleChildScrollView` em volta do formulário evita overflow quando o teclado abre |
| Context no Cubit | Nunca — o Cubit emite estado, a View navega |
