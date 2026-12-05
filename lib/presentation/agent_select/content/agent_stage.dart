import 'package:isometric_cs/common/styles/game_colors.dart';
import 'package:isometric_cs/domain/entities/agent_kind.dart';
import 'package:isometric_cs/domain/entities/agent_profile.dart';
import 'package:isometric_cs/presentation/agent_select/content/agent_colors.dart';
import 'package:material_ui/material_ui.dart';

/// Palco atrás da prévia 3D: o número do agente gigante em contorno, um
/// facho de luz e o brilho no chão, na cor do agente. Fica ATRÁS da WebView
/// (que é transparente), então não atrapalha o arrastar para girar.
class AgentStage extends StatelessWidget {
  const AgentStage({required this.kind, super.key});

  final AgentKind kind;

  /// Altura dos pés do boneco na prévia (fração da altura; `preview.js`).
  static const double floor = 0.86;

  @override
  Widget build(BuildContext context) => IgnorePointer(
    child: AnimatedSwitcher(
      duration: const Duration(milliseconds: 260),
      child: Stack(
        key: ValueKey(kind),
        fit: StackFit.expand,
        children: [
          CustomPaint(painter: _StagePainter(kind.color)),
          Align(
            alignment: const Alignment(0, -0.2),
            child: FittedBox(
              child: Text(
                AgentProfile.of(kind).number,
                style: TextStyle(
                  fontFamily: GameColors.font,
                  fontWeight: FontWeight.w700,
                  fontSize: 220,
                  height: 1,
                  letterSpacing: -8,
                  foreground: Paint()
                    ..style = PaintingStyle.stroke
                    ..strokeWidth = 1.4
                    ..color = kind.color.withValues(alpha: 0.16),
                ),
              ),
            ),
          ),
        ],
      ),
    ),
  );
}

class _StagePainter extends CustomPainter {
  const _StagePainter(this.color);

  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final floorY = size.height * AgentStage.floor;
    final cx = size.width / 2;
    final halfBeam = size.width * 0.26;

    // Facho de luz vindo de cima até o chão.
    final beam = Path()
      ..moveTo(cx - halfBeam * 0.45, 0)
      ..lineTo(cx + halfBeam * 0.45, 0)
      ..lineTo(cx + halfBeam, floorY)
      ..lineTo(cx - halfBeam, floorY)
      ..close();
    canvas.drawPath(
      beam,
      Paint()
        ..shader = LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [
            color.withValues(alpha: 0),
            color.withValues(alpha: 0.10),
          ],
        ).createShader(Rect.fromLTWH(0, 0, size.width, floorY)),
    );

    // Brilho elíptico no chão (perspectiva da câmera da prévia).
    final glow = Rect.fromCenter(
      center: Offset(cx, floorY),
      width: size.width * 0.9,
      height: size.width * 0.22,
    );
    canvas
      ..drawOval(
        glow,
        Paint()
          ..shader = RadialGradient(
            colors: [
              color.withValues(alpha: 0.32),
              color.withValues(alpha: 0),
            ],
          ).createShader(glow),
      )
      // Linha do horizonte, fina, sumindo nas pontas.
      ..drawRect(
        Rect.fromLTWH(0, floorY - 0.5, size.width, 1),
        Paint()
          ..shader = LinearGradient(
            colors: [
              color.withValues(alpha: 0),
              color.withValues(alpha: 0.35),
              color.withValues(alpha: 0),
            ],
          ).createShader(Rect.fromLTWH(0, floorY, size.width, 1)),
      );
  }

  @override
  bool shouldRepaint(_StagePainter old) => old.color != color;
}
