import 'package:flutter/material.dart';

import 'favorites_controller.dart';
import 'favorites_repository.dart';
import 'key_value_store.dart';
import 'product.dart';
import 'screens/product_list_screen.dart';

class App extends StatefulWidget {
  const App({required this.store, required this.products, super.key});

  final KeyValueStore store;
  final List<Product> products;

  @override
  State<App> createState() => _AppState();
}

class _AppState extends State<App> {
  late final FavoritesRepository _repository = FavoritesRepository(widget.store);
  late final FavoritesController _favorites = FavoritesController(_repository);

  @override
  void initState() {
    super.initState();
    _favorites.load();
  }

  @override
  void dispose() {
    _favorites.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      home: ProductListScreen(
        products: widget.products,
        favorites: _favorites,
        repository: _repository,
      ),
    );
  }
}
