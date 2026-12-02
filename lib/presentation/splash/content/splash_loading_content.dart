import 'package:isometric_cs/common/styles/app_radius.dart';
import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:isometric_cs/common/widgets/layout/app_sized_box.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:material_ui/material_ui.dart';

class SplashLoadingContent extends StatelessWidget {
  const SplashLoadingContent({super.key});

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final textTheme = Theme.of(context).textTheme;

    return Center(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.xxl),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            DecoratedBox(
              decoration: ShapeDecoration(
                color: colorScheme.primaryContainer,
                shape: AppRadius.shapeXl,
              ),
              child: Padding(
                padding: const EdgeInsets.all(AppSpacing.xl),
                child: Icon(
                  Icons.layers_rounded,
                  size: AppSpacing.xxxxl,
                  color: colorScheme.onPrimaryContainer,
                ),
              ),
            ),
            const AppSizedBox.xl(),
            Text(
              context.l10n.appTitle,
              style: textTheme.headlineMedium,
              textAlign: TextAlign.center,
            ),
            const AppSizedBox.sm(),
            Text(
              context.l10n.loadingMessage,
              style: textTheme.bodyMedium?.copyWith(
                color: colorScheme.onSurfaceVariant,
              ),
            ),
            const AppSizedBox.xxl(),
            const CircularProgressIndicator.adaptive(),
          ],
        ),
      ),
    );
  }
}
