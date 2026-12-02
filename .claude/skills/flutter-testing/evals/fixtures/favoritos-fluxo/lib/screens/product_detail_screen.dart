import 'package:flutter/material.dart';

import '../favorites_controller.dart';
import '../product.dart';

class ProductDetailScreen extends StatelessWidget {
  const ProductDetailScreen({required this.product, required this.favorites, super.key});

  final Product product;
  final FavoritesController favorites;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(product.name)),
      body: Center(
        child: ListenableBuilder(
          listenable: favorites,
          builder: (context, _) {
            final isFavorite = favorites.isFavorite(product.id);
            return FilledButton(
              key: const Key('favorite_toggle'),
              onPressed: () => favorites.toggle(product.id),
              child: Text(isFavorite ? 'Remover dos favoritos' : 'Favoritar'),
            );
          },
        ),
      ),
    );
  }
}
