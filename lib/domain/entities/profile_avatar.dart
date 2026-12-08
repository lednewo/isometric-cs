import 'package:flutter/foundation.dart';

/// Grupo da foto de perfil (seção na tela de Configurações).
enum ProfileAvatarGroup { agents, weapons, abilities }

/// Foto de perfil: o rosto de um agente, uma arma ou uma habilidade
/// (Trabuco, Pássaro Inibidor, Ursa Menor). O [id] é o que fica guardado
/// (`agent:faisca`, `weapon:tempest`, `ability:turret`).
@immutable
class ProfileAvatar {
  const ProfileAvatar._(this.id, this.name, this.group, this.asset);

  final String id;

  /// Nome que aparece (próprio, igual em todos os idiomas).
  final String name;
  final ProfileAvatarGroup group;

  /// SVG em `assets/images/`.
  final String asset;

  /// Arma: a imagem é larga (encaixa na largura, centralizada).
  bool get wide => group == ProfileAvatarGroup.weapons;

  static const ProfileAvatar fallback = ProfileAvatar._(
    'agent:faisca',
    'Faísca',
    ProfileAvatarGroup.agents,
    'assets/images/agents/mini_faisca.svg',
  );

  static const List<ProfileAvatar> all = [
    fallback,
    ProfileAvatar._(
      'agent:aurora',
      'Aurora',
      ProfileAvatarGroup.agents,
      'assets/images/agents/mini_aurora.svg',
    ),
    ProfileAvatar._(
      'agent:nevoa',
      'Névoa',
      ProfileAvatarGroup.agents,
      'assets/images/agents/mini_nevoa.svg',
    ),
    ProfileAvatar._(
      'agent:ferrolho',
      'Ferrolho',
      ProfileAvatarGroup.agents,
      'assets/images/agents/mini_ferrolho.svg',
    ),
    ProfileAvatar._(
      'agent:arpao',
      'Arpão',
      ProfileAvatarGroup.agents,
      'assets/images/agents/mini_arpao.svg',
    ),
    ProfileAvatar._(
      'agent:vex',
      'Vex',
      ProfileAvatarGroup.agents,
      'assets/images/agents/mini_vex.svg',
    ),
    ProfileAvatar._(
      'agent:rebites',
      'Bedrock',
      ProfileAvatarGroup.agents,
      'assets/images/agents/mini_rebites.svg',
    ),
    ProfileAvatar._(
      'agent:xereta',
      'Xereta',
      ProfileAvatarGroup.agents,
      'assets/images/agents/mini_xereta.svg',
    ),
    ProfileAvatar._(
      'weapon:sparrow',
      'Sparrow',
      ProfileAvatarGroup.weapons,
      'assets/images/weapons/sparrow.svg',
    ),
    ProfileAvatar._(
      'weapon:wasp',
      'Hawk',
      ProfileAvatarGroup.weapons,
      'assets/images/weapons/wasp.svg',
    ),
    ProfileAvatar._(
      'weapon:deadeye',
      'Deadeye',
      ProfileAvatarGroup.weapons,
      'assets/images/weapons/deadeye.svg',
    ),
    ProfileAvatar._(
      'weapon:rattler',
      'Sunrise',
      ProfileAvatarGroup.weapons,
      'assets/images/weapons/rattler.svg',
    ),
    ProfileAvatar._(
      'weapon:hurricane',
      'Orchid',
      ProfileAvatarGroup.weapons,
      'assets/images/weapons/hurricane.svg',
    ),
    ProfileAvatar._(
      'weapon:mule',
      'Scorpion',
      ProfileAvatarGroup.weapons,
      'assets/images/weapons/mule.svg',
    ),
    ProfileAvatar._(
      'weapon:thunder',
      'Thunder',
      ProfileAvatarGroup.weapons,
      'assets/images/weapons/thunder.svg',
    ),
    ProfileAvatar._(
      'weapon:falcon',
      'Falcon',
      ProfileAvatarGroup.weapons,
      'assets/images/weapons/falcon.svg',
    ),
    ProfileAvatar._(
      'weapon:tempest',
      'Tempest',
      ProfileAvatarGroup.weapons,
      'assets/images/weapons/tempest.svg',
    ),
    ProfileAvatar._(
      'weapon:warden',
      'Hálux',
      ProfileAvatarGroup.weapons,
      'assets/images/weapons/warden.svg',
    ),
    ProfileAvatar._(
      'weapon:leviathan',
      'Leviathan',
      ProfileAvatarGroup.weapons,
      'assets/images/weapons/leviathan.svg',
    ),
    ProfileAvatar._(
      'ability:turret',
      'Trabuco',
      ProfileAvatarGroup.abilities,
      'assets/images/abilities/turret.svg',
    ),
    ProfileAvatar._(
      'ability:inhibitor',
      'Pássaro Inibidor',
      ProfileAvatarGroup.abilities,
      'assets/images/abilities/inhibitor.svg',
    ),
    ProfileAvatar._(
      'ability:bear',
      'Ursa Menor',
      ProfileAvatarGroup.abilities,
      'assets/images/abilities/bear.svg',
    ),
  ];

  /// A foto com esse [id]; desconhecido ou `null`: o Faísca.
  static ProfileAvatar of(String? id) =>
      all.firstWhere((a) => a.id == id, orElse: () => fallback);
}
