import 'package:flutter_svg/flutter_svg.dart';
import 'package:isometric_cs/common/styles/game_colors.dart';
import 'package:isometric_cs/domain/entities/agent_kind.dart';
import 'package:isometric_cs/domain/entities/hud_state.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/hud/content/hud_texts.dart';
import 'package:isometric_cs/presentation/hud/view_model/hud_view_state.dart';
import 'package:material_ui/material_ui.dart';

/// Texto do HUD: branco com sombra, números com largura fixa.
TextStyle hudTextStyle(double size, {FontWeight weight = FontWeight.w700}) =>
    TextStyle(
      color: Colors.white,
      fontSize: size,
      fontWeight: weight,
      fontFeatures: const [FontFeature.tabularFigures()],
      shadows: const [
        Shadow(color: Color(0xAA000000), offset: Offset(0, 1), blurRadius: 2),
      ],
    );

Color sideColor(TeamSide side) =>
    side == TeamSide.attack ? GameColors.attack : GameColors.defense;

/// Cor de cada agente (placar e fim de partida).
Color agentColor(AgentKind? agent) => switch (agent) {
  AgentKind.faisca => const Color(0xFFFFD24A),
  AgentKind.arpao => const Color(0xFF3FD0C9),
  AgentKind.aurora => const Color(0xFF8FD46A),
  AgentKind.nevoa => const Color(0xFF9CC8FF),
  AgentKind.ferrolho => const Color(0xFFF26A21),
  AgentKind.vex => const Color(0xFF56F08A),
  AgentKind.rebites => const Color(0xFFF2B233),
  AgentKind.xereta => const Color(0xFFA98BFF),
  null => const Color(0xFF9AA3AF),
};

/// Arte de uma arma ou colete (`assets/images/weapons/<id>.svg`, SVG
/// próprio); id sem arte não mostra nada.
class HudWeaponArt extends StatelessWidget {
  const HudWeaponArt({required this.id, required this.height, super.key});

  final String id;
  final double height;

  @override
  Widget build(BuildContext context) => SvgPicture.asset(
    'assets/images/weapons/$id.svg',
    height: height,
    excludeFromSemantics: true,
    errorBuilder: (_, _, _) => SizedBox(height: height),
  );
}

/// Ícone da habilidade (`assets/images/abilities/<id>.svg`); sem id, uma
/// caixa vazia do mesmo tamanho.
class HudAbilityIcon extends StatelessWidget {
  const HudAbilityIcon({required this.id, required this.size, super.key});

  final String? id;
  final double size;

  @override
  Widget build(BuildContext context) {
    final id = this.id;
    if (id == null) return SizedBox.square(dimension: size);
    return SvgPicture.asset(
      'assets/images/abilities/$id.svg',
      width: size,
      height: size,
      excludeFromSemantics: true,
      errorBuilder: (_, _, _) => SizedBox.square(dimension: size),
    );
  }
}

/// Caixa translúcida dos painéis.
class HudBox extends StatelessWidget {
  const HudBox({
    required this.child,
    this.padding = const EdgeInsets.symmetric(horizontal: 10, vertical: 2),
    this.radius = 6,
    super.key,
  });

  final Widget child;
  final EdgeInsets padding;
  final double radius;

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(
      color: GameColors.hudPanel,
      borderRadius: BorderRadius.circular(radius),
    ),
    child: Padding(padding: padding, child: child),
  );
}

/// Vivos de cada lado (barrinhas) e o cronômetro no meio.
class HudTimerBar extends StatelessWidget {
  const HudTimerBar({required this.hud, required this.compact, super.key});

  final HudState hud;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final timer = hud.timer;
    return Row(
      mainAxisSize: MainAxisSize.min,
      spacing: 14,
      children: [
        _Alive(
          count: hud.aliveAttack,
          color: GameColors.attack,
          compact: compact,
        ),
        HudBox(
          radius: 8,
          padding: EdgeInsets.symmetric(
            horizontal: compact ? 8 : 10,
            vertical: compact ? 1 : 2,
          ),
          child: ConstrainedBox(
            constraints: BoxConstraints(minWidth: compact ? 40 : 44),
            child: Text(
              // Bomba plantada: sem contagem (só o bipe diz quanto falta).
              timer == null ? '• • •' : HudTexts.time(timer),
              key: const Key('hud-timer'),
              textAlign: TextAlign.center,
              style: hudTextStyle(
                compact ? 18 : 22,
              ).copyWith(color: timer == null ? GameColors.bomb : null),
            ),
          ),
        ),
        _Alive(
          count: hud.aliveDefense,
          color: GameColors.defense,
          compact: compact,
        ),
      ],
    );
  }
}

class _Alive extends StatelessWidget {
  const _Alive({
    required this.count,
    required this.color,
    required this.compact,
  });

  final int count;
  final Color color;
  final bool compact;

  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    spacing: 3,
    children: [
      for (var i = 0; i < 5; i++)
        Opacity(
          opacity: i < count ? 1 : 0.25,
          child: Container(
            width: compact ? 8 : 10,
            height: compact ? 13 : 16,
            decoration: BoxDecoration(
              color: color,
              borderRadius: BorderRadius.circular(3),
            ),
          ),
        ),
    ],
  );
}

