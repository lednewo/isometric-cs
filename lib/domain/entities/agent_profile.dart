import 'package:flutter/foundation.dart';
import 'package:isometric_cs/domain/entities/agent_kind.dart';
import 'package:isometric_cs/domain/entities/hud_state.dart';

/// Função do agente no time.
enum AgentRole {
  assassin('assassino'),
  support('suporte'),
  specialist('especialista'),
  operator('operador');

  AgentRole(this.icon);

  /// Chave do ícone da função (`abilityIconPaths`).
  final String icon;
}

/// Como a habilidade é obtida.
enum AbilityCostKind {
  /// Já vem com o agente (recarga ou cargas fixas).
  signature,

  /// Comprada na loja.
  price,

  /// Ultimate: se carrega com abates.
  ultimate,

  /// Ainda não existe no jogo (vaga reservada: "EM BREVE").
  soon,
}

/// Uma habilidade na ficha do agente. O nome é próprio (igual em todos os
/// idiomas, como `ABILITY_NAMES` no JS); a descrição vem do l10n.
@immutable
class AgentAbilityInfo {
  const AgentAbilityInfo({
    required this.slot,
    required this.name,
    required this.icon,
    required this.cost,
    this.cooldown,
    this.charges,
    this.price,
    this.uses = 1,
  });

  final AbilitySlot slot;
  final String name;

  /// Chave do ícone (`abilityIconPaths`).
  final String icon;
  final AbilityCostKind cost;

  /// Assinatura: segundos de recarga.
  final int? cooldown;

  /// Assinatura: cargas que não voltam no round.
  final int? charges;

  /// Comprada: preço em créditos.
  final int? price;

  /// Comprada: quantos usos a compra dá.
  final int uses;

  bool get isUltimate => cost == AbilityCostKind.ultimate;

  /// Vaga sem habilidade ainda (o jogo não tem nada nessa tecla).
  bool get isSoon => cost == AbilityCostKind.soon;
}

/// Ficha de um agente na seleção. Os números (preços, recarga, abates da
/// ultimate) são os de `assets/webview/config/config.js`; os textos que os
/// explicam ficam nos ARB.
@immutable
class AgentProfile {
  const AgentProfile({
    required this.kind,
    required this.number,
    required this.role,
    required this.abilities,
  });

  final AgentKind kind;

  /// Número na lista (`01`…`05`).
  final String number;
  final AgentRole role;

  /// Q, E, C e X, nessa ordem.
  final List<AgentAbilityInfo> abilities;

  /// Abates para a ultimate (`CONFIG.ultKills`).
  static const int ultKills = 5;

  /// Ordem da lista de agentes na seleção.
  static const List<AgentKind> rosterOrder = [
    AgentKind.faisca,
    AgentKind.aurora,
    AgentKind.nevoa,
    AgentKind.ferrolho,
    AgentKind.arpao,
    AgentKind.vex,
    AgentKind.rebites,
    AgentKind.xereta,
  ];

  static AgentProfile of(AgentKind kind) => _profiles[kind]!;

