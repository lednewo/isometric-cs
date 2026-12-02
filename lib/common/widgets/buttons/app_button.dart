import 'package:isometric_cs/common/widgets/feedback/app_pressable.dart';
import 'package:material_ui/material_ui.dart';

/// Variantes visuais do [AppButton].
enum AppButtonVariant {
  /// Ação principal da tela — fundo sólido na cor primária.
  primary,

  /// Ação secundária — fundo no container da cor primária.
  secondary,

  /// Ação alternativa — apenas borda, sem preenchimento.
  outline,

  /// Ação discreta — apenas texto, sem borda nem fundo.
  ghost,

  /// Ação destrutiva — fundo sólido na cor de erro (excluir, sair).
  destructive,
}

/// Botão padrão do app com variantes, ícone opcional e estado de loading.
///
/// Herda tamanho, raio e tipografia dos temas de botão do `AppTheme`, então
/// qualquer ajuste global é feito lá — não aqui.
///
/// ```dart
/// AppButton(label: l10n.saveButton, onPressed: _save)
/// AppButton.outline(label: l10n.cancelButton, onPressed: _cancel)
/// AppButton.destructive(label: l10n.deleteButton, onPressed: _delete)
/// AppButton(label: l10n.loginButton, onPressed: _login, isLoading: true)
/// ```
class AppButton extends StatelessWidget {
  const AppButton({
    required this.label,
    required this.onPressed,
    this.icon,
    this.isLoading = false,
    this.variant = AppButtonVariant.primary,
    super.key,
  });

  const AppButton.secondary({
    required this.label,
    required this.onPressed,
    this.icon,
    this.isLoading = false,
    super.key,
  }) : variant = AppButtonVariant.secondary;

  const AppButton.outline({
    required this.label,
    required this.onPressed,
    this.icon,
    this.isLoading = false,
    super.key,
  }) : variant = AppButtonVariant.outline;

  const AppButton.ghost({
    required this.label,
    required this.onPressed,
    this.icon,
    this.isLoading = false,
    super.key,
  }) : variant = AppButtonVariant.ghost;

  const AppButton.destructive({
    required this.label,
    required this.onPressed,
    this.icon,
    this.isLoading = false,
    super.key,
  }) : variant = AppButtonVariant.destructive;

  /// Texto do botão. Passe sempre uma string vinda do l10n.
  final String label;

  /// Ação do botão. `null` desabilita o botão.
  final VoidCallback? onPressed;

  /// Ícone opcional exibido antes do texto.
  final IconData? icon;

  /// Quando `true`, troca o conteúdo por um spinner e desabilita o toque.
  final bool isLoading;

  final AppButtonVariant variant;

  @override
  Widget build(BuildContext context) {
    final effectiveOnPressed = isLoading ? null : onPressed;
    final child = _buildChild(context);

    final button = switch (variant) {
      AppButtonVariant.primary => ElevatedButton(
        onPressed: effectiveOnPressed,
        child: child,
      ),
      AppButtonVariant.secondary => FilledButton(
        onPressed: effectiveOnPressed,
        child: child,
      ),
      AppButtonVariant.outline => OutlinedButton(
        onPressed: effectiveOnPressed,
        child: child,
      ),
      AppButtonVariant.ghost => TextButton(
        onPressed: effectiveOnPressed,
        child: child,
      ),
      AppButtonVariant.destructive => _buildDestructive(
        context,
        effectiveOnPressed,
        child,
      ),
    };

    return AppPressable(
      enabled: effectiveOnPressed != null,
      child: button,
    );
  }

  Widget _buildDestructive(
    BuildContext context,
    VoidCallback? onPressed,
    Widget child,
  ) {
    final scheme = Theme.of(context).colorScheme;
    final themeStyle = Theme.of(context).elevatedButtonTheme.style;

    return ElevatedButton(
      onPressed: onPressed,
      style: themeStyle?.copyWith(
        backgroundColor: WidgetStateProperty.resolveWith(
          (states) => states.contains(WidgetState.disabled)
              ? scheme.error.withValues(alpha: 0.4)
              : scheme.error,
        ),
        foregroundColor: WidgetStatePropertyAll(scheme.onError),
      ),
      child: child,
    );
  }

  Widget _buildChild(BuildContext context) {
    if (isLoading) {
      final scheme = Theme.of(context).colorScheme;
      final spinnerColor = switch (variant) {
        AppButtonVariant.primary => scheme.onPrimary,
        AppButtonVariant.secondary ||
        AppButtonVariant.outline ||
        AppButtonVariant.ghost => scheme.primary,
        AppButtonVariant.destructive => scheme.onError,
      };
      return SizedBox(
        width: 20,
        height: 20,
        child: CircularProgressIndicator(strokeWidth: 2, color: spinnerColor),
      );
    }

    if (icon == null) return Text(label);

    return Row(
      mainAxisSize: MainAxisSize.min,
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        Icon(icon, size: 20),
        const SizedBox(width: 8),
        Flexible(child: Text(label)),
      ],
    );
  }
}
