import 'package:isometric_cs/domain/entities/world_label.dart';
import 'package:isometric_cs/presentation/hud/content/hud_panels.dart';
import 'package:material_ui/material_ui.dart';

/// Um texto preso ao mundo: número de dano ou contagem do Pacificador.
class HudWorldLabel extends StatelessWidget {
  const HudWorldLabel({required this.label, super.key});

  final WorldLabel label;

  static const Color _ally = Color(0xFF3FD0C9);
  static const Color _enemy = Color(0xFFF26A21);

  @override
  Widget build(BuildContext context) {
    final child = switch (label.kind) {
      WorldLabelKind.damage => Text(
        label.text,
        style: hudTextStyle(label.big ? 24 : 18, weight: FontWeight.w800)
            .copyWith(
              color: label.big
                  ? const Color(0xFFFF6A3A)
                  : const Color(0xFFFFD24A),
              shadows: const [
                Shadow(offset: Offset(0, 2)),
                Shadow(blurRadius: 6),
              ],
            ),
      ),
      WorldLabelKind.peace => Container(
        constraints: const BoxConstraints(minWidth: 34),
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: label.enemy ? _enemy : _ally,
          borderRadius: BorderRadius.circular(6),
          boxShadow: [
            BoxShadow(
              color: (label.enemy ? _enemy : _ally).withValues(alpha: 0.67),
              blurRadius: 12,
            ),
          ],
        ),
        child: Text(
          label.text,
          style: hudTextStyle(20, weight: FontWeight.w800).copyWith(
            color: const Color(0xFF0B0D10),
            shadows: const [],
          ),
        ),
      ),
    };
    return Opacity(opacity: label.alpha, child: child);
  }
}
