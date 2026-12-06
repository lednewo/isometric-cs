import 'package:flutter/foundation.dart';
import 'package:isometric_cs/domain/entities/agent_kind.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';

/// Fase do round na cena.
enum HudPhase {
  /// Fase de compra (parado no spawn, loja aberta).
  freeze('freeze'),
  live('live'),
  ended('ended');

  HudPhase(this.wireName);

  final String wireName;

  static HudPhase? fromWire(Object? value) {
    for (final phase in values) {
      if (phase.wireName == value) return phase;
    }
    return null;
  }
}

/// Tipo do objetivo do round; o texto vem do l10n.
enum HudObjectiveKind {
  training('training'),
  protect('protect'),
  bombPickup('bombPickup'),
  bombDropped('bombDropped'),
  attack('attack'),
  attackSupport('attackSupport'),
  defuse('defuse'),
  defense('defense');

  HudObjectiveKind(this.wireName);

  final String wireName;

  static HudObjectiveKind? fromWire(Object? value) {
    for (final kind in values) {
      if (kind.wireName == value) return kind;
    }
    return null;
  }
}

/// Estado do jogador mostrado no meio da tela (texto vem do l10n).
enum HudStatusKind {
  clone('clone'),
  detained('detained'),
  chilled('chilled'),
  blind('blind'),
  confused('confused'),
  slow('slow'),
  silenced('silenced');

  HudStatusKind(this.wireName);

  final String wireName;

  static HudStatusKind? fromWire(Object? value) {
    for (final kind in values) {
      if (kind.wireName == value) return kind;
    }
    return null;
  }
}

/// Ação de objetivo disponível para o jogador.
enum HudAction {
  plant('plant'),
  defuse('defuse');

  HudAction(this.wireName);

  final String wireName;

  static HudAction? fromWire(Object? value) {
    for (final action in values) {
      if (action.wireName == value) return action;
    }
    return null;
  }
}

@immutable
class HudObjective {
  const HudObjective({required this.kind, this.site, this.sites = const []});

  final HudObjectiveKind kind;

  /// Site do objetivo (`A`, `B`, `C`), quando há um.
  final String? site;

  /// Sites do mapa (objetivo da defesa).
  final List<String> sites;

  @override
  bool operator ==(Object other) =>
      other is HudObjective &&
      other.kind == kind &&
      other.site == site &&
      listEquals(other.sites, sites);

  @override
  int get hashCode => Object.hash(kind, site, Object.hashAll(sites));
}

@immutable
class HudStatus {
  const HudStatus({required this.kind, this.seconds});

  final HudStatusKind kind;

  /// Segundos que faltam, para os estados que contam.
  final int? seconds;

  @override
  bool operator ==(Object other) =>
      other is HudStatus && other.kind == kind && other.seconds == seconds;

  @override
  int get hashCode => Object.hash(kind, seconds);
}

/// Progresso de plantar ou desarmar (0 a 1).
@immutable
class HudProgress {
  const HudProgress({required this.action, required this.value});

  final HudAction action;
  final double value;

  @override
  bool operator ==(Object other) =>
      other is HudProgress && other.action == action && other.value == value;

  @override
  int get hashCode => Object.hash(action, value);
}

@immutable
class HudPlayer {
  const HudPlayer({
    required this.alive,
    required this.hp,
    required this.armor,
    required this.weapon,
    required this.weaponName,
    required this.ammo,
    required this.reserve,
    required this.reloading,
    required this.hasBomb,
    this.agent,
    this.spareWeapon,
    this.knife = false,
  });

  final bool alive;
  final AgentKind? agent;
  final int hp;
  final int armor;

  /// Id da arma (chave de `WEAPONS` no JS).
  final String weapon;

  /// Nome da arma (nome próprio, igual em todos os idiomas).
  final String weaponName;
  final int ammo;
  final int reserve;
  final bool reloading;
  final bool hasBomb;

  /// Nome da outra arma (guardada), ou null se só tem uma.
  final String? spareWeapon;

  /// Está com a faca na mão (no lugar da arma).
  final bool knife;

  @override
  bool operator ==(Object other) =>
      other is HudPlayer &&
      other.spareWeapon == spareWeapon &&
      other.knife == knife &&
      other.alive == alive &&
      other.agent == agent &&
      other.hp == hp &&
      other.armor == armor &&
      other.weapon == weapon &&
      other.weaponName == weaponName &&
      other.ammo == ammo &&
      other.reserve == reserve &&
      other.reloading == reloading &&
      other.hasBomb == hasBomb;

