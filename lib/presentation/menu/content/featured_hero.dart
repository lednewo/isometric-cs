import 'package:flutter_svg/flutter_svg.dart';
import 'package:isometric_cs/common/styles/game_colors.dart';
import 'package:isometric_cs/domain/entities/agent_kind.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/menu/content/menu_widgets.dart';
import 'package:material_ui/material_ui.dart';

/// O campeão em destaque do menu (o Faísca, modelo do jogo): a arte de corpo
/// inteiro num facho de luz, flutuando de leve, com o nome ao lado.
class FeaturedHero extends StatefulWidget {
  const FeaturedHero({required this.height, super.key});

  final double height;

  @override
  State<FeaturedHero> createState() => _FeaturedHeroState();
}

class _FeaturedHeroState extends State<FeaturedHero>
    with SingleTickerProviderStateMixin {
  late final AnimationController _idle = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1600),
  )..repeat(reverse: true);

  @override
  void dispose() {
    _idle.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final h = widget.height;
    return SizedBox(
      height: h,
      child: Stack(
        alignment: Alignment.bottomCenter,
        children: [
          // Facho de luz e brilho no chão, na cor do Faísca.
          Positioned(
            bottom: h * 0.03,
            child: Container(
              width: h * 0.5,
              height: h * 0.07,
              decoration: const BoxDecoration(
                borderRadius: BorderRadius.all(Radius.elliptical(200, 30)),
                gradient: RadialGradient(
                  colors: [Color(0x663FD0C9), Color(0x003FD0C9)],
                ),
              ),
            ),
          ),
          Positioned.fill(
            child: AnimatedBuilder(
              animation: _idle,
              builder: (context, child) => Transform.translate(
                offset: Offset(0, -6 * Curves.easeInOut.transform(_idle.value)),
                child: child,
              ),
              child: SvgPicture.asset(
                'assets/images/agents/art_faisca.svg',
                key: const Key('menu-featured-art'),
                height: h,
                semanticsLabel: AgentKind.faisca.title,
              ),
            ),
          ),
          Positioned(
            left: 0,
            top: 0,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  l10n.menuFeaturedLabel.toUpperCase(),
                  style: menuText(10, color: GameColors.teal, spacing: 2.6),
                ),
                const SizedBox(height: 4),
                Text(
                  AgentKind.faisca.title.toUpperCase(),
                  style: menuText(
                    h < 300 ? 26 : 40,
                    weight: FontWeight.w700,
                    spacing: 3,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  l10n.menuSubtitle.toUpperCase(),
                  style: menuText(10, color: GameColors.muted),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
