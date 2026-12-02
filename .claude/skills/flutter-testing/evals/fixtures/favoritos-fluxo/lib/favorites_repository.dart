import 'dart:convert';

import 'key_value_store.dart';

class FavoritesRepository {
  FavoritesRepository(this._store);

  static const _key = 'favorites_v1';

  final KeyValueStore _store;

  Future<Set<String>> load() async {
    final raw = await _store.read(_key);
    if (raw == null) return {};
    return (jsonDecode(raw) as List<dynamic>).cast<String>().toSet();
  }

  Future<void> save(Set<String> ids) => _store.write(_key, jsonEncode(ids.toList()..sort()));
}
