import 'dart:math' as math;

import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/hud/content/hud_scoreboard.dart';
import 'package:isometric_cs/presentation/hud/content/hud_shop.dart';
import 'package:isometric_cs/presentation/hud/view_model/hud_cubit.dart';
import 'package:isometric_cs/presentation/hud/view_model/hud_view_state.dart';
import 'package:material_ui/material_ui.dart';

/// Botões do placar e da loja (no topo, à direita) e os dois painéis.
///
/// A loja abre sozinha na fase de compra (a cena manda `hudEvent shop`) e
/// some quando não dá mais para comprar. Abrir um painel fecha o outro.
/// Sem painel aberto, só os botões pegam toques (o resto vai à cena).
class RoundMenus extends StatelessWidget {
  const RoundMenus({
    required this.cubit,
    required this.onBuy,
    this.rightInset = 0,
    super.key,
  });

  final HudCubit cubit;

  /// Compra/venda de um item (id do arsenal ou `ab_e`/`ab_c`).
  final ValueChanged<String> onBuy;

  /// Espaço já ocupado no canto de cima à direita (botão de pausa).
  final double rightInset;

  @override
  Widget build(BuildContext context) {
    return BlocBuilder<HudCubit, HudViewState>(
      bloc: cubit,
      buildWhen: (a, b) => _menus(a) != _menus(b),
      builder: (context, view) {
        final hud = view.hud;
        final player = hud?.player;
        if (hud == null || player == null) return const SizedBox.shrink();
        final l10n = context.l10n;
        final pad = MediaQuery.paddingOf(context);
        final top = math.max<double>(8, pad.top);
        var right = math.max<double>(10, pad.right) + rightInset;
        final shop = view.shop;
        final score = view.score;
        final buttons = <Widget>[];
        if (!hud.training) {
          buttons.add(
            Positioned(
              top: top,
              right: right,
              child: _MenuButton(
                key: const Key('btn-score'),
                label: l10n.hudScoreButton,
                active: view.showScore,
                onTap: () => cubit.setScoreboard(open: !view.scoreOpen),
                child: const Icon(
                  Icons.leaderboard,
                  size: 22,
                  color: Colors.white,
                ),
              ),
            ),
          );
          right += 54;
        }
        if (hud.canShop && shop != null) {
          buttons.add(
            Positioned(
              top: top,
              right: right,
              child: _MenuButton(
                key: const Key('btn-shop'),
                label: l10n.hudShopButton,
                active: view.showShop,
                shop: true,
                onTap: cubit.toggleShop,
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  spacing: 6,
                  children: [
                    const Icon(
                      Icons.shopping_cart,
                      size: 18,
                      color: Colors.white,
                    ),
                    Text(
                      l10n.hudShopTitle,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 1.7,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          );
        }
        return Stack(
          children: [
            ...buttons,
            if (view.showShop && shop != null)
              Positioned.fill(
                child: HudShopPanel(
                  shop: shop,
                  onBuy: onBuy,
                  onClose: cubit.toggleShop,
                ),
              )
            else if (view.showScore && score != null)
              Positioned.fill(
                child: HudScoreboard(
                  score: score,
                  onClose: () => cubit.setScoreboard(open: false),
                ),
              ),
          ],
        );
      },
    );
  }

  /// O que muda esta camada (o resto do retrato não a redesenha).
  static Object? _menus(HudViewState v) => (
    v.hud?.player != null,
    v.hud?.training,
    v.hud?.canShop,
    v.shop,
    v.score,
    v.shopOpen,
    v.scoreOpen,
  );
}

class _MenuButton extends StatelessWidget {
  const _MenuButton({
    required this.label,
    required this.active,
    required this.onTap,
    required this.child,
    this.shop = false,
    super.key,
  });

  final String label;
  final bool active;
  final VoidCallback onTap;
  final Widget child;

  /// Botão da loja: laranja, com texto.
  final bool shop;

  @override
  Widget build(BuildContext context) {
    const orange = Color(0xFFF26A21);
    return Semantics(
      button: true,
      label: label,
      selected: active,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: onTap,
        child: Container(
          height: 44,
          width: shop ? null : 44,
          padding: shop ? const EdgeInsets.symmetric(horizontal: 14) : null,
          alignment: shop ? null : Alignment.center,
          decoration: BoxDecoration(
            color: shop
                ? (active ? orange : const Color(0xCCF26A21))
                : (active ? const Color(0xCCF26A21) : const Color(0x88000000)),
            borderRadius: BorderRadius.circular(10),
            border: Border.all(
              color: shop || active ? orange : const Color(0x44FFFFFF),
            ),
          ),
          child: shop ? Center(widthFactor: 1, child: child) : child,
        ),
      ),
    );
  }
}
