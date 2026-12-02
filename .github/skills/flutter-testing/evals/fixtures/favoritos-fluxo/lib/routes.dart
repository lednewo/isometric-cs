import 'package:flutter/material.dart';

import 'favorites_controller.dart';
import 'favorites_repository.dart';
import 'product.dart';
import 'screens/product_detail_screen.dart';

Route<void> buildProductDetailRoute(Product product, FavoritesRepository repository) {
  return MaterialPageRoute<void>(
    builder: (_) => ProductDetailScreen(
      product: product,
      favorites: FavoritesController(repository)..load(),
    ),
  );
}
