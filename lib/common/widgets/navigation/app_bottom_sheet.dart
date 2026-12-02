import 'package:isometric_cs/common/styles/app_radius.dart';
import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:isometric_cs/common/widgets/buttons/app_button.dart';
import 'package:isometric_cs/common/widgets/layout/app_sized_box.dart';
import 'package:cupertino_ui/cupertino_ui.dart';
import 'package:material_ui/material_ui.dart';

/// Ação do [AppBottomSheet.showActionSheet].
class AppActionSheetAction<T> {
  const AppActionSheetAction({
    required this.label,
    required this.value,
    this.isDestructive = false,
    this.isDefault = false,
  });

  final String label;

  /// Valor retornado pelo sheet quando a ação é escolhida.
  final T value;

  /// Ações irreversíveis (excluir, sair) ficam na cor destrutiva da
  /// plataforma.
  final bool isDestructive;

  /// Ação destacada como padrão (negrito no iOS).
  final bool isDefault;
}

/// Folhas modais e action sheets padrão do app, adaptativos por plataforma:
/// Cupertino nativo no iOS/macOS e `showModalBottomSheet` Material nas
/// demais. No Material, as ações do action sheet usam as variantes do
/// [AppButton] (primary para ação padrão, destructive para destrutiva e
/// secondary para as demais). Os textos são obrigatórios por parâmetro para
/// forçar o l10n no ponto de chamada — este widget não conhece traduções.
abstract final class AppBottomSheet {
  AppBottomSheet._();

  static bool _isCupertino(BuildContext context) {
    final platform = Theme.of(context).platform;
    return platform == TargetPlatform.iOS || platform == TargetPlatform.macOS;
  }

  /// Folha modal padrão com título, conteúdo e ações opcionais.
  ///
  /// O conteúdo fica em um `SafeArea` com o padding e o raio dos tokens, e o
  /// sheet fecha ao arrastar para baixo ou tocar fora.
  static Future<T?> show<T>(
    BuildContext context, {
    required Widget child,
    String? title,
    List<Widget>? actions,
    bool isScrollControlled = false,
  }) {
    return showModalBottomSheet<T>(
      context: context,
      showDragHandle: true,
      isScrollControlled: isScrollControlled,
      shape: AppRadius.shapeLg,
      builder: (context) {
        final content = Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (title != null) ...[
              Text(title, style: Theme.of(context).textTheme.titleLarge),
              const SizedBox(height: AppSpacing.md),
            ],
            child,
            if (actions != null) ...[
              const SizedBox(height: AppSpacing.lg),
              Row(
                mainAxisAlignment: MainAxisAlignment.end,
                children: actions,
              ),
            ],
          ],
        );

        return SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.lg),
            child: content,
          ),
        );
      },
    );
  }

  /// Action sheet com lista de ações e cancelamento opcional.
  ///
  /// Retorna o valor da ação escolhida, ou `null` ao cancelar ou tocar fora.
  static Future<T?> showActionSheet<T>(
    BuildContext context, {
    required List<AppActionSheetAction<T>> actions,
    String? title,
    String? message,
    String? cancelLabel,
  }) {
    if (_isCupertino(context)) {
      return showCupertinoModalPopup<T>(
        context: context,
        builder: (context) => CupertinoActionSheet(
          title: title == null ? null : Text(title),
          message: message == null ? null : Text(message),
          actions: [
            for (final action in actions)
              CupertinoActionSheetAction(
                isDefaultAction: action.isDefault,
                isDestructiveAction: action.isDestructive,
                onPressed: () => Navigator.of(context).pop(action.value),
                child: Text(action.label),
              ),
          ],
          cancelButton: cancelLabel == null
              ? null
              : CupertinoActionSheetAction(
                  isDefaultAction: true,
                  onPressed: () => Navigator.of(context).pop(),
                  child: Text(cancelLabel),
                ),
        ),
      );
    }

    return showModalBottomSheet<T>(
      context: context,
      showDragHandle: true,
      shape: AppRadius.shapeLg,
      builder: (context) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (title != null)
              Padding(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.lg,
                  AppSpacing.sm,
                  AppSpacing.lg,
                  AppSpacing.xs,
                ),
                child: Text(
                  title,
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.titleMedium,
                ),
              ),
            if (message != null)
              Padding(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.lg,
                  AppSpacing.xs,
                  AppSpacing.lg,
                  AppSpacing.md,
                ),
                child: Text(
                  message,
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.bodySmall,
                ),
              ),
            for (final action in actions) ...[
              Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: AppSpacing.lg,
                ),
                child: AppButton(
                  variant: _materialVariant(action),
                  label: action.label,
                  onPressed: () => Navigator.of(context).pop(action.value),
                ),
              ),
              const AppSizedBox.sm(),
            ],
            if (cancelLabel != null)
              Padding(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.lg,
                  0,
                  AppSpacing.lg,
                  AppSpacing.lg,
                ),
                child: AppButton.ghost(
                  label: cancelLabel,
                  onPressed: () => Navigator.of(context).pop(),
                ),
              ),
          ],
        ),
      ),
    );
  }

  static AppButtonVariant _materialVariant<T>(AppActionSheetAction<T> action) {
    if (action.isDestructive) return AppButtonVariant.destructive;
    if (action.isDefault) return AppButtonVariant.primary;
    return AppButtonVariant.secondary;
  }
}
