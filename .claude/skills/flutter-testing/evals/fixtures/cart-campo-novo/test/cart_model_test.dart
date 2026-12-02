import 'package:cart_fixture/cart_model.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('soma preço vezes quantidade de cada item', () {
    const cart = CartModel(items: [
      CartItem(sku: 'cafe', priceCents: 1890, quantity: 2),
      CartItem(sku: 'filtro', priceCents: 500, quantity: 1),
    ]);
    expect(cart.totalCents, 4280);
  });

  test('carrinho vazio totaliza zero', () {
    expect(const CartModel(items: []).totalCents, 0);
  });
}