  static const Map<AgentKind, AgentProfile> _profiles = {
    AgentKind.faisca: AgentProfile(
      kind: AgentKind.faisca,
      number: '01',
      role: AgentRole.assassin,
      abilities: [
        AgentAbilityInfo(
          slot: AbilitySlot.q,
          name: 'INVESTIDA',
          icon: 'bolt',
          cost: AbilityCostKind.signature,
          cooldown: 20,
        ),
        AgentAbilityInfo(
          slot: AbilitySlot.e,
          name: 'IMPEDÂNCIA',
          icon: 'arc',
          cost: AbilityCostKind.price,
          price: 200,
        ),
        AgentAbilityInfo(
          slot: AbilitySlot.c,
          name: 'RELÂMPAGO',
          icon: 'flash',
          cost: AbilityCostKind.price,
          price: 500,
        ),
        AgentAbilityInfo(
          slot: AbilitySlot.x,
          name: 'CURTO CIRCUITO',
          icon: 'ult',
          cost: AbilityCostKind.ultimate,
        ),
      ],
    ),
    AgentKind.aurora: AgentProfile(
      kind: AgentKind.aurora,
      number: '02',
      role: AgentRole.support,
      abilities: [
        AgentAbilityInfo(
          slot: AbilitySlot.q,
          name: 'PULSO REVELADOR',
          icon: 'pulse',
          cost: AbilityCostKind.signature,
          cooldown: 20,
        ),
        AgentAbilityInfo(
          slot: AbilitySlot.e,
          name: 'CAMPO DE CURA',
          icon: 'heal',
          cost: AbilityCostKind.price,
          price: 200,
          uses: 2,
        ),
        AgentAbilityInfo(
          slot: AbilitySlot.c,
          name: 'DOSE RÁPIDA',
          icon: 'dose',
          cost: AbilityCostKind.price,
          price: 500,
        ),
        AgentAbilityInfo(
          slot: AbilitySlot.x,
          name: 'BENEVOLÊNCIA',
          icon: 'revive',
          cost: AbilityCostKind.ultimate,
        ),
      ],
    ),
    AgentKind.nevoa: AgentProfile(
      kind: AgentKind.nevoa,
      number: '03',
      role: AgentRole.specialist,
      abilities: [
        AgentAbilityInfo(
          slot: AbilitySlot.q,
          name: 'CORTINA GÉLIDA',
          icon: 'smoke',
          cost: AbilityCostKind.signature,
          charges: 3,
        ),
        AgentAbilityInfo(
          slot: AbilitySlot.e,
          name: 'FRENTE FRIA',
          icon: 'front',
          cost: AbilityCostKind.price,
          price: 200,
        ),
        AgentAbilityInfo(
          slot: AbilitySlot.c,
          name: 'GEADA',
          icon: 'pit',
          cost: AbilityCostKind.price,
          price: 500,
        ),
        AgentAbilityInfo(
          slot: AbilitySlot.x,
          name: 'NEVASCA',
          icon: 'storm',
          cost: AbilityCostKind.ultimate,
        ),
      ],
    ),
    AgentKind.ferrolho: AgentProfile(
      kind: AgentKind.ferrolho,
      number: '04',
      role: AgentRole.operator,
      abilities: [
        AgentAbilityInfo(
          slot: AbilitySlot.q,
          name: 'TRABUCO',
          icon: 'cannon',
          cost: AbilityCostKind.signature,
        ),
        AgentAbilityInfo(
          slot: AbilitySlot.e,
          name: 'CALAFETAR',
          icon: 'wall2',
          cost: AbilityCostKind.price,
          price: 200,
        ),
        AgentAbilityInfo(
          slot: AbilitySlot.c,
          name: 'MINA TECTÔNICA',
          icon: 'mine',
          cost: AbilityCostKind.price,
          price: 500,
        ),
        AgentAbilityInfo(
          slot: AbilitySlot.x,
          name: 'PACIFICADOR',
          icon: 'seal',
          cost: AbilityCostKind.ultimate,
        ),
      ],
    ),
    AgentKind.arpao: AgentProfile(
      kind: AgentKind.arpao,
      number: '05',
      role: AgentRole.assassin,
      abilities: [
        AgentAbilityInfo(
          slot: AbilitySlot.q,
          name: 'RESSACA',
          icon: 'tide',
          cost: AbilityCostKind.signature,
          cooldown: 20,
        ),
        AgentAbilityInfo(
          slot: AbilitySlot.e,
          name: 'HIDROCANHÃO',
          icon: 'drop',
          cost: AbilityCostKind.price,
          price: 200,
        ),
        AgentAbilityInfo(
          slot: AbilitySlot.c,
          name: 'MERGULHO',
          icon: 'dive',
          cost: AbilityCostKind.price,
          price: 500,
        ),
        AgentAbilityInfo(
          slot: AbilitySlot.x,
          name: 'CLONE DE ÁGUA',
          icon: 'clone',
          cost: AbilityCostKind.ultimate,
        ),
      ],
    ),
    AgentKind.vex: AgentProfile(
      kind: AgentKind.vex,
      number: '06',
      role: AgentRole.support,
      abilities: [
        AgentAbilityInfo(
          slot: AbilitySlot.q,
          name: 'DRONE LIBÉLULA',
          icon: 'dragonfly',
          cost: AbilityCostKind.signature,
          cooldown: 30,
        ),
        AgentAbilityInfo(
          slot: AbilitySlot.e,
          name: 'PÁSSARO INIBIDOR',
          icon: 'inhibitor',
          cost: AbilityCostKind.price,
          price: 200,
        ),
        AgentAbilityInfo(
          slot: AbilitySlot.c,
          name: 'URSA MENOR',
          icon: 'bear',
          cost: AbilityCostKind.price,
          price: 500,
        ),
        AgentAbilityInfo(
          slot: AbilitySlot.x,
          name: 'URSA MAIOR',
          icon: 'bigbear',
          cost: AbilityCostKind.ultimate,
        ),
      ],
    ),
    AgentKind.rebites: AgentProfile(
      kind: AgentKind.rebites,
      number: '07',
      role: AgentRole.specialist,
      abilities: [
        AgentAbilityInfo(
          slot: AbilitySlot.q,
          name: 'BURACO DE MINHOCA',
          icon: 'tunnel',
          cost: AbilityCostKind.signature,
          cooldown: 40,
        ),
        AgentAbilityInfo(
          slot: AbilitySlot.e,
          name: 'MARTELETE',
          icon: 'quake',
          cost: AbilityCostKind.price,
          price: 200,
        ),
        AgentAbilityInfo(
          slot: AbilitySlot.c,
          name: 'CAIXÃO DE CIMENTO',
          icon: 'cement',
          cost: AbilityCostKind.price,
          price: 500,
        ),
        AgentAbilityInfo(
          slot: AbilitySlot.x,
          name: 'SUMIDOURO',
          icon: 'sinkhole',
          cost: AbilityCostKind.ultimate,
        ),
      ],
    ),
    // Por enquanto só a ultimate (como a do Yoru); Q, E e C chegam depois.
    AgentKind.xereta: AgentProfile(
      kind: AgentKind.xereta,
      number: '08',
      role: AgentRole.assassin,
      abilities: [
        AgentAbilityInfo(
          slot: AbilitySlot.q,
          name: 'EM BREVE',
          icon: 'soon',
          cost: AbilityCostKind.soon,
        ),
        AgentAbilityInfo(
          slot: AbilitySlot.e,
          name: 'EM BREVE',
          icon: 'soon',
          cost: AbilityCostKind.soon,
        ),
        AgentAbilityInfo(
          slot: AbilitySlot.c,
          name: 'EM BREVE',
          icon: 'soon',
          cost: AbilityCostKind.soon,
        ),
        AgentAbilityInfo(
          slot: AbilitySlot.x,
          name: 'PASSO FANTASMA',
          icon: 'phase',
          cost: AbilityCostKind.ultimate,
        ),
      ],
    ),
  };
}
