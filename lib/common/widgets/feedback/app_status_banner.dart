import 'package:isometric_cs/common/styles/app_durations.dart';
import 'package:isometric_cs/common/styles/app_radius.dart';
import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:isometric_cs/common/styles/app_status_colors.dart';
import 'package:material_ui/material_ui.dart';

enum AppStatusBannerVariant {
  success,
  info,
  warning,
  error,
}

class AppStatusBanner extends StatefulWidget {
  const AppStatusBanner({
    required this.title,
    required this.message,
    this.variant = AppStatusBannerVariant.info,
    this.icon,
    super.key,
  });

  final String title;
  final String message;
  final AppStatusBannerVariant variant;
  final IconData? icon;

  @override
  State<AppStatusBanner> createState() => _AppStatusBannerState();
}

class _AppStatusBannerState extends State<AppStatusBanner> {
  var _visible = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) setState(() => _visible = true);
    });
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final status = AppStatusColors.of(context);
    final colors = switch (widget.variant) {
      AppStatusBannerVariant.success => (
        background: status.successContainer,
        foreground: status.onSuccessContainer,
        icon: Icons.check_circle_outline,
      ),
      AppStatusBannerVariant.info => (
        background: status.infoContainer,
        foreground: status.onInfoContainer,
        icon: Icons.info_outline,
      ),
      AppStatusBannerVariant.warning => (
        background: status.warningContainer,
        foreground: status.onWarningContainer,
        icon: Icons.warning_amber_outlined,
      ),
      AppStatusBannerVariant.error => (
        background: scheme.errorContainer,
        foreground: scheme.onErrorContainer,
        icon: Icons.error_outline,
      ),
    };

    return AnimatedOpacity(
      opacity: _visible ? 1 : 0,
      duration: AppDurations.morph,
      curve: AppDurations.curveEnter,
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.all(AppSpacing.lg),
        decoration: ShapeDecoration(
          color: colors.background,
          shape: AppRadius.shapeLg,
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(widget.icon ?? colors.icon, color: colors.foreground),
            const SizedBox(width: AppSpacing.md),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    widget.title,
                    style: Theme.of(context).textTheme.titleSmall?.copyWith(
                      color: colors.foreground,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  Text(
                    widget.message,
                    style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                      color: colors.foreground,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
