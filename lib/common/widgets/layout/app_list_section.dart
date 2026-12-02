import 'package:isometric_cs/common/styles/app_radius.dart';
import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:material_ui/material_ui.dart';

/// Agrupa linhas (tipicamente `AppListTile`) em uma superfície de lista
/// agrupada no estilo iOS: fundo em `colorScheme.surface`, cantos `AppRadius`
/// e divisores hairline entre as linhas. Complementa diretamente o `AppCard`.
///
/// ```dart
/// AppListSection(
///   children: [
///     AppListTile(title: l10n.profileLabel, leading: ...),
///     AppListTile(title: l10n.securityLabel, leading: ...),
///   ],
/// )
/// ```
class AppListSection extends StatelessWidget {
  const AppListSection({
    required this.children,
    this.showDividers = true,
    this.margin = const EdgeInsets.symmetric(horizontal: AppSpacing.lg),
    super.key,
  });

  final List<Widget> children;

  /// Quando `false`, remove os divisores entre as linhas.
  final bool showDividers;

  /// Margem externa da seção (o iOS inseta os grupos das bordas da tela).
  final EdgeInsetsGeometry margin;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: margin,
      child: Material(
        clipBehavior: Clip.antiAlias,
        color: Theme.of(context).colorScheme.surface,
        shape: AppRadius.shapeLg,
        child: Column(
          children: [
            for (var index = 0; index < children.length; index++) ...[
              if (index > 0 && showDividers)
                const Divider(height: 1, indent: AppSpacing.lg),
              children[index],
            ],
          ],
        ),
      ),
    );
  }
}
