import 'package:isometric_cs/common/styles/app_durations.dart';
import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:isometric_cs/common/widgets/buttons/app_button.dart';
import 'package:material_ui/material_ui.dart';

/// Estado vazio padrão: ícone, título, descrição e ação opcionais.
///
/// Use quando uma lista ou busca não retorna resultados:
///
/// ```dart
/// AppEmptyState(
///   icon: Icons.search_off,
///   title: l10n.noResultsTitle,
///   description: l10n.noResultsDescription,
///   actionLabel: l10n.clearFiltersButton,
///   onAction: _clearFilters,
/// )
/// ```
class AppEmptyState extends StatefulWidget {
  const AppEmptyState({
    required this.title,
    this.icon = Icons.inbox_outlined,
    this.description,
    this.actionLabel,
    this.onAction,
    super.key,
  }) : assert(
         (actionLabel == null) == (onAction == null),
         'actionLabel e onAction devem ser informados juntos',
       );

  final IconData icon;

  /// Título do estado vazio. Passe sempre uma string vinda do l10n.
  final String title;

  final String? description;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  State<AppEmptyState> createState() => _AppEmptyStateState();
}

class _AppEmptyStateState extends State<AppEmptyState> {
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
    final theme = Theme.of(context);

    return AnimatedOpacity(
      opacity: _visible ? 1 : 0,
      duration: AppDurations.morph,
      curve: AppDurations.curveEnter,
      child: Center(
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.xl),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(
                widget.icon,
                size: 64,
                color: theme.colorScheme.onSurface.withValues(alpha: 0.35),
              ),
              const SizedBox(height: AppSpacing.lg),
              Text(
                widget.title,
                style: theme.textTheme.titleMedium,
                textAlign: TextAlign.center,
              ),
              if (widget.description != null) ...[
                const SizedBox(height: AppSpacing.sm),
                Text(
                  widget.description!,
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                  textAlign: TextAlign.center,
                ),
              ],
              if (widget.actionLabel != null) ...[
                const SizedBox(height: AppSpacing.xl),
                AppButton.ghost(
                  label: widget.actionLabel!,
                  onPressed: widget.onAction,
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