  @override
  int get hashCode => Object.hash(
    alive,
    agent,
    hp,
    armor,
    weapon,
    weaponName,
    ammo,
    reserve,
    reloading,
    hasBomb,
    spareWeapon,
    knife,
  );
}

/// Tecla da habilidade: Q (assinatura), E e C (compradas), X (ultimate).
enum AbilitySlot {
  q('q'),
  e('e'),
  c('c'),
  x('x');

  AbilitySlot(this.wireName);

  final String wireName;

  static AbilitySlot? fromWire(Object? value) {
    for (final slot in values) {
      if (slot.wireName == value) return slot;
    }
    return null;
  }
}

/// Uma habilidade na barra.
@immutable
class HudAbility {
  const HudAbility({
    required this.slot,
    required this.name,
    this.ability = '',
    this.ready = false,
    this.equipped = false,
    this.charges = 0,
    this.cooldown,
    this.kills = 0,
    this.needed = 5,
    this.active = false,
    this.beam = false,
  });

  final AbilitySlot slot;

  /// Id da habilidade no JS (`KITS`).
  final String ability;

  /// Nome (nome próprio, igual em todos os idiomas).
  final String name;

  /// Pode usar (tem carga; na ultimate: cheia ou ativa).
  final bool ready;

  /// Preparada: o próximo tiro usa.
  final bool equipped;

  /// Cargas (Q, E, C).
  final int charges;

  /// Assinatura gasta: segundos até voltar.
  final int? cooldown;

  /// Ultimate: abates que já tem e quantos precisa.
  final int kills;
  final int needed;

  /// Ultimate em uso (Curto Circuito) e com o raio na mão.
  final bool active;
  final bool beam;

  bool get isUltimate => slot == AbilitySlot.x;

  static HudAbility? fromWire(Object? json) {
    if (json is! Map) return null;
    final slot = AbilitySlot.fromWire(json['slot']);
    final name = json['name'];
    if (slot == null || name is! String) return null;
    int number(Object? v, int fallback) =>
        v is num && v.isFinite ? v.round() : fallback;
    final cooldown = json['cooldown'];
    return HudAbility(
      slot: slot,
      name: name,
      ability: json['ability'] is String ? json['ability'] as String : '',
      ready: json['ready'] == true,
      equipped: json['equipped'] == true,
      charges: number(json['charges'], 0),
      cooldown: cooldown is num && cooldown.isFinite ? cooldown.round() : null,
      kills: number(json['kills'], 0),
      needed: number(json['needed'], 5),
      active: json['active'] == true,
      beam: json['beam'] == true,
    );
  }

  @override
  bool operator ==(Object other) =>
      other is HudAbility &&
      other.slot == slot &&
      other.ability == ability &&
      other.name == name &&
      other.ready == ready &&
      other.equipped == equipped &&
      other.charges == charges &&
      other.cooldown == cooldown &&
      other.kills == kills &&
      other.needed == needed &&
      other.active == active &&
      other.beam == beam;

  @override
  int get hashCode => Object.hash(
    slot,
    ability,
    name,
    ready,
    equipped,
    charges,
    cooldown,
    kills,
    needed,
    active,
    beam,
  );
}

/// Barra de habilidades (Q, E, C, X).
@immutable
class HudAbilities {
  const HudAbilities({
    required this.slots,
    this.silenced = false,
    this.silencedLeft,
  });

  /// Silenciado: nenhuma habilidade acende.
  final bool silenced;

  /// Segundos até as habilidades destrancarem (Pássaro Inibidor).
  final int? silencedLeft;
  final List<HudAbility> slots;

  static HudAbilities? fromWire(Object? json) {
    if (json is! Map) return null;
    final slots = [
      if (json['slots'] case final List<Object?> list)
        for (final s in list) ?HudAbility.fromWire(s),
    ];
    if (slots.isEmpty) return null;
    final left = json['silencedLeft'];
    return HudAbilities(
      slots: slots,
      silenced: json['silenced'] == true,
      silencedLeft: left is num && left.isFinite && left > 0
          ? left.ceil()
          : null,
    );
  }

  @override
  bool operator ==(Object other) =>
      other is HudAbilities &&
      other.silenced == silenced &&
      other.silencedLeft == silencedLeft &&
      listEquals(other.slots, slots);

  @override
  int get hashCode =>
      Object.hash(silenced, silencedLeft, Object.hashAll(slots));
}

