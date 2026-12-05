import 'dart:math' as math;

import 'package:isometric_cs/common/styles/game_colors.dart';
import 'package:material_ui/material_ui.dart';

/// Fundo das telas fora da partida: a grade isométrica do mapa (losangos a
/// 30°), bem apagada, sumindo para o lado de [fadeTo]. Só decoração.
class IsoGridBackdrop extends StatelessWidget {
  const IsoGridBackdrop({
    this.cell = 46,
    this.opacity = 0.05,
    this.fadeTo = Alignment.centerLeft,
    super.key,
  });

  /// Largura de um losango, em px.
  final double cell;
  final double opacity;

  /// Lado onde a grade some (o texto fica por cima dele).
  final Alignment fadeTo;

  @override
  Widget build(BuildContext context) => IgnorePointer(
    child: ShaderMask(
      blendMode: BlendMode.dstIn,
      shaderCallback: (rect) => LinearGradient(
        begin: fadeTo,
        end: Alignment(-fadeTo.x, -fadeTo.y),
        colors: const [Color(0x00000000), Color(0xFF000000)],
      ).createShader(rect),
      child: CustomPaint(
        size: Size.infinite,
        painter: _IsoGridPainter(cell: cell, opacity: opacity),
      ),
    ),
  );
}

class _IsoGridPainter extends CustomPainter {
  const _IsoGridPainter({required this.cell, required this.opacity});

  final double cell;
  final double opacity;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = GameColors.text.withValues(alpha: opacity)
      ..strokeWidth = 1;
    // Retas a ±30°: y = ±x·tan(30°) + c, espaçadas meio losango.
    final slope = math.tan(math.pi / 6);
    final step = cell * slope;
    final reach = size.width * slope;
    for (var c = -reach; c < size.height + reach; c += step) {
      canvas
        ..drawLine(Offset(0, c), Offset(size.width, c + reach), paint)
        ..drawLine(Offset(0, c), Offset(size.width, c - reach), paint);
    }
  }

  @override
  bool shouldRepaint(_IsoGridPainter old) =>
      old.cell != cell || old.opacity != opacity;
}
