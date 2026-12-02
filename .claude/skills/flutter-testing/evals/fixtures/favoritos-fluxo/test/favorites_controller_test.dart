import 'package:favorites_fixture/favorites_controller.dart';
import 'package:favorites_fixture/favorites_repository.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fake_store.dart';

void main() {
  test('toggle marca e persiste o favorito', () async {
    final repository = FavoritesRepository(FakeStore());
    final controller = FavoritesController(repository);

    await controller.toggle('cafe');

    expect(controller.isFavorite('cafe'), isTrue);
    expect(await repository.load(), {'cafe'});
  });

  test('toggle duas vezes remove o favorito', () async {
    final repository = FavoritesRepository(FakeStore());
    final controller = FavoritesController(repository);

    await controller.toggle('cafe');
    await controller.toggle('cafe');

    expect(controller.isFavorite('cafe'), isFalse);
    expect(await repository.load(), isEmpty);
  });

  test('load restaura favoritos salvos', () async {
    final store = FakeStore();
    await FavoritesRepository(store).save({'filtro'});

    final controller = FavoritesController(FavoritesRepository(store));
    await controller.load();

    expect(controller.isFavorite('filtro'), isTrue);
  });
}
