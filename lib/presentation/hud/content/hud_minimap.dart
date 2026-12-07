import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:isometric_cs/domain/entities/minimap_state.dart';
import 'package:material_ui/material_ui.dart';

/// Minimapa redondo: o mapa visto de cima com você no centro, girado como a
/// câmera (45°), então "para cima" no minimapa é "para cima" na tela.
/// Seta verde com cone = você; setas azuis = aliados vivos; quadrado = bomba;
/// círculo vermelho = até onde os inimigos ouvem seus passos.
class HudMinimap extends StatefulWidget {
  const HudMinimap({
    required this.map,
    required this.state,
    required this.size,
    super.key,
  });

  final MinimapMap map;
  final MinimapState state;

  /// Diâmetro na tela (px lógicos).
  final double size;

  @override
  State<HudMinimap> createState() => _HudMinimapState();
}

class _HudMinimapState extends State<HudMinimap> {
  late ui.Picture _base = MinimapPainter.recordBase(widget.map);

  @override
  void didUpdateWidget(HudMinimap old) {
    super.didUpdateWidget(old);
    if (!identical(old.map, widget.map)) {
      _base.dispose();
      _base = MinimapPainter.recordBase(widget.map);
    }
  }

  @override
  void dispose() {
    _base.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => RepaintBoundary(
    child: Container(
      width: widget.size,
      height: widget.size,
      decoration: const BoxDecoration(
        shape: BoxShape.circle,
        boxShadow: [
          BoxShadow(
            color: Color(0x88000000),
            offset: Offset(0, 4),
            blurRadius: 14,
          ),
        ],
      ),
      foregroundDecoration: BoxDecoration(
        shape: BoxShape.circle,
        border: Border.all(color: const Color(0x38FFFFFF), width: 2),
      ),
      child: CustomPaint(
        painter: MinimapPainter(
          map: widget.map,
          state: widget.state,
          base: _base,
        ),
      ),
    ),
  );
}

/// Desenha o minimapa em 160×160 e escala para o tamanho do widget.
class MinimapPainter extends CustomPainter {
  MinimapPainter({required this.map, required this.state, required this.base});

  final MinimapMap map;
  final MinimapState state;

  /// O mapa inteiro, gravado uma vez ([recordBase]).
  final ui.Picture base;

  /// Lado do desenho (px) e escala (px por metro: ≈ 35 m de mapa à vista).
  static const double side = 160;
  static const double scale = 4.6;

  static const Color _bg = Color(0xFF0B0D10);
  static const Color _ally = Color(0xFF4AA8FF);
  static const Color _me = Color(0xFF3EE06B);

  static Color _tile(String c) => switch (c) {
    '#' => const Color(0xFF1C222B),
    'x' => const Color(0xFF7A5C3A),
    's' => const Color(0xFF8A5236),
    'p' => const Color(0xFF6A4C9C),
    'd' => const Color(0xFF5C5546),
    'w' => const Color(0xFF2F5F78),
    _ => const Color(0xFF58616E),
  };

  /// O mapa inteiro (1 tile = [scale] px), sem frestas entre os tiles.
  static ui.Picture recordBase(MinimapMap map) {
    final recorder = ui.PictureRecorder();
    final canvas = Canvas(recorder);
    final paint = Paint()..isAntiAlias = false;
    for (var ty = 0; ty < map.height; ty++) {
      final row = map.rows[ty];
      for (var tx = 0; tx < map.width; tx++) {
        final c = row[tx];
        if (c == ' ') continue;
        paint.color = _tile(c);
        canvas.drawRect(
          Rect.fromLTWH(
            (tx * scale).floorToDouble(),
            (ty * scale).floorToDouble(),
            scale.ceilToDouble() + 1,
            scale.ceilToDouble() + 1,
          ),
          paint,
        );
      }
    }
    return recorder.endRecording();
  }

  @override
  void paint(Canvas canvas, Size size) {
    canvas
      ..save()
      ..scale(size.width / side)
      ..clipPath(Path()..addOval(const Rect.fromLTWH(1, 1, side - 2, side - 2)))
      ..drawRect(const Rect.fromLTWH(0, 0, side, side), Paint()..color = _bg);
    if (state.dark) {
      // Dentro da Nevasca: minimapa todo preto.
      canvas
        ..drawRect(
          const Rect.fromLTWH(0, 0, side, side),
          Paint()..color = Colors.black,
        )
        ..restore();
      return;
    }
    // Plano do mapa: centro em quem você segue, girado como a câmera.
    canvas
      ..save()
      ..translate(side / 2, side / 2)
      ..rotate(state.yaw)
      ..translate(-state.focusX * scale, -state.focusY * scale)
      ..drawPicture(base);
    _storm(canvas);
    for (final area in state.peace) {
      _peaceArea(canvas, area);
    }
    _steps(canvas);
    _bomb(canvas);
    for (final ally in state.allies) {
      _arrow(canvas, ally, _ally, 0.85);
    }
    final me = state.player;
    if (me != null) {
      _cone(canvas, me);
      _arrow(canvas, me, _me, 1.15);
    }
    canvas.restore();
    _siteLetters(canvas);
    canvas.restore();
  }

  void _storm(Canvas canvas) {
    if (state.storm.isEmpty) return;
    final paint = Paint()
      ..color = const Color.fromRGBO(150, 215, 255, 0.45)
      ..isAntiAlias = false;
    for (final k in state.storm) {
      canvas.drawRect(
        Rect.fromLTWH(
          (k % map.width) * scale,
          (k ~/ map.width) * scale,
          scale + 0.3,
          scale + 0.3,
        ),
        paint,
      );
    }
  }

