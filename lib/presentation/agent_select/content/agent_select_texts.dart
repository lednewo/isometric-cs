import 'package:isometric_cs/domain/entities/agent_kind.dart';
import 'package:isometric_cs/domain/entities/agent_profile.dart';
import 'package:isometric_cs/domain/entities/game_map.dart';
import 'package:isometric_cs/l10n/gen/app_localizations.dart';

/// Textos da seleção: nomes próprios ficam nas entidades; o resto vem do l10n.
String agentBio(AppLocalizations l, AgentKind kind) => switch (kind) {
  AgentKind.faisca => l.agentBioFaisca,
  AgentKind.aurora => l.agentBioAurora,
  AgentKind.nevoa => l.agentBioNevoa,
  AgentKind.ferrolho => l.agentBioFerrolho,
  AgentKind.arpao => l.agentBioArpao,
  AgentKind.vex => l.agentBioVex,
  AgentKind.rebites => l.agentBioRebites,
  AgentKind.xereta => l.agentBioXereta,
};

/// Descrição da habilidade [index] (0 a 3 = Q, E, C, X).
String agentAbilityText(AppLocalizations l, AgentKind kind, int index) {
  final texts = switch (kind) {
    AgentKind.faisca => [
      l.agentAbilityFaiscaQ,
      l.agentAbilityFaiscaE,
      l.agentAbilityFaiscaC,
      l.agentAbilityFaiscaX,
    ],
    AgentKind.aurora => [
      l.agentAbilityAuroraQ,
      l.agentAbilityAuroraE,
      l.agentAbilityAuroraC,
      l.agentAbilityAuroraX,
    ],
    AgentKind.nevoa => [
      l.agentAbilityNevoaQ,
      l.agentAbilityNevoaE,
      l.agentAbilityNevoaC,
      l.agentAbilityNevoaX,
    ],
    AgentKind.ferrolho => [
      l.agentAbilityFerrolhoQ,
      l.agentAbilityFerrolhoE,
      l.agentAbilityFerrolhoC,
      l.agentAbilityFerrolhoX,
    ],
    AgentKind.arpao => [
      l.agentAbilityArpaoQ,
      l.agentAbilityArpaoE,
      l.agentAbilityArpaoC,
      l.agentAbilityArpaoX,
    ],
    AgentKind.vex => [
      l.agentAbilityVexQ,
      l.agentAbilityVexE,
      l.agentAbilityVexC,
      l.agentAbilityVexX,
    ],
    AgentKind.rebites => [
      l.agentAbilityRebitesQ,
      l.agentAbilityRebitesE,
      l.agentAbilityRebitesC,
      l.agentAbilityRebitesX,
    ],
    AgentKind.xereta => [
      l.agentAbilitySoon,
      l.agentAbilitySoon,
      l.agentAbilitySoon,
      l.agentAbilityXeretaX,
    ],
  };
  return texts[index];
}

String agentRoleLabel(AppLocalizations l, AgentRole role) => switch (role) {
  AgentRole.assassin => l.agentRoleAssassin,
  AgentRole.support => l.agentRoleSupport,
  AgentRole.specialist => l.agentRoleSpecialist,
  AgentRole.operator => l.agentRoleOperator,
};

/// Linha pequena sob a habilidade (assinatura, preço ou ultimate).
String agentAbilityTag(AppLocalizations l, AgentAbilityInfo ability) {
  switch (ability.cost) {
    case AbilityCostKind.signature:
      if (ability.cooldown != null) {
        return l.agentTagSignatureCooldown('${ability.cooldown}');
      }
      if (ability.charges != null) {
        return l.agentTagSignatureCharges('${ability.charges}');
      }
      return l.agentTagSignature;
    case AbilityCostKind.price:
      return ability.uses > 1
          ? l.agentTagPriceUses('${ability.price}', '${ability.uses}')
          : l.agentTagPrice('${ability.price}');
    case AbilityCostKind.ultimate:
      return l.agentTagUltimate('${AgentProfile.ultKills}');
    case AbilityCostKind.soon:
      return l.agentTagSoon;
  }
}

String gameMapText(AppLocalizations l, GameMap map) => switch (map) {
  GameMap.porto => l.agentMapPorto,
  GameMap.canal => l.agentMapCanal,
  GameMap.refinaria => l.agentMapRefinaria,
  GameMap.selva => l.agentMapSelva,
};
