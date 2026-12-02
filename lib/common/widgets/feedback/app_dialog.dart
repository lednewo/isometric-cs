import 'dart:ui' show ImageFilter;

import 'package:isometric_cs/common/styles/app_durations.dart';
import 'package:cupertino_ui/cupertino_ui.dart';
import 'package:material_ui/material_ui.dart';

/// Diálogos padrão do app, adaptativos por plataforma: alerta nativo
/// Cupertino no iOS/macOS e `AlertDialog` Material nas demais.
///
/// A rota usa `showGeneralDialog` para aplicar blur de barreira e entrada
/// com spring (`AppDurations.morph` + `curveSpring`), mantendo o conteúdo
/// adaptativo. Os textos são obrigatórios por parâmetro para forçar o uso do
/// l10n no ponto de chamada — este widget não conhece traduções.
abstract final class AppDialog {
  AppDialog._();

  static bool _isCupertino(BuildContext context) {
    final platform = Theme.of(context).platform;
    return platform == TargetPlatform.iOS || platform == TargetPlatform.macOS;
  }

  static Future<T?> _show<T>({
    required BuildContext context,
    required WidgetBuilder builder,
  }) {
    return showGeneralDialog<T>(
      context: context,
      barrierDismissible: true,
      barrierLabel: MaterialLocalizations.of(context).modalBarrierDismissLabel,
      barrierColor: Colors.black.withValues(alpha: 0.18),
      transitionDuration: AppDurations.morph,
      transitionBuilder: (context, animation, secondaryAnimation, child) {
        final curved = CurvedAnimation(
          parent: animation,
          curve: AppDurations.curveSpring,
          reverseCurve: AppDurations.curvePress,
        );

        return BackdropFilter(
          filter: ImageFilter.blur(
            sigmaX: 12 * animation.value,
            sigmaY: 12 * animation.value,
          ),
          child: FadeTransition(
            opacity: animation,
            child: ScaleTransition(
              scale: Tween<double>(begin: 0.92, end: 1).animate(curved),
              child: child,
            ),
          ),
        );
      },
      pageBuilder: (context, animation, secondaryAnimation) => builder(context),
    );
  }

  /// Diálogo de confirmação com duas ações.
  ///
  /// Retorna `true` se o usuário confirmou, `false` se cancelou e `null` se
  /// fechou tocando fora. Use [isDestructive] para ações irreversíveis
  /// (excluir, sair) — a confirmação fica na cor destrutiva da plataforma.
  static Future<bool?> showConfirmation(
    BuildContext context, {
    required String title,
    required String confirmLabel,
    required String cancelLabel,
    String? message,
    bool isDestructive = false,
  }) {
    return _show<bool>(
      context: context,
      builder: (context) {
        final cupertino = _isCupertino(context);
        final scheme = Theme.of(context).colorScheme;

        return AlertDialog.adaptive(
          title: Text(title),
          content: message == null ? null : Text(message),
          actions: [
            if (cupertino)
              CupertinoDialogAction(
                onPressed: () => Navigator.of(context).pop(false),
                child: Text(cancelLabel),
              )
            else
              TextButton(
                onPressed: () => Navigator.of(context).pop(false),
                child: Text(cancelLabel),
              ),
            if (cupertino)
              CupertinoDialogAction(
                isDefaultAction: !isDestructive,
                isDestructiveAction: isDestructive,
                onPressed: () => Navigator.of(context).pop(true),
                child: Text(confirmLabel),
              )
            else
              TextButton(
                onPressed: () => Navigator.of(context).pop(true),
                style: isDestructive
                    ? TextButton.styleFrom(foregroundColor: scheme.error)
                    : null,
                child: Text(confirmLabel),
              ),
          ],
        );
      },
    );
  }

  /// Diálogo informativo com uma única ação de fechar.
  static Future<void> showInfo(
    BuildContext context, {
    required String title,
    required String buttonLabel,
    String? message,
  }) {
    return _show<void>(
      context: context,
      builder: (context) => AlertDialog.adaptive(
        title: Text(title),
        content: message == null ? null : Text(message),
        actions: [
          if (_isCupertino(context))
            CupertinoDialogAction(
              isDefaultAction: true,
              onPressed: () => Navigator.of(context).pop(),
              child: Text(buttonLabel),
            )
          else
            TextButton(
              onPressed: () => Navigator.of(context).pop(),
              child: Text(buttonLabel),
            ),
        ],
      ),
    );
  }
}
