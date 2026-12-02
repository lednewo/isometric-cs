import 'package:isometric_cs/common/styles/app_durations.dart';
import 'package:isometric_cs/common/styles/app_radius.dart';
import 'package:isometric_cs/common/styles/app_shadows.dart';
import 'package:material_ui/material_ui.dart';

/// Controle segmentado no estilo iOS: fundo `surfaceContainerHighest` em
/// pill e thumb que desliza com `AnimatedAlign` até o segmento selecionado.
///
/// O controle ocupa toda a largura disponível, então precisa de constraints
/// limitadas (ex.: dentro de uma `Column`/`ListView`); em largura infinita
/// (ex.: `Row` sem `Expanded`) use um `SizedBox`/`Expanded` externo.
///
/// Mantém a API original (`segments`/`selectedIndex`/`onChanged`) usada nos
/// consumidores.
class AppSegmentedControl extends StatelessWidget {
  const AppSegmentedControl({
    required this.segments,
    required this.selectedIndex,
    required this.onChanged,
    super.key,
  });

  final List<String> segments;
  final int selectedIndex;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) {
    assert(segments.length >= 2, 'Informe pelo menos dois segmentos');
    assert(
      selectedIndex >= 0 && selectedIndex < segments.length,
      'selectedIndex deve apontar para um segmento existente',
    );

    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final count = segments.length;

    return LayoutBuilder(
      builder: (context, constraints) {
        final thumbWidth = constraints.maxWidth / count;
        final alignment = count == 1
            ? 0.0
            : -1 + 2 * selectedIndex / (count - 1);

        return Container(
          height: 36,
          decoration: ShapeDecoration(
            color: scheme.surfaceContainerHighest,
            shape: const StadiumBorder(),
          ),
          child: Stack(
            children: [
              AnimatedAlign(
                alignment: Alignment(alignment, 0),
                duration: AppDurations.morph,
                curve: AppDurations.curveSpring,
                child: Container(
                  width: thumbWidth,
                  margin: const EdgeInsets.all(2),
                  decoration: BoxDecoration(
                    color: scheme.surface,
                    borderRadius: BorderRadius.circular(AppRadius.pill),
                    boxShadow: AppShadows.sm,
                  ),
                ),
              ),
              Row(
                children: [
                  for (var index = 0; index < count; index++)
                    Expanded(
                      child: GestureDetector(
                        behavior: HitTestBehavior.opaque,
                        onTap: () => onChanged(index),
                        child: Center(
                          child: AnimatedDefaultTextStyle(
                            duration: AppDurations.press,
                            style:
                                (theme.textTheme.labelLarge ??
                                        const TextStyle())
                                    .copyWith(
                                      color: index == selectedIndex
                                          ? scheme.onSurface
                                          : scheme.onSurfaceVariant,
                                      fontWeight: index == selectedIndex
                                          ? FontWeight.w600
                                          : FontWeight.w400,
                                    ),
                            child: Text(segments[index]),
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ],
          ),
        );
      },
    );
  }
}
