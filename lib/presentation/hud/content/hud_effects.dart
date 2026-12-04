import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

/// Clarão branco do cego: some em 0,6 s no JS; o Flutter só suaviza os
/// degraus entre um retrato e o próximo.
class HudBlindFlash extends StatelessWidget {
  const HudBlindFlash({required this.amount, super.key});

  /// 0 a 1.
  final double amount;

  @override
  Widget build(BuildContext context) => AnimatedOpacity(
    opacity: (amount * 0.96).clamp(0, 1),
    duration: const Duration(milliseconds: 66),
    child: const ColoredBox(color: Colors.white, child: SizedBox.expand()),
  );
}

/// Borda de gelo (Frente Fria, Geada, Nevasca).
class HudFrostEdge extends StatelessWidget {
  const HudFrostEdge({required this.on, super.key});

  final bool on;

  @override
  Widget build(BuildContext context) => AnimatedOpacity(
    opacity: on ? 1 : 0,
    duration: const Duration(milliseconds: 250),
    child: const CustomPaint(painter: _FrostPainter(), size: Size.infinite),
  );
}

/// Borda de choque (Pacificador): pisca como o CSS antigo (a cada 120 ms
/// troca a cor, como um `hue-rotate` em dois passos).
class HudShockEdge extends StatefulWidget {
  const HudShockEdge({required this.on, super.key});

  final bool on;

  @override
  State<HudShockEdge> createState() => _HudShockEdgeState();
}

class _HudShockEdgeState extends State<HudShockEdge>
    with SingleTickerProviderStateMixin {
  late final AnimationController _flicker = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 240),
  );

  @override
  void initState() {
    super.initState();
    if (widget.on) _flicker.repeat();
  }

  @override
  void didUpdateWidget(HudShockEdge old) {
    super.didUpdateWidget(old);
    if (widget.on && !_flicker.isAnimating) _flicker.repeat();
    if (!widget.on && _flicker.isAnimating) _flicker.stop();
  }

  @override
  void dispose() {
    _flicker.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedOpacity(
    opacity: widget.on ? 1 : 0,
    duration: const Duration(milliseconds: 250),
    child: AnimatedBuilder(
      animation: _flicker,
      builder: (context, _) => CustomPaint(
        painter: _ShockPainter(bright: _flicker.value >= 0.5),
        size: Size.infinite,
      ),
    ),
  );
}

/// Sombra por dentro da borda da tela, aproximada por degradês nos 4 lados:
/// cor cheia na borda, sumindo em [depth] px.
void _edgeGlow(Canvas canvas, Size size, Color color, double depth) {
  final clear = color.withValues(alpha: 0);
  void side(Offset a, Offset b, Rect rect) => canvas.drawRect(
    rect,
    Paint()
      ..shader = LinearGradient(colors: [color, clear]).createShader(
        Rect.fromPoints(a, b),
      ),
  );
  final w = size.width;
  final h = size.height;
  side(Offset.zero, Offset(0, depth), Rect.fromLTWH(0, 0, w, depth));
  side(
    Offset(0, h),
    Offset(0, h - depth),
    Rect.fromLTWH(0, h - depth, w, depth),
  );
  side(Offset.zero, Offset(depth, 0), Rect.fromLTWH(0, 0, depth, h));
  side(
    Offset(w, 0),
    Offset(w - depth, 0),
    Rect.fromLTWH(w - depth, 0, depth, h),
  );
}

class _FrostPainter extends CustomPainter {
  const _FrostPainter();

  @override
  void paint(Canvas canvas, Size size) {
    // Névoa por dentro: transparente até 58%, branca nas bordas. Desenhada
    // num quadrado de lado 1 esticado para a tela: vira a elipse até o canto
    // (o `ellipse at center` do CSS).
    canvas
      ..save()
      ..translate(size.width / 2, size.height / 2)
      ..scale(size.width, size.height)
      ..drawRect(
        const Rect.fromLTRB(-0.5, -0.5, 0.5, 0.5),
        Paint()
          ..shader =
              const RadialGradient(
                colors: [
                  Color(0x00E8F8FF),
                  Color(0x00E8F8FF),
                  Color(0x55E8F8FF),
                  Color(0xAAFFFFFF),
                ],
                stops: [0, 0.58, 0.82, 1],
              ).createShader(
                Rect.fromCircle(center: Offset.zero, radius: math.sqrt1_2),
              ),
      )
      ..restore();
    _edgeGlow(canvas, size, const Color(0x668FD3F0), 115);
    _edgeGlow(canvas, size, const Color(0xD9D9F3FF), 57);
  }

  @override
  bool shouldRepaint(_FrostPainter old) => false;
}

class _ShockPainter extends CustomPainter {
  const _ShockPainter({required this.bright});

  final bool bright;

  @override
  void paint(Canvas canvas, Size size) {
    // Duas cores que alternam (o `hue-rotate` + brilho do CSS antigo).
    _edgeGlow(
      canvas,
      size,
      bright ? const Color(0x55E6F52B) : const Color(0x55F26A21),
      95,
    );
    _edgeGlow(
      canvas,
      size,
      bright ? const Color(0xCC4FA0F0) : const Color(0xCC3FD0C9),
      48,
    );
  }

  @override
  bool shouldRepaint(_ShockPainter old) => old.bright != bright;
}