/// Objetivo do round, embaixo do cronômetro.
class HudObjectiveText extends StatelessWidget {
  const HudObjectiveText({
    required this.hud,
    required this.compact,
    super.key,
  });

  final HudState hud;
  final bool compact;

  @override
  Widget build(BuildContext context) => Opacity(
    opacity: 0.9,
    child: HudBox(
      padding: EdgeInsets.symmetric(horizontal: compact ? 8 : 10, vertical: 2),
      child: Text(
        HudTexts.objective(context.l10n, hud.objective),
        maxLines: 1,
        softWrap: false,
        style: hudTextStyle(compact ? 11 : 13, weight: FontWeight.w400),
      ),
    ),
  );
}

/// Feed de abates (mais novo em cima).
class HudKillFeed extends StatelessWidget {
  const HudKillFeed({required this.feed, required this.maxRows, super.key});

  final List<HudFeedEntry> feed;
  final int maxRows;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.end,
      spacing: 3,
      children: [
        for (final entry in feed.take(maxRows))
          HudBox(
            key: ValueKey(entry.id),
            radius: 4,
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
            child: Text.rich(
              TextSpan(
                children: [
                  if (entry.kill.killer case final killer?)
                    TextSpan(
                      text: killer.name,
                      style: TextStyle(color: sideColor(killer.side)),
                    )
                  else
                    TextSpan(
                      text: l10n.hudBombKill,
                      style: const TextStyle(color: GameColors.bombKill),
                    ),
                  const TextSpan(text: ' ▸ '),
                  TextSpan(
                    text: entry.kill.victim.name,
                    style: TextStyle(color: sideColor(entry.kill.victim.side)),
                  ),
                ],
              ),
              style: hudTextStyle(12, weight: FontWeight.w400),
            ),
          ),
      ],
    );
  }
}

/// Texto do meio da tela e a barra de plantar/desarmar.
class HudCenterText extends StatelessWidget {
  const HudCenterText({required this.hud, super.key});

  final HudState hud;

  @override
  Widget build(BuildContext context) {
    final text = HudTexts.center(context.l10n, hud);
    final progress = hud.progress;
    if (text.isEmpty && progress == null) return const SizedBox.shrink();
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(text, textAlign: TextAlign.center, style: hudTextStyle(16)),
        if (progress != null)
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: ClipRRect(
              borderRadius: BorderRadius.circular(4),
              child: SizedBox(
                width: 180,
                height: 8,
                child: LinearProgressIndicator(
                  value: progress.value,
                  backgroundColor: GameColors.hudPanel,
                  color: GameColors.progress,
                ),
              ),
            ),
          ),
      ],
    );
  }
}

/// Vida, colete e arma (canto de baixo à esquerda), com os créditos em cima.
class HudVitals extends StatelessWidget {
  const HudVitals({required this.hud, required this.compact, super.key});

  final HudState hud;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final player = hud.shownPlayer;
    final size = compact ? 16.0 : 18.0;
    final boxPadding = EdgeInsets.symmetric(horizontal: compact ? 8 : 10);
    Widget box(Widget child) => HudBox(
      padding: boxPadding,
      child: SizedBox(
        height: compact ? 28 : 30,
        child: Center(widthFactor: 1, child: child),
      ),
    );
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.start,
      spacing: 8,
      children: [
        Text(
          HudTexts.credits(l10n, hud),
          style: hudTextStyle(
            13,
          ).copyWith(color: GameColors.credits, letterSpacing: 1),
        ),
        if (player != null && player.alive)
          Row(
            mainAxisSize: MainAxisSize.min,
            spacing: 6,
            children: [
              box(Text('✚ ${player.hp}', style: hudTextStyle(size))),
              box(
                Semantics(
                  label: l10n.hudArmor,
                  child: Text(
                    '◈ ${player.armor}',
                    style: hudTextStyle(size).copyWith(
                      color: player.armor > 0
                          ? GameColors.armor
                          : const Color(0x55FFFFFF),
                    ),
                  ),
                ),
              ),
              box(
                Row(
                  mainAxisSize: MainAxisSize.min,
                  spacing: 6,
                  children: [
                    HudWeaponArt(id: player.weapon, height: compact ? 18 : 20),
                    Text(
                      player.weaponName.toUpperCase(),
                      style: hudTextStyle(13).copyWith(letterSpacing: 1),
                    ),
                  ],
                ),
              ),
            ],
          ),
      ],
    );
  }
}

/// Munição (canto de baixo à direita): tambor / pente, ou recarregando.
class HudAmmo extends StatelessWidget {
  const HudAmmo({required this.hud, required this.compact, super.key});

  final HudState hud;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final player = hud.shownPlayer;
    if (player == null || !player.alive) return const SizedBox.shrink();
    return Text(
      player.knife
          ? context.l10n.hudKnife
          : player.reloading
          ? context.l10n.hudReloading
          : '${player.ammo} / ${player.reserve}',
      style: hudTextStyle(compact ? 18 : 20),
    );
  }
}
