import 'package:isometric_cs/common/styles/app_durations.dart';
import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:isometric_cs/common/widgets/feedback/app_pressable.dart';
import 'package:material_ui/material_ui.dart';

/// Linha de seleção exclusiva, complementar ao `AppCheckboxTile` e ao
/// `AppSwitchTile`: checkmark iOS na ponta direita e toque na linha inteira.
///
/// Deve ser usado dentro de um `RadioGroup<T>` que gerencia o valor
/// selecionado e o callback de mudança:
///
/// ```dart
/// RadioGroup<String>(
///   groupValue: _selected,
///   onChanged: (value) => setState(() => _selected = value),
///   child: Column(
///     children: [
///       AppRadioTile(value: 'small', title: l10n.smallLabel),
///       AppRadioTile(value: 'large', title: l10n.largeLabel),
///     ],
///   ),
/// )
/// ```
class AppRadioTile<T> extends StatelessWidget {
  const AppRadioTile({
    required this.value,
    required this.title,
    this.subtitle,
    super.key,
  });

  /// Valor representado por esta linha dentro do grupo.
  final T value;

  final String title;
  final String? subtitle;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final registry = RadioGroup.maybeOf<T>(context);
    final selected = registry?.groupValue == value;

    return AppPressable(
      enabled: registry != null,
      onTap: registry == null ? null : () => registry.onChanged(value),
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
              child: selected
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
