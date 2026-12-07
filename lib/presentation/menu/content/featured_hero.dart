import 'dart:math' as math;

import 'package:flutter_svg/flutter_svg.dart';
import 'package:isometric_cs/domain/entities/agent_kind.dart';
import 'package:material_ui/material_ui.dart';

/// O campeão do menu (o Faísca, modelo do jogo), sem textos: a arte de corpo
/// inteiro flutuando numa aura que pulsa, com um anel de energia no chão e
/// faíscas subindo.
class FeaturedHero extends StatefulWidget {
  const FeaturedHero({required this.height, super.key});

  final double height;

  @override
  State<FeaturedHero> createState() => _FeaturedHeroState();
}

class _FeaturedHeroState extends State<FeaturedHero>
    with SingleTickerProviderStateMixin {
  /// Um ciclo de 4,8 s: a flutuação, a aura e as faíscas derivam dele.
  late final AnimationController _clock = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 4800),
  )..repeat();

  @override
  void dispose() {
    _clock.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final h = widget.height;
    return SizedBox(
      height: h,
      child: AnimatedBuilder(
        animation: _clock,
        builder: (context, child) {
          final t = _clock.value;
          final wave = (math.sin(t * math.pi * 2 * 2) + 1) / 2;
          return Stack(
            alignment: Alignment.bottomCenter,
            children: [
              Positioned.fill(
                child: IgnorePointer(
                  child: CustomPaint(
                    painter: _HeroEffectsPainter(t: t, pulse: wave),
                  ),
                ),
              ),
              Positioned.fill(
                child: Transform.translate(
                  offset: Offset(0, -6 * Curves.easeInOut.transform(wave)),
                  child: child,
                ),
              ),
            ],
          );
        },
        child: SvgPicture.asset(
          'assets/images/agents/art_faisca.svg',
          key: const Key('menu-featured-art'),
          height: h,
          semanticsLabel: AgentKind.faisca.title,
        ),
      ),
    );
  }
}

/// Aura, anel no chão e faíscas (atrás da arte).
class _HeroEffectsPainter extends CustomPainter {
  _HeroEffectsPainter({required this.t, required this.pulse});

  /// Fase do ciclo (0..1).
  final double t;

  /// Pulso da aura (0..1).
  final double pulse;

  static const Color _teal = Color(0xFF3FD0C9);
  static const Color _gold = Color(0xFFFFD24A);
  static const int _sparks = 18;

  @override
  void paint(Canvas canvas, Size size) {
    final cx = size.width / 2;
    final h = size.height;

    // Aura atrás do campeão.
    final auraCenter = Offset(cx, h * 0.46);
    final auraR = h * (0.42 + 0.04 * pulse);
    canvas.drawCircle(
      auraCenter,
      auraR,
      Paint()
        ..shader = RadialGradient(
          colors: [
            _teal.withValues(alpha: 0.30 + 0.12 * pulse),
            _teal.withValues(alpha: 0.08),
            _teal.withValues(alpha: 0),
          ],
          stops: const [0, 0.55, 1],
        ).createShader(Rect.fromCircle(center: auraCenter, radius: auraR)),
    );

    // Anel de energia no chão (elipse) com brilho.
    final ground = Offset(cx, h * 0.95);
    final ringW = h * 0.56;
    final ringRect = Rect.fromCenter(
      center: ground,
      width: ringW,
      height: ringW * 0.2,
    );
    canvas
      ..drawOval(
        ringRect.inflate(h * 0.03),
        Paint()
          ..shader = RadialGradient(
            colors: [_teal.withValues(alpha: 0.35), _teal.withValues(alpha: 0)],
          ).createShader(ringRect.inflate(h * 0.03)),
      )
      ..drawOval(
        ringRect,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2
          ..color = _teal.withValues(alpha: 0.5 + 0.4 * pulse),
      );
    // Um segundo anel que se expande e some.
    final grow = (t * 2) % 1;
    canvas.drawOval(
      Rect.fromCenter(
        center: ground,
        width: ringW * (0.6 + 0.6 * grow),
        height: ringW * 0.2 * (0.6 + 0.6 * grow),
      ),
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.5
        ..color = _teal.withValues(alpha: 0.55 * (1 - grow)),
    );

    // Faíscas subindo (posições fixas por índice, fase pelo relógio).
    final rnd = math.Random(7);
    for (var i = 0; i < _sparks; i++) {
      final x0 = cx + (rnd.nextDouble() - 0.5) * h * 0.6;
      final speed = 0.6 + rnd.nextDouble() * 0.8;
      final phase = (t * speed + rnd.nextDouble()) % 1;
      final y = h * (0.95 - 0.85 * phase);
      final x = x0 + math.sin((phase + i) * math.pi * 2) * h * 0.02;
      final alpha = math.sin(phase * math.pi);
      final color = i.isEven ? _teal : _gold;
      final r = 1.2 + rnd.nextDouble() * 1.8;
      canvas
        ..drawCircle(
          Offset(x, y),
          r * 3,
          Paint()..color = color.withValues(alpha: 0.15 * alpha),
        )
        ..drawCircle(
          Offset(x, y),
          r,
          Paint()..color = color.withValues(alpha: 0.9 * alpha),
        );
    }
  }

  @override
  bool shouldRepaint(_HeroEffectsPainter old) =>
      old.t != t || old.pulse != pulse;
}
