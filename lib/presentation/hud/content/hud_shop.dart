import 'package:isometric_cs/common/styles/game_colors.dart';
import 'package:isometric_cs/domain/entities/shop_state.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/hud/content/hud_panels.dart';
import 'package:material_ui/material_ui.dart';

/// Loja da fase de compra, por cima da cena. Toque num item compra (ou
/// vende, se comprou neste round); toque fora do painel ou no ✕ fecha.
/// Toque é `onTap` (não `pointerdown`): arrastar para rolar não compra.
class HudShopPanel extends StatelessWidget {
  const HudShopPanel({
    required this.shop,
    required this.onBuy,
    required this.onClose,
    super.key,
  });

  final ShopState shop;
  final ValueChanged<String> onBuy;
  final VoidCallback onClose;

  static const Color _border = Color(0xFF3A414C);

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final next = shop.nextMinimum;
    return GestureDetector(
      key: const Key('shop-scrim'),
      behavior: HitTestBehavior.opaque,
      onTap: onClose,
      child: ColoredBox(
        color: const Color(0xAA000000),
        child: SafeArea(
          // A margem fica fora do painel: tocar nela fecha.
          minimum: const EdgeInsets.all(8),
          child: Center(
            child: GestureDetector(
              // Toque dentro do painel não fecha.
              behavior: HitTestBehavior.opaque,
              onTap: () {},
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 920),
                child: Container(
                  key: const Key('shop-panel'),
                  padding: const EdgeInsets.fromLTRB(12, 8, 12, 8),
                  decoration: BoxDecoration(
                    color: const Color(0xF50E1116),
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: _border),
                  ),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Row(
                        spacing: 14,
                        children: [
                          Text(
                            l10n.hudShopTitle,
                            style: hudTextStyle(
                              16,
                            ).copyWith(letterSpacing: 3.8),
                          ),
                          Text(
                            '${l10n.hudCredits} '
                            '${shop.infinite ? '∞' : shop.credits ?? 0}',
                            style: hudTextStyle(14).copyWith(
                              color: GameColors.credits,
                              letterSpacing: 1.1,
                            ),
                          ),
                          const Spacer(),
                          Semantics(
                            button: true,
                            label: MaterialLocalizations.of(
                              context,
                            ).closeButtonLabel,
                            child: GestureDetector(
                              key: const Key('shop-close'),
                              onTap: onClose,
                              child: Container(
                                width: 34,
                                height: 34,
                                alignment: Alignment.center,
                                decoration: BoxDecoration(
                                  color: const Color(0xFF1A1E25),
                                  border: Border.all(color: _border),
                                ),
                                child: const Icon(
                                  Icons.close,
                                  size: 18,
                                  color: Colors.white,
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      Flexible(
                        child: SingleChildScrollView(
                          child: _Categories(shop: shop, onBuy: onBuy),
                        ),
                      ),
                      if (next != null)
                        Padding(
                          padding: const EdgeInsets.only(top: 6),
                          child: Text(
                            l10n.hudShopNextRound('$next'),
                            style: const TextStyle(
                              color: GameColors.credits,
                              fontSize: 12,
                              letterSpacing: 0.7,
                            ),
                          ),
                        ),
                      Padding(
                        padding: const EdgeInsets.only(top: 2),
                        child: Text(
                          l10n.hudShopHint,
                          textAlign: TextAlign.center,
                          style: const TextStyle(
                            color: Color(0xFF6E7886),
                            fontSize: 10,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// As categorias lado a lado: 7 colunas, ou 4 (em duas linhas) se o painel
/// for estreito.
class _Categories extends StatelessWidget {
  const _Categories({required this.shop, required this.onBuy});

  final ShopState shop;
  final ValueChanged<String> onBuy;

  static const double _gap = 8;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, constraints) {
      final columns = constraints.maxWidth >= 600 ? 7 : 4;
      final width = (constraints.maxWidth - _gap * (columns - 1)) / columns;
      return Wrap(
        spacing: _gap,
        runSpacing: 4,
        children: [
          for (final category in shop.categories)
            SizedBox(
              width: width,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Padding(
                    padding: const EdgeInsets.only(bottom: 4),
                    child: Text(
                      _title(context, category.kind),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: Color(0xFF9AA3AF),
                        fontSize: 10,
                        fontWeight: FontWeight.w600,
                        letterSpacing: 1.6,
                      ),
                    ),
                  ),
                  for (final item in category.items)
                    _ItemTile(item: item, onTap: () => onBuy(item.id)),
                ],
              ),
            ),
        ],
      );
    },
  );

  static String _title(BuildContext context, ShopCategoryKind kind) {
    final l10n = context.l10n;
    return switch (kind) {
      ShopCategoryKind.pistols => l10n.hudShopPistols,
      ShopCategoryKind.smgs => l10n.hudShopSmgs,
      ShopCategoryKind.rifles => l10n.hudShopRifles,
      ShopCategoryKind.shotguns => l10n.hudShopShotguns,
      ShopCategoryKind.snipers => l10n.hudShopSnipers,
      ShopCategoryKind.armor => l10n.hudShopArmor,
      ShopCategoryKind.abilities => l10n.hudShopAbilities,
    };
  }
}

class _ItemTile extends StatelessWidget {
  const _ItemTile({required this.item, required this.onTap});

  final ShopItem item;
  final VoidCallback onTap;

  static const Color _owned = Color(0xFF3FD0C9);

  /// Nome do item: nome próprio (arma, habilidade) ou colete pelo l10n.
  static String nameOf(BuildContext context, ShopItem item) {
    final l10n = context.l10n;
    return switch (item.kind) {
      ShopItemKind.armor =>
        '${item.id == 'heavyarmor' ? l10n.hudArmorHeavy : l10n.hudArmorLight}'
            ' +${item.armor}',
      _ => item.name ?? item.id,
    };
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final name = nameOf(context, item);
    final tag = item.owned
        ? l10n.hudShopOwned
        : item.price == 0
        ? l10n.hudShopFree
        : '${item.price}';
    final slot = item.slot;
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Semantics(
        button: true,
        selected: item.owned,
        enabled: !item.poor,
        label: '$name, $tag',
        excludeSemantics: true,
        child: GestureDetector(
          key: Key('shop-item-${item.id}'),
          behavior: HitTestBehavior.opaque,
          onTap: onTap,
          child: Opacity(
            opacity: item.poor ? 0.38 : 1,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
              decoration: BoxDecoration(
                color: item.owned
                    ? const Color(0xFF12272A)
                    : const Color(0xFF1A1E25),
                border: Border.all(
                  color: item.owned ? _owned : const Color(0xFF3A414C),
                ),
                borderRadius: BorderRadius.circular(6),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  SizedBox(
                    height: 44,
                    child: Stack(
                      alignment: Alignment.center,
                      children: [
                        if (item.kind == ShopItemKind.ability)
                          HudAbilityIcon(id: item.ability, size: 42)
                        else
                          HudWeaponArt(id: item.id, height: 40),
                        if (slot != null)
                          Positioned(
                            right: 0,
                            top: 0,
                            child: Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 4,
                              ),
                              decoration: BoxDecoration(
                                color: const Color(0xFF0B0D10),
                                border: Border.all(color: _owned),
                                borderRadius: BorderRadius.circular(3),
                              ),
                              child: Text(
                                slot.wireName.toUpperCase(),
                                style: const TextStyle(
                                  color: _owned,
                                  fontSize: 10,
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    name.toUpperCase(),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 11,
                      fontWeight: FontWeight.w700,
                      letterSpacing: 0.7,
                    ),
                  ),
                  Text(
                    tag,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: item.owned
                        ? const TextStyle(
                            color: _owned,
                            fontSize: 10,
                            fontWeight: FontWeight.w700,
                            letterSpacing: 1.2,
                          )
                        : const TextStyle(
                            color: Color(0xFFF26A21),
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                          ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
