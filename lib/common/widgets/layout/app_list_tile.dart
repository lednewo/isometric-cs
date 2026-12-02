import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:material_ui/material_ui.dart';

/// Linha padrão para listas: título, subtítulo opcional, conteúdo leading e
/// trailing e ação de toque. Pensada para compor o estilo de lista agrupada
/// do iOS dentro de `AppListSection` ou `AppCard`.
///
/// ```dart
/// AppListTile(
///   title: l10n.settingsTitle,
///   subtitle: l10n.settingsSubtitle,
///   leading: const Icon(Icons.settings_outlined),
///   onTap: _openSettings,
/// )
/// ```
class AppListTile extends StatelessWidget {
  const AppListTile({
    required this.title,
    this.subtitle,
    this.leading,
    this.trailing,
    this.onTap,
    this.enabled = true,
    super.key,
  });

  final String title;
  final String? subtitle;
  final Widget? leading;
  final Widget? trailing;

  /// Ação de toque da linha. `null` torna a linha não clicável.
  final VoidCallback? onTap;

  /// Quando `false`, desabilita o toque mantendo a aparência normal.
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final showChevron = onTap != null && trailing == null;

    return ListTile(
      title: Text(title),
      subtitle: subtitle == null ? null : Text(subtitle!),
      leading: leading,
      trailing:
          trailing ??
          (showChevron
              ? Icon(Icons.chevron_right, color: scheme.onSurfaceVariant)
              : null),
      onTap: enabled ? onTap : null,
      contentPadding: const EdgeInsets.symmetric(horizontal: AppSpacing.lg),
    );
  }
}
