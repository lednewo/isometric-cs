import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:isometric_cs/common/widgets/navigation/app_bottom_sheet.dart';
import 'package:material_ui/material_ui.dart';

/// Opção exibida pelo [AppSelectField].
class AppSelectOption<T> {
  const AppSelectOption({required this.value, required this.label});

  final T value;
  final String label;
}

/// Campo de seleção padrão do app: label acima do campo, hint para o estado
/// vazio, erro externo e estado desabilitado. O toque abre um sheet com as
/// opções (estilo iOS) e o campo exibe um chevron à direita.
///
/// O valor `null` é reservado ao estado vazio (sheet dispensado), então
/// opções com `value` nulo não são suportadas.
///
/// ```dart
/// AppSelectField<String>(
///   label: l10n.countryLabel,
///   hint: l10n.countryHint,
///   items: [AppSelectOption(value: 'br', label: l10n.brazilLabel)],
///   value: _country,
///   onChanged: (value) => _cubit.onCountryChanged(value),
/// )
/// ```
class AppSelectField<T> extends StatelessWidget {
  const AppSelectField({
    required this.items,
    this.value,
    this.onChanged,
    this.label,
    this.hint,
    this.errorText,
    this.enabled = true,
    super.key,
  });

  final List<AppSelectOption<T>> items;
  final T? value;
  final ValueChanged<T?>? onChanged;
  final String? label;
  final String? hint;

  /// Mensagem de erro externa (ex: vinda do estado do Cubit).
  final String? errorText;

  final bool enabled;

  String? _selectedLabel() {
    for (final option in items) {
      if (option.value == value) return option.label;
    }
    return null;
  }

  Future<void> _openSheet(BuildContext context) async {
    final selectedLabel = _selectedLabel();
    final selected = await AppBottomSheet.show<T>(
      context,
      title: label,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          for (final option in items)
            ListTile(
              contentPadding: EdgeInsets.zero,
              title: Text(option.label),
              trailing: option.label == selectedLabel
                  ? Icon(
                      Icons.check,
                      color: Theme.of(context).colorScheme.primary,
                    )
                  : null,
              onTap: () => Navigator.of(context).pop(option.value),
            ),
        ],
      ),
    );

    if (selected != null) onChanged?.call(selected);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final selected = _selectedLabel();

    final field = InputDecorator(
      isEmpty: selected == null,
      decoration: InputDecoration(
        hintText: hint,
        errorText: errorText,
        enabled: enabled,
        suffixIcon: Icon(
          Icons.keyboard_arrow_down,
          color: theme.colorScheme.onSurfaceVariant,
        ),
      ),
      child: Text(selected ?? ''),
    );

    final interactive = enabled
        ? GestureDetector(
            behavior: HitTestBehavior.opaque,
            onTap: () => _openSheet(context),
            child: field,
          )
        : field;

    if (label == null) return interactive;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label!, style: theme.textTheme.labelLarge),
        const SizedBox(height: AppSpacing.sm),
        interactive,
      ],
    );
  }
}
