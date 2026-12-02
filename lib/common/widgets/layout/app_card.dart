import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:isometric_cs/common/widgets/feedback/app_pressable.dart';
import 'package:material_ui/material_ui.dart';

/// Card padrão do app: padding interno pelos tokens e toque opcional com
/// press scale (sem ripple Material). Cor, raio e borda vêm do
/// `CardThemeData` do `AppTheme`.
///
/// ```dart
/// AppCard(child: Text('conteúdo'))
/// AppCard(onTap: _openDetails, child: ProductSummary(product: product))
/// ```
class AppCard extends StatelessWidget {
  const AppCard({
    required this.child,
    this.onTap,
    this.padding = const EdgeInsets.all(AppSpacing.lg),
    super.key,
  });

  final Widget child;

  /// Quando informado, o card inteiro vira área de toque com press scale.
  final VoidCallback? onTap;

  final EdgeInsetsGeometry padding;

  @override
  Widget build(BuildContext context) {
    final content = Padding(padding: padding, child: child);
    final tappable = onTap == null
        ? content
        : AppPressable(onTap: onTap, child: content);

    return Card(clipBehavior: Clip.antiAlias, child: tappable);
  }
}
