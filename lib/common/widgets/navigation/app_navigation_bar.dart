import 'package:isometric_cs/common/styles/app_radius.dart';
import 'package:isometric_cs/common/styles/app_shadows.dart';
import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:isometric_cs/common/widgets/feedback/app_pressable.dart';
import 'package:material_ui/material_ui.dart';

/// Destino exibido pelo [AppNavigationBar].
class AppNavigationDestination {
  const AppNavigationDestination({
    required this.icon,
    required this.label,
    this.activeIcon,
  });

  final IconData icon;
  final String label;

  /// Ícone exibido quando o destino está selecionado. Quando ausente, usa
  /// [icon].
  final IconData? activeIcon;
}

/// Navegação principal do app: tab bar flutuante sólida com squircle.
///
/// ```dart
/// AppNavigationBar(
///   currentIndex: _index,
///   onDestinationSelected: (index) => setState(() => _index = index),
///   destinations: [
///     AppNavigationDestination(
///       icon: Icons.home_outlined,
///       label: l10n.homeLabel,
///     ),
///     AppNavigationDestination(
///       icon: Icons.person_outline,
///       label: l10n.profileLabel,
///     ),
///   ],
/// )
/// ```
class AppNavigationBar extends StatelessWidget {
  const AppNavigationBar({
    required this.currentIndex,
    required this.onDestinationSelected,
    required this.destinations,
    super.key,
  });

  final int currentIndex;
  final ValueChanged<int> onDestinationSelected;
  final List<AppNavigationDestination> destinations;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;

    return SafeArea(
      top: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.lg,
          0,
          AppSpacing.lg,
          AppSpacing.md,
        ),
        child: ClipRSuperellipse(
          borderRadius: AppRadius.allXl,
          child: DecoratedBox(
            decoration: ShapeDecoration(
              color: scheme.surface,
              shadows: AppShadows.md,
              shape: RoundedSuperellipseBorder(
                borderRadius: AppRadius.allXl,
                side: BorderSide(color: scheme.outlineVariant),
              ),
            ),
            child: SizedBox(
              height: 64,
              child: Row(
                children: [
                  for (var index = 0; index < destinations.length; index++)
                    Expanded(
                      child: _AppNavigationDestinationButton(
                        destination: destinations[index],
                        selected: index == currentIndex,
                        onTap: () => onDestinationSelected(index),
                      ),
                    ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _AppNavigationDestinationButton extends StatelessWidget {
  const _AppNavigationDestinationButton({
    required this.destination,
    required this.selected,
    required this.onTap,
  });

  final AppNavigationDestination destination;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final color = selected ? scheme.primary : scheme.onSurfaceVariant;
    final icon = selected
        ? (destination.activeIcon ?? destination.icon)
        : destination.icon;

    return Semantics(
      selected: selected,
      child: AppPressable(
        onTap: onTap,
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(icon, color: color, size: 24),
            const SizedBox(height: AppSpacing.xxs),
            Text(
              destination.label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: theme.textTheme.labelSmall?.copyWith(color: color),
            ),
          ],
        ),
      ),
    );
  }
}
