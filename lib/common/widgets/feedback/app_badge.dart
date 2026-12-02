import 'package:isometric_cs/common/styles/app_radius.dart';
import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:isometric_cs/common/styles/app_status_colors.dart';
import 'package:material_ui/material_ui.dart';

enum AppBadgeVariant {
  primary,
  success,
  info,
  warning,
  error,
  neutral,
}

class AppBadge extends StatelessWidget {
  const AppBadge({
    required this.label,
    this.variant = AppBadgeVariant.primary,
    super.key,
  });

  final String label;
  final AppBadgeVariant variant;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final status = AppStatusColors.of(context);
    final colors = switch (variant) {
      AppBadgeVariant.primary => (
        background: scheme.primaryContainer,
        foreground: scheme.onPrimaryContainer,
      ),
      AppBadgeVariant.success => (
        background: status.successContainer,
        foreground: status.onSuccessContainer,
      ),
      AppBadgeVariant.info => (
        background: status.infoContainer,
        foreground: status.onInfoContainer,
      ),
      AppBadgeVariant.warning => (
        background: status.warningContainer,
        foreground: status.onWarningContainer,
      ),
      AppBadgeVariant.error => (
        background: scheme.errorContainer,
        foreground: scheme.onErrorContainer,
      ),
      AppBadgeVariant.neutral => (
        background: scheme.surfaceContainerHighest,
        foreground: scheme.onSurfaceVariant,
      ),
    };

    return DecoratedBox(
      decoration: ShapeDecoration(
        color: colors.background,
        shape: AppRadius.shapeXl,
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.md,
          vertical: AppSpacing.xs,
        ),
        child: Text(
          label,
          style: Theme.of(
            context,
          ).textTheme.labelMedium?.copyWith(color: colors.foreground),
        ),
      ),
    );
  }
}