/// Efeitos de tela do jogador.
@immutable
class HudEffects {
  const HudEffects({
    this.blind = 0,
    this.frost = false,
    this.shock = false,
    this.voltage = 0,
  });

  /// Clarão branco de cego (0 a 1).
  final double blind;

  /// Borda de gelo (Frente Fria, Geada, Nevasca).
  final bool frost;

  /// Borda de choque (Pacificador).
  final bool shock;

  /// Descarga do Curto Circuito que falta (0 a 1; 0 = sem ultimate ativa).
  final double voltage;

  @override
  bool operator ==(Object other) =>
      other is HudEffects &&
      other.blind == blind &&
      other.frost == frost &&
      other.shock == shock &&
      other.voltage == voltage;

  @override
  int get hashCode => Object.hash(blind, frost, shock, voltage);
}

/// Retrato do HUD do round mandado pela cena (`hudState`).
///
/// Só dados: os textos são montados no Flutter pelo l10n. O JS manda um
/// retrato novo quando algo muda, no máximo ~15 por segundo
/// (`assets/webview/presentation/match/hud/hud_state.js`).
@immutable
class HudState {
  const HudState({
    required this.training,
    required this.phase,
    required this.playerSide,
    required this.objective,
    this.timer,
    this.bombPlanted = false,
    this.aliveAttack = 0,
    this.aliveDefense = 0,
    this.player,
    this.credits = 0,
    this.creditsGain = 0,
    this.infiniteCredits = false,
    this.action,
    this.actionActive = false,
    this.progress,
    this.canDropBomb = false,
    this.walking = false,
    this.abilities,
    this.pickupWeapon,
    this.canShop = false,
    this.statuses = const [],
    this.equippedAbility,
    this.spectating,
    this.viewed,
    this.canSpectateNext = false,
    this.effects = const HudEffects(),
  });

  /// Lê o payload do JS; `null` se faltar o essencial. Campo desconhecido
  /// ou com tipo errado é ignorado (contrato tolerante).
  static HudState? fromWire(Object? json) {
    if (json is! Map) return null;
    final phase = HudPhase.fromWire(json['phase']);
    final side = TeamSide.fromWire(json['playerSide']);
    final objective = _objective(json['objective']);
    if (phase == null || side == null || objective == null) return null;
    final progress = json['progress'];
    final effects = json['effects'];
    return HudState(
      training: json['mode'] == 'training',
      phase: phase,
      playerSide: side,
      objective: objective,
      timer: _int(json['timer']),
      bombPlanted: json['bombPlanted'] == true,
      aliveAttack: _int(json['aliveAttack']) ?? 0,
      aliveDefense: _int(json['aliveDefense']) ?? 0,
      player: _player(json['player']),
      credits: _int(json['credits']) ?? 0,
      creditsGain: _int(json['creditsGain']) ?? 0,
      infiniteCredits: json['infiniteCredits'] == true,
      action: HudAction.fromWire(json['action']),
      actionActive: json['actionActive'] == true,
      progress: progress is Map ? _progress(progress) : null,
      canDropBomb: json['canDropBomb'] == true,
      walking: json['walking'] == true,
      abilities: HudAbilities.fromWire(json['abilities']),
      pickupWeapon: _string(json['pickupWeapon']),
      canShop: json['canShop'] == true,
      statuses: [
        if (json['statuses'] case final List<Object?> list)
          for (final s in list)
            if (s is Map)
              if (HudStatusKind.fromWire(s['kind']) case final kind?)
                HudStatus(kind: kind, seconds: _int(s['seconds'])),
      ],
      equippedAbility: _string(json['equippedAbility']),
      spectating: _string(json['spectating']),
      viewed: _player(json['viewed']),
      canSpectateNext: json['canSpectateNext'] == true,
      effects: effects is Map
          ? HudEffects(
              blind: _unit(effects['blind']),
              frost: effects['frost'] == true,
              shock: effects['shock'] == true,
              voltage: _unit(effects['voltage']),
            )
          : const HudEffects(),
    );
  }

  /// Estande de Treino (sem rounds, placar nem bomba).
  final bool training;
  final HudPhase phase;
  final TeamSide playerSide;
  final HudObjective objective;

  /// Segundos que faltam (fase de compra ou round); `null` com a bomba
  /// plantada (a contagem não aparece, só o bipe).
  final int? timer;
  final bool bombPlanted;
  final int aliveAttack;
  final int aliveDefense;
  final HudPlayer? player;
  final int credits;

  /// Quanto entrou no round anterior (só na fase de compra).
  final int creditsGain;

