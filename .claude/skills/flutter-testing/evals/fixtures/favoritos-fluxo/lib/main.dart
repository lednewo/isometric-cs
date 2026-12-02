import 'package:flutter/material.dart';

import 'app.dart';
import 'key_value_store.dart';
import 'product.dart';

class _MemoryStore implements KeyValueStore {
  final _values = <String, String>{};

  @override
  Future<String?> read(String key) async => _values[key];

  @override
  Future<void> write(String key, String value) async => _values[key] = value;
}

void main() {
  runApp(App(
    store: _MemoryStore(),
    products: const [
      Product(id: 'cafe', name: 'Café especial'),
      Product(id: 'filtro', name: 'Filtro de papel'),
    ],
  ));
}
