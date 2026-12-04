import 'package:isometric_cs/domain/entities/hud_event.dart';
import 'package:isometric_cs/domain/entities/hud_state.dart';
import 'package:isometric_cs/l10n/l10n.dart';

/// Textos do HUD do round montados a partir dos dados da cena (l10n).
abstract final class HudTexts {
  HudTexts._();

  /// Segundos em `m:ss`.
  static String time(int seconds) {
    final s = seconds < 0 ? 0 : seconds;
    return '${s ~/ 60}:${(s % 60).toString().padLeft(2, '0')}';
  }

  static String objective(AppLocalizations l10n, HudObjective o) {
    final site = o.site ?? '';
    return switch (o.kind) {
      HudObjectiveKind.training => l10n.hudTrainingObjective,
      HudObjectiveKind.protect => l10n.hudObjectiveProtect(site),
      HudObjectiveKind.bombPickup => l10n.hudBombPickup,
      HudObjectiveKind.bombDropped => l10n.hudBombDropped,
      HudObjectiveKind.attack => l10n.hudObjectiveAttack(site),
      HudObjectiveKind.attackSupport => l10n.hudObjectiveAttackSupport(site),
      HudObjectiveKind.defuse => l10n.hudObjectiveDefuse(site),
      HudObjectiveKind.defense => l10n.hudObjectiveDefense(o.sites.join(' / ')),
    };
  }

  static String status(AppLocalizations l10n, HudStatus s) {
    final text = switch (s.kind) {
      HudStatusKind.clone => l10n.hudStatusClone,
      HudStatusKind.detained => l10n.hudStatusDetained,
      HudStatusKind.chilled => l10n.hudStatusChilled,
      HudStatusKind.blind => l10n.hudStatusBlind,
      HudStatusKind.confused => l10n.hudStatusConfused,
      HudStatusKind.slow => l10n.hudStatusSlow,
      HudStatusKind.silenced => l10n.hudStatusSilenced,
    };
    return s.seconds == null ? text : '$text ${s.seconds}s';
  }

  /// Texto do meio da tela (fase de compra, estados, plantando…), ou vazio.
  static String center(AppLocalizations l10n, HudState hud) {
    final progress = hud.progress;
    if (progress != null) {
      return progress.action == HudAction.plant
          ? l10n.hudPlanting
          : l10n.hudDefusing;
    }
    if (hud.phase == HudPhase.freeze) return l10n.hudFreeze;
    final parts = [
      if (hud.equippedAbility case final name?) l10n.hudAbilityEquipped(name),
      for (final s in hud.statuses) status(l10n, s),
    ];
    if (parts.isNotEmpty) return parts.join(' · ');
    if (hud.spectating case final name?) return l10n.hudSpectating(name);
    return '';
  }

  static String banner(AppLocalizations l10n, HudBanner b) => switch (b.kind) {
    HudBannerKind.map => b.map?.title ?? '',
    HudBannerKind.pacified => switch (b.count) {
      0 => l10n.hudPacifiedNone,
      1 => l10n.hudPacifiedOne,
      final n => l10n.hudPacified('$n'),
    },
    HudBannerKind.bombPlanted => l10n.hudBombPlanted,
    HudBannerKind.ultReady => l10n.hudUltReadyBanner,
  };

  /// Créditos: `∞` no desempate; na compra, quanto entrou no round anterior.
  static String credits(AppLocalizations l10n, HudState hud) {
    if (hud.infiniteCredits) return '${l10n.hudCredits} ∞';
    final gain = hud.creditsGain > 0 ? '  +${hud.creditsGain}' : '';
    return '${l10n.hudCredits} ${hud.credits}$gain';
  }
}