  /// Desempate: dinheiro infinito.
  final bool infiniteCredits;
  final HudAction? action;

  /// O jogador está segurando o botão da ação.
  final bool actionActive;
  final HudProgress? progress;
  final bool canDropBomb;

  /// Andar sem som ligado (botão ANDAR).
  final bool walking;

  /// Barra de habilidades; `null` quando não aparece (morto, fim do round).
  final HudAbilities? abilities;

  /// Nome da arma no chão que dá para pegar.
  final String? pickupWeapon;
  final bool canShop;
  final List<HudStatus> statuses;

  /// Nome da habilidade preparada (nome próprio).
  final String? equippedAbility;

  /// Nome de quem a câmera segue com o jogador morto.
  final String? spectating;

  /// Morto assistindo um aliado: a vida, a arma e a munição dele (`null`
  /// vivo ou sem aliado vivo).
  final HudPlayer? viewed;

  /// Morto com mais de um aliado vivo: mostra o botão PRÓXIMO.
  final bool canSpectateNext;
  final HudEffects effects;

  /// De quem mostrar vida, colete e munição: o jogador vivo ou, morto, o
  /// aliado que ele está assistindo.
  HudPlayer? get shownPlayer =>
      (player?.alive ?? false) ? player : (viewed ?? player);

  static HudObjective? _objective(Object? json) {
    if (json is! Map) return null;
    final kind = HudObjectiveKind.fromWire(json['kind']);
    if (kind == null) return null;
    return HudObjective(
      kind: kind,
      site: _string(json['site']),
      sites: [
        if (json['sites'] case final List<Object?> list)
          for (final s in list)
            if (s is String) s,
      ],
    );
  }

  static HudPlayer? _player(Object? json) {
    if (json is! Map) return null;
    return HudPlayer(
      alive: json['alive'] == true,
      agent: AgentKind.fromWire(json['agent']),
      hp: _int(json['hp']) ?? 0,
      armor: _int(json['armor']) ?? 0,
      weapon: _string(json['weapon']) ?? '',
      weaponName: _string(json['weaponName']) ?? '',
      ammo: _int(json['ammo']) ?? 0,
      reserve: _int(json['reserve']) ?? 0,
      reloading: json['reloading'] == true,
      hasBomb: json['hasBomb'] == true,
      spareWeapon: _string(json['spareWeapon']),
      knife: json['knife'] == true,
    );
  }

  static HudProgress? _progress(Map<Object?, Object?> json) {
    final action = switch (json['kind']) {
      'planting' => HudAction.plant,
      'defusing' => HudAction.defuse,
      _ => null,
    };
    if (action == null) return null;
    return HudProgress(action: action, value: _unit(json['value']));
  }

  static int? _int(Object? v) => v is num && v.isFinite ? v.round() : null;

  static String? _string(Object? v) => v is String && v.isNotEmpty ? v : null;

  static double _unit(Object? v) =>
      v is num && v.isFinite ? v.toDouble().clamp(0, 1) : 0;

  @override
  bool operator ==(Object other) =>
      other is HudState &&
      other.training == training &&
      other.phase == phase &&
      other.playerSide == playerSide &&
      other.objective == objective &&
      other.timer == timer &&
      other.bombPlanted == bombPlanted &&
      other.aliveAttack == aliveAttack &&
      other.aliveDefense == aliveDefense &&
      other.player == player &&
      other.credits == credits &&
      other.creditsGain == creditsGain &&
      other.infiniteCredits == infiniteCredits &&
      other.action == action &&
      other.actionActive == actionActive &&
      other.progress == progress &&
      other.canDropBomb == canDropBomb &&
      other.walking == walking &&
      other.abilities == abilities &&
      other.pickupWeapon == pickupWeapon &&
      other.canShop == canShop &&
      listEquals(other.statuses, statuses) &&
      other.equippedAbility == equippedAbility &&
      other.spectating == spectating &&
      other.viewed == viewed &&
      other.canSpectateNext == canSpectateNext &&
      other.effects == effects;

  @override
  int get hashCode => Object.hashAll([
    training,
    phase,
    playerSide,
    objective,
    timer,
    bombPlanted,
    aliveAttack,
    aliveDefense,
    player,
    credits,
    creditsGain,
    infiniteCredits,
    action,
    actionActive,
    progress,
    canDropBomb,
    walking,
    abilities,
    pickupWeapon,
    canShop,
    Object.hashAll(statuses),
    equippedAbility,
    spectating,
    viewed,
    canSpectateNext,
    effects,
  ]);
}
