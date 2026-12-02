import 'package:flutter/foundation.dart';

import 'favorites_repository.dart';

class FavoritesController extends ChangeNotifier {
  FavoritesController(this._repository);

  final FavoritesRepository _repository;

  Set<String> _ids = {};

  bool isFavorite(String id) => _ids.contains(id);

  Future<void> load() async {
    _ids = await _repository.load();
    notifyListeners();
  }

  Future<void> toggle(String id) async {
    final next = {..._ids};
    if (!next.remove(id)) next.add(id);
    _ids = next;
    notifyListeners();
    await _repository.save(next);
  }
}
