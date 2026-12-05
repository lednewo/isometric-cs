import 'package:flutter/foundation.dart';
import 'package:isometric_cs/domain/entities/hud_state.dart';

/// Categoria da loja, na ordem em que aparece.
enum ShopCategoryKind {
  pistols('pistols'),
  smgs('smgs'),
  rifles('rifles'),
  shotguns('shotguns'),
  snipers('snipers'),
  armor('armor'),
  abilities('abilities');

  ShopCategoryKind(this.wireName);

  final String wireName;

  static ShopCategoryKind? fromWire(Object? value) {
    for (final kind in values) {
      if (kind.wireName == value) return kind;
    }
    return null;
  }
}

enum ShopItemKind {
  weapon('weapon'),
  armor('armor'),
  ability('ability');

  ShopItemKind(this.wireName);

  final String wireName;

  static ShopItemKind? fromWire(Object? value) {
    for (final kind in values) {
      if (kind.wireName == value) return kind;
    }
    return null;
  }
}

/// Um item da loja. [id] é o id do arsenal no JS (`WEAPONS`, `ARMORS`) ou
/// `ab_e`/`ab_c` (habilidade comprada); é o que vai no comando `buy`.
@immutable
class ShopItem {
  const ShopItem({
    required this.id,
    required this.kind,
    required this.price,
    this.name,
    this.armor = 0,
    this.slot,
    this.ability,
    this.owned = false,
    this.poor = false,
  });

  final String id;
  final ShopItemKind kind;

  /// Preço cheio (no desempate nada custa, mas o preço aparece igual).
  final int price;

  /// Nome próprio (armas e habilidades); coletes usam o l10n.
  final String? name;

  /// Proteção do colete.
  final int armor;

  /// Tecla da habilidade comprada.
  final AbilitySlot? slot;

  /// Id da habilidade (ícone em `assets/images/abilities/<id>.svg`).
  final String? ability;

  /// Já está com o jogador (tocar de novo vende o que foi comprado no round).
  final bool owned;

  /// Sem créditos para comprar.
  final bool poor;

  static final RegExp _safeId = RegExp(r'^[a-z]{1,24}$');

  static ShopItem? fromWire(Object? json) {
    if (json is! Map) return null;
    final id = json['id'];
    final kind = ShopItemKind.fromWire(json['kind']);
    final price = json['price'];
    if (id is! String || kind == null || price is! num || !price.isFinite) {
      return null;
    }
    final name = json['name'];
    final armor = json['value'];
    final ability = json['ability'];
    return ShopItem(
      id: id,
      kind: kind,
      price: price.round(),
      name: name is String ? name : null,
      armor: armor is num && armor.isFinite ? armor.round() : 0,
      slot: AbilitySlot.fromWire(json['slot']),
      ability: ability is String && _safeId.hasMatch(ability) ? ability : null,
      owned: json['owned'] == true,
      poor: json['poor'] == true,
    );
  }

  @override
  bool operator ==(Object other) =>
      other is ShopItem &&
      other.id == id &&
      other.kind == kind &&
      other.price == price &&
      other.name == name &&
      other.armor == armor &&
      other.slot == slot &&
      other.ability == ability &&
      other.owned == owned &&
      other.poor == poor;

  @override
  int get hashCode =>
      Object.hash(id, kind, price, name, armor, slot, ability, owned, poor);
}

@immutable
class ShopCategory {
  const ShopCategory({required this.kind, required this.items});

  final ShopCategoryKind kind;
  final List<ShopItem> items;

  @override
  bool operator ==(Object other) =>
      other is ShopCategory &&
      other.kind == kind &&
      listEquals(other.items, items);

  @override
  int get hashCode => Object.hash(kind, Object.hashAll(items));
}

/// A loja agora (mensagem `shopState`). A cena manda `null` quando o
/// jogador não pode comprar (fora da fase de compra ou morto).
@immutable
class ShopState {
  const ShopState({
    required this.categories,
    this.credits,
    this.infinite = false,
    this.nextMinimum,
  });

  /// `null` com créditos infinitos (desempate).
  final int? credits;
  final bool infinite;

  /// Créditos mínimos no próximo round (se perder); `null` no desempate.
  final int? nextMinimum;
  final List<ShopCategory> categories;

  /// `null` para retrato inválido ou sem loja.
  static ShopState? fromWire(Object? json) {
    if (json is! Map) return null;
    final list = json['categories'];
    if (list is! List) return null;
    final categories = <ShopCategory>[];
    for (final c in list) {
      if (c is! Map) continue;
      final kind = ShopCategoryKind.fromWire(c['cat']);
      final items = c['items'];
      if (kind == null || items is! List) continue;
      categories.add(
        ShopCategory(
          kind: kind,
          items: [
            for (final i in items)
              if (ShopItem.fromWire(i) case final ShopItem item) item,
          ],
        ),
      );
    }
    final credits = json['credits'];
    final next = json['nextMinimum'];
    return ShopState(
      categories: categories,
      credits: credits is num && credits.isFinite ? credits.round() : null,
      infinite: json['infinite'] == true,
      nextMinimum: next is num && next.isFinite ? next.round() : null,
    );
  }

  @override
  bool operator ==(Object other) =>
      other is ShopState &&
      other.credits == credits &&
      other.infinite == infinite &&
      other.nextMinimum == nextMinimum &&
      listEquals(other.categories, categories);

  @override
  int get hashCode =>
      Object.hash(credits, infinite, nextMinimum, Object.hashAll(categories));
}
