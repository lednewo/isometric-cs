import 'package:isometric_cs/common/styles/app_radius.dart';
import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:isometric_cs/common/widgets/buttons/app_button.dart';
import 'package:isometric_cs/common/widgets/inputs/app_text_field.dart';
import 'package:isometric_cs/common/widgets/layout/app_card.dart';
import 'package:isometric_cs/common/widgets/layout/app_sized_box.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/login/view_model/login_state.dart';
import 'package:material_ui/material_ui.dart';

class LoginForm extends StatefulWidget {
  const LoginForm({
    required this.demoEmail,
    required this.demoPassword,
    required this.onEmailLogin,
    required this.onForgotPassword,
    required this.onCreateAccount,
    required this.onSocialLogin,
    this.emailError,
    this.passwordError,
    this.loadingMethod,
    super.key,
  });

  final String demoEmail;
  final String demoPassword;
  final void Function(String email, String password) onEmailLogin;
  final VoidCallback onForgotPassword;
  final VoidCallback onCreateAccount;
  final ValueChanged<LoginMethod> onSocialLogin;
  final LoginEmailError? emailError;
  final LoginPasswordError? passwordError;
  final LoginMethod? loadingMethod;

  @override
  State<LoginForm> createState() => _LoginFormState();
}

class _LoginFormState extends State<LoginForm> {
  late final TextEditingController _emailController;
  late final TextEditingController _passwordController;

  bool get _isLoading => widget.loadingMethod != null;

  @override
  void initState() {
    super.initState();
    _emailController = TextEditingController();
    _passwordController = TextEditingController();
  }

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  void _submitEmail() {
    if (_isLoading) return;

    widget.onEmailLogin(
      _emailController.text,
      _passwordController.text,
    );
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final colorScheme = Theme.of(context).colorScheme;
    final textTheme = Theme.of(context).textTheme;
    final emailErrorText = switch (widget.emailError) {
      LoginEmailError.empty => l10n.loginEmailRequiredError,
      LoginEmailError.invalid => l10n.loginEmailInvalidError,
      null => null,
    };
    final passwordErrorText = switch (widget.passwordError) {
      LoginPasswordError.empty => l10n.loginPasswordRequiredError,
      LoginPasswordError.tooShort => l10n.loginPasswordShortError,
      null => null,
    };

    return AppCard(
      padding: const EdgeInsets.all(AppSpacing.xl),
      child: AutofillGroup(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                DecoratedBox(
                  decoration: ShapeDecoration(
                    color: colorScheme.primaryContainer,
                    shape: AppRadius.shapeLg,
                  ),
                  child: Padding(
                    padding: const EdgeInsets.all(AppSpacing.md),
                    child: Icon(
                      Icons.layers_rounded,
                      size: AppSpacing.xxl,
                      color: colorScheme.onPrimaryContainer,
                    ),
                  ),
                ),
                const AppSizedBox.lg(),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        l10n.loginTitle,
                        style: textTheme.headlineMedium,
                      ),
                      const AppSizedBox.xs(),
                      Text(
                        l10n.loginSubtitle,
                        style: textTheme.bodyMedium?.copyWith(
                          color: colorScheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const AppSizedBox.xl(),
            DecoratedBox(
              decoration: ShapeDecoration(
                color: colorScheme.primaryContainer.withValues(alpha: 0.45),
                shape: AppRadius.shapeMd,
              ),
              child: Padding(
                padding: const EdgeInsets.all(AppSpacing.lg),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Icon(
                      Icons.key_rounded,
                      color: colorScheme.onPrimaryContainer,
                    ),
                    const AppSizedBox.md(),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            l10n.loginDemoAccessLabel,
                            style: textTheme.titleMedium?.copyWith(
                              color: colorScheme.onPrimaryContainer,
                            ),
                          ),
                          const AppSizedBox.xs(),
                          Text(
                            l10n.loginDemoCredentials(
                              widget.demoEmail,
                              widget.demoPassword,
                            ),
                            style: textTheme.bodySmall?.copyWith(
                              color: colorScheme.onPrimaryContainer,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const AppSizedBox.xl(),
            AppTextField(
              controller: _emailController,
              enabled: !_isLoading,
              label: l10n.loginEmailLabel,
              hint: l10n.loginEmailHint,
              errorText: emailErrorText,
              keyboardType: TextInputType.emailAddress,
              textInputAction: TextInputAction.next,
              autofillHints: const [AutofillHints.username],
              prefixIcon: Icons.alternate_email_rounded,
            ),
            const AppSizedBox.lg(),
            AppTextField(
              controller: _passwordController,
              enabled: !_isLoading,
              label: l10n.loginPasswordLabel,
              hint: l10n.loginPasswordHint,
              errorText: passwordErrorText,
              obscureText: true,
              textInputAction: TextInputAction.done,
              autofillHints: const [AutofillHints.password],
              showPasswordTooltip: l10n.loginShowPasswordTooltip,
              hidePasswordTooltip: l10n.loginHidePasswordTooltip,
              onSubmitted: (_) => _submitEmail(),
            ),
            Align(
              alignment: Alignment.centerRight,
              child: AppButton.ghost(
                label: l10n.loginForgotPasswordButton,
                onPressed: _isLoading ? null : widget.onForgotPassword,
              ),
            ),
            const AppSizedBox.sm(),
            AppButton(
              label: l10n.loginButton,
              onPressed: _isLoading ? null : _submitEmail,
              isLoading: widget.loadingMethod == LoginMethod.email,
            ),
            const AppSizedBox.xl(),
            Row(
              children: [
                const Expanded(child: Divider()),
                Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: AppSpacing.md,
                  ),
                  child: Text(
                    l10n.loginOrContinueWith,
                    style: textTheme.labelSmall,
                  ),
                ),
                const Expanded(child: Divider()),
              ],
            ),
            const AppSizedBox.xl(),
            AppButton.outline(
              label: l10n.loginWithAppleButton,
              icon: Icons.apple,
              onPressed: _isLoading
                  ? null
                  : () => widget.onSocialLogin(LoginMethod.apple),
              isLoading: widget.loadingMethod == LoginMethod.apple,
            ),
            const AppSizedBox.md(),
            AppButton.outline(
              label: l10n.loginWithGoogleButton,
              icon: Icons.g_mobiledata_rounded,
              onPressed: _isLoading
                  ? null
                  : () => widget.onSocialLogin(LoginMethod.google),
              isLoading: widget.loadingMethod == LoginMethod.google,
            ),
            const AppSizedBox.md(),
            Text(
              l10n.loginSocialMockNotice,
              style: textTheme.bodySmall,
              textAlign: TextAlign.center,
            ),
            const AppSizedBox.lg(),
            Wrap(
              alignment: WrapAlignment.center,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Text(
                  l10n.loginCreateAccountPrompt,
                  style: textTheme.bodyMedium,
                ),
                AppButton.ghost(
                  label: l10n.loginCreateAccountButton,
                  onPressed: _isLoading ? null : widget.onCreateAccount,
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
