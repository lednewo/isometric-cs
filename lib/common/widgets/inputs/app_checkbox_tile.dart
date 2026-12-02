import 'package:isometric_cs/common/styles/app_durations.dart';
import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:isometric_cs/common/widgets/feedback/app_pressable.dart';
import 'package:material_ui/material_ui.dart';

/// Linha de seleção booleana com checkmark iOS na ponta direita: sem caixa
/// Material chapada, a linha inteira é tocável.
class AppCheckboxTile extends StatelessWidget {
  const AppCheckboxTile({
    required this.title,
    required this.value,
    required this.onChanged,
    this.subtitle,
    super.key,
  });

  final String title;
  final String? subtitle;
  final bool value;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return AppPressable(
      onTap: () => onChanged(!value),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: AppSpacing.sm),
        child: Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: theme.textTheme.bodyLarge),
                  if (subtitle != null) ...[
                    const SizedBox(height: AppSpacing.xxs),
                    Text(
                      subtitle!,
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(width: AppSpacing.md),
            AnimatedSwitcher(
              duration: AppDurations.press,
              child: value
                  ? Icon(
                      Icons.check,
                      key: const ValueKey(true),
                      size: 22,
                      color: theme.colorScheme.primary,
                    )
                  : const SizedBox(
                      key: ValueKey(false),
                      width: 22,
                      height: 22,
                    ),
            ),
          ],
        ),
      ),
    );
  }
}
