import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:material_ui/material_ui.dart';

/// Indicador de carregamento centralizado, com mensagem opcional. Usa o
/// spinner nativo de cada plataforma (Cupertino no iOS, Material no Android).
///
/// Uso típico no `BlocBuilder` enquanto o estado é `Loading`:
///
/// ```dart
/// if (state is HomeLoading) {
///   return const AppLoadingIndicator();
/// }
/// ```
class AppLoadingIndicator extends StatelessWidget {
  const AppLoadingIndicator({this.message, super.key});

  /// Mensagem exibida abaixo do spinner. Passe uma string vinda do l10n.
  final String? message;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const CircularProgressIndicator.adaptive(),
          if (message != null) ...[
            const SizedBox(height: AppSpacing.lg),
            Text(
              message!,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
              textAlign: TextAlign.center,
            ),
          ],
        ],
      ),
    );
  }
}