  void _peaceArea(Canvas canvas, MinimapPeaceArea area) {
    final rgb = area.ally ? (63, 208, 201) : (255, 90, 60);
    Color color(double a) => Color.fromRGBO(rgb.$1, rgb.$2, rgb.$3, a);
    final center = Offset(area.x * scale, area.y * scale);
    final r = area.radius * scale;
    canvas.drawCircle(
      center,
      r,
      Paint()..color = color((area.holding ? 0.1 : 0.2) * area.blink),
    );
    final ring = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.6
      ..color = color(0.95 * area.blink);
    if (!area.holding) {
      canvas.drawCircle(center, r, ring);
      return;
    }
    // Tracejado (4 desenhados, 3 vazios) enquanto o Ferrolho segura.
    final circumference = 2 * math.pi * r;
    const dash = 4.0;
    const gap = 3.0;
    final count = (circumference / (dash + gap)).floor();
    for (var i = 0; i < count; i++) {
      final start = i * (dash + gap) / r;
      canvas.drawArc(
        Rect.fromCircle(center: center, radius: r),
        start,
        dash / r,
        false,
        ring,
      );
    }
  }

  void _steps(Canvas canvas) {
    final range = state.stepRange;
    final me = state.player;
    if (range == null || me == null) return;
    final center = Offset(me.x * scale, me.y * scale);
    canvas
      ..drawCircle(
        center,
        range * scale,
        Paint()..color = Color.fromRGBO(255, 90, 78, 0.12 * state.stepFade),
      )
      ..drawCircle(
        center,
        range * scale,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1.5
          ..color = Color.fromRGBO(255, 90, 78, 0.9 * state.stepFade),
      );
  }

  void _bomb(Canvas canvas) {
    final bomb = state.bomb;
    if (bomb == null) return;
    final rect = Rect.fromCenter(
      center: Offset(bomb.x * scale, bomb.y * scale),
      width: 7,
      height: 7,
    );
    canvas
      ..drawRect(
        rect,
        Paint()
          ..color = bomb.defused
              ? const Color(0xFF3FD0C9)
              : Color.fromRGBO(255, 70, 60, bomb.blink),
      )
      ..drawRect(
        rect,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1.2
          ..color = _bg,
      );
  }

  /// Cone de visão de 38 m de raio e ±0,6 rad, como no Valorant.
  void _cone(Canvas canvas, MinimapAgent me) {
    canvas
      ..save()
      ..translate(me.x * scale, me.y * scale)
      ..rotate(me.angle);
    const radius = 38.0;
    final cone = Path()
      ..moveTo(0, 0)
      ..arcTo(
        Rect.fromCircle(center: Offset.zero, radius: radius),
        -0.6,
        1.2,
        false,
      )
      ..close();
    canvas
      ..drawPath(
        cone,
        Paint()
          ..shader = ui.Gradient.radial(
            Offset.zero,
            radius,
            const [
              Color.fromRGBO(62, 224, 107, 0.38),
              Color.fromRGBO(62, 224, 107, 0),
            ],
          ),
      )
      ..restore();
  }

  /// Seta de um agente, no plano girado do mapa.
  void _arrow(Canvas canvas, MinimapAgent a, Color color, double size) {
    final path = Path()
      ..moveTo(7 * size, 0)
      ..lineTo(-5 * size, -5.2 * size)
      ..lineTo(-2.4 * size, 0)
      ..lineTo(-5 * size, 5.2 * size)
      ..close();
    canvas
      ..save()
      ..translate(a.x * scale, a.y * scale)
      ..rotate(a.angle)
      ..drawPath(path, Paint()..color = color)
      ..drawPath(
        path,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1.4
          ..strokeJoin = StrokeJoin.round
          ..color = _bg,
      )
      ..restore();
  }

  /// Letras dos bomb sites, sempre em pé (fora do plano girado).
  void _siteLetters(Canvas canvas) {
    for (final site in map.sites) {
      final dx = (site.x - state.focusX) * scale;
      final dy = (site.y - state.focusY) * scale;
      // Mesmo giro do plano (`state.yaw`), mas a letra fica em pé.
      final c = math.cos(state.yaw);
      final s = math.sin(state.yaw);
      final point = Offset(
        side / 2 + dx * c - dy * s,
        side / 2 + dx * s + dy * c,
      );
      const base = TextStyle(
        fontFamily: 'ChakraPetch',
        fontSize: 12,
        fontWeight: FontWeight.w700,
      );
      final outline = TextPainter(
        text: TextSpan(
          text: site.name,
          style: base.copyWith(
            foreground: Paint()
              ..style = PaintingStyle.stroke
              ..strokeWidth = 3
              ..strokeJoin = StrokeJoin.round
              ..color = _bg,
          ),
        ),
        textDirection: TextDirection.ltr,
      )..layout();
      final fill = TextPainter(
        text: TextSpan(
          text: site.name,
          style: base.copyWith(color: const Color(0xFFFFD9C8)),
        ),
        textDirection: TextDirection.ltr,
      )..layout();
      final origin = point - Offset(fill.width / 2, fill.height / 2);
      outline.paint(canvas, origin);
      fill.paint(canvas, origin);
      outline.dispose();
      fill.dispose();
    }
  }

  @override
  bool shouldRepaint(MinimapPainter old) =>
      !identical(old.state, state) || !identical(old.base, base);
}
