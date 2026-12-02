import 'package:flutter/material.dart';

import '../favorites_controller.dart';
import '../favorites_repository.dart';
import '../product.dart';
import '../routes.dart';

class ProductListScreen extends StatelessWidget {
  const ProductListScreen({
    required this.products,
    required this.favorites,
    required this.repository,
    super.key,
  });

  final List<Product> products;
  final FavoritesController favorites;
  final FavoritesRepository repository;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Produtos')),
      body: ListenableBuilder(
        listenable: favorites,
        builder: (context, _) {
          if (products.isEmpty) {
            return const Center(child: Text('Nenhum produto disponível'));
          }
          return ListView.builder(
            itemCount: products.length,
            itemBuilder: (context, index) {
              final product = products[index];
              return ListTile(
                key: Key('product_${product.id}'),
                title: Text(product.name),
                trailing: favorites.isFavorite(product.id)
                    ? Icon(Icons.star, key: Key('favorite_star_${product.id}'))
                    : null,
                onTap: () => Navigator.of(context).push(buildProductDetailRoute(product, repository)),
              );
            },
          );
        },
      ),
    );
  }
}
