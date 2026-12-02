import 'package:isometric_cs/common/styles/app_radius.dart';
import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:isometric_cs/common/styles/app_status_colors.dart';
import 'package:material_ui/material_ui.dart';

/// Snackbars padronizadas por status, exibidas como toast flutuante sólido
/// (`inverseSurface`), no estilo iOS, com ícone de status e texto.
abstract final class AppSnackbar {
  AppSnackbar._();

  static void showSuccess(BuildContext context, {required String message}) {
    final colors = AppStatusColors.of(context);
    _show(
      context,
      message: message,
      icon: Icons.check_circle_outline,
      accent: colors.success,
    );
  }

  static void showError(BuildContext context, {required String message}) {
    final scheme = Theme.of(context).colorScheme;
    _show(
      context,
      message: message,
      icon: Icons.error_outline,
      accent: scheme.error,
    );
  }

  static void showWarning(BuildContext context, {required String message}) {
    final colors = AppStatusColors.of(context);
    _show(
      context,
      message: message,
      icon: Icons.warning_amber_outlined,
      accent: colors.warning,
    );
  }

  static void showInfo(BuildContext context, {required String message}) {
    final colors = AppStatusColors.of(context);
    _show(
      context,
      message: message,
      icon: Icons.info_outline,
      accent: colors.info,
    );
  }

  static void _show(
    BuildContext context, {
    required String message,
    required IconData icon,
    required Color accent,
  }) {
    final scheme = Theme.of(context).colorScheme;

    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          content: Row(
            children: [
              Icon(icon, color: accent, size: 20),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Text(
                  message,
                  style: TextStyle(color: scheme.onInverseSurface),
                ),
              ),
            ],
          ),
          backgroundColor: scheme.inverseSurface,
          elevation: 0,
          behavior: SnackBarBehavior.floating,
          margin: const EdgeInsets.all(AppSpacing.lg),
          padding: const EdgeInsets.symmetric(
            horizontal: AppSpacing.lg,
            vertical: AppSpacing.md,
          ),
          shape: AppRadius.shapeXl,
        ),
      );
  }
}
