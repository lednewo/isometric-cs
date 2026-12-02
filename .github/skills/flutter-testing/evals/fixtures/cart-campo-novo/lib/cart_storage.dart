import 'dart:convert';

import 'cart_model.dart';
import 'key_value_store.dart';

class CartStorage {
  CartStorage(this._store);

  static const _key = 'cart';

  final KeyValueStore _store;

  Future<CartModel> load() async {
    final raw = await _store.read(_key);
    if (raw == null) return const CartModel(items: []);
    return CartModel.fromJson(jsonDecode(raw) as Map<String, dynamic>);
  }

  Future<void> save(CartModel cart) => _store.write(_key, jsonEncode(cart.toJson()));
}
