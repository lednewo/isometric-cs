# Exemplo: Feature Completa com API REST

Cenário: listagem, criação e exclusão de produtos consumindo uma API externa.

**Referências**: `domain.md`, `data.md`, `view-model.md`, `view.md`, `di.md`, `navigation.md`, `testing.md`

O que este exemplo demonstra além das camadas:

- status HTTP de erro vira `AppException` tipada, venha como resposta ou como exceção do Dio;
- falha ao **carregar** mostra erro com botão de tentar de novo;
- falha ao **criar/excluir** mantém a lista na tela e avisa por SnackBar;
- o Cubit não emite depois de fechado (`isClosed`).

---

## Estrutura de Arquivos

```
lib/
├── domain/
│   ├── entities/product_entity.dart
│   └── interfaces/product_repository.dart
├── data/
│   ├── models/product_model.dart
│   ├── datasources/product_remote_datasource.dart
│   └── repositories/product_repository_impl.dart
└── presentation/products/
    ├── view/products_view.dart
    ├── view_model/products_cubit.dart
    ├── view_model/products_state.dart
    └── widgets/product_list_item.dart
```

`AppException` e `RepositoryErrorMapper` (em `lib/config/error/`) são criados uma única vez por projeto —
definição completa em `references/data.md`.

---

## 1. Entity (Domain)

```dart
// lib/domain/entities/product_entity.dart
import 'package:flutter/foundation.dart';

@immutable
class ProductEntity {
  const ProductEntity({
    required this.id,
    required this.name,
    required this.price,
    required this.imageUrl,
  });

  final String id;
  final String name;
  final double price;
  final String imageUrl;

  ProductEntity copyWith({
    String? id,
    String? name,
    double? price,
    String? imageUrl,
  }) {
    return ProductEntity(
      id: id ?? this.id,
      name: name ?? this.name,
      price: price ?? this.price,
      imageUrl: imageUrl ?? this.imageUrl,
    );
  }

  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      other is ProductEntity &&
          id == other.id &&
          name == other.name &&
          price == other.price &&
          imageUrl == other.imageUrl;

  @override
  int get hashCode => Object.hash(id, name, price, imageUrl);

  @override
  String toString() => 'ProductEntity(id: $id, name: $name, price: $price)';
}
```

---

## 2. Repository Interface (Domain)

```dart
// lib/domain/interfaces/product_repository.dart
import 'package:isometric_cs/config/error/result_pattern.dart';
import 'package:isometric_cs/domain/entities/product_entity.dart';

abstract class ProductRepository {
  Future<Result<List<ProductEntity>>> getAll();
  Future<Result<ProductEntity>> create(ProductEntity product);
  Future<Result<void>> delete(String id);
}
```

---

## 3. Model (Data)

```dart
// lib/data/models/product_model.dart
import 'package:isometric_cs/config/error/app_exception.dart';
import 'package:isometric_cs/domain/entities/product_entity.dart';

class ProductModel extends ProductEntity {
  const ProductModel({
    required super.id,
    required super.name,
    required super.price,
    required super.imageUrl,
  });

  factory ProductModel.fromJson(Map<String, dynamic> json) {
    return switch (json) {
      {
        'id': final String id,
        'name': final String name,
        'price': final num price,
      } =>
        ProductModel(
          id: id,
          name: name,
          price: price.toDouble(),
          // opcional: fora do pattern, com default
          imageUrl: json['image_url'] as String? ?? '',
        ),
      _ => throw const ResponseParsingException(
        'ProductModel: campos obrigatórios ausentes ou inválidos',
      ),
    };
  }

  factory ProductModel.fromEntity(ProductEntity entity) {
    return ProductModel(
      id: entity.id,
      name: entity.name,
      price: entity.price,
      imageUrl: entity.imageUrl,
    );
  }

  Map<String, dynamic> toJson() {
    return {'id': id, 'name': name, 'price': price, 'image_url': imageUrl};
  }

  @override
  ProductModel copyWith({
    String? id,
    String? name,
    double? price,
    String? imageUrl,
  }) {
    return ProductModel(
      id: id ?? this.id,
      name: name ?? this.name,
      price: price ?? this.price,
      imageUrl: imageUrl ?? this.imageUrl,
    );
  }
}
```

---

## 4. DataSource (Data)

```dart
// lib/data/datasources/product_remote_datasource.dart
import 'package:isometric_cs/common/services/http/http_service.dart';

class ProductRemoteDataSource {
  const ProductRemoteDataSource(this._httpService);

  final HttpService _httpService;

  Future<HttpResponse> getAll() => _httpService.get('/products');

  Future<HttpResponse> create(Map<String, dynamic> data) =>
      _httpService.post('/products', data: data);

  Future<HttpResponse> delete(String id) =>
      _httpService.delete('/products/$id');
}
```

---

## 5. Repository Implementation (Data)

```dart
// lib/data/repositories/product_repository_impl.dart
import 'package:isometric_cs/config/error/repository_error_mapper.dart';
import 'package:isometric_cs/config/error/result_pattern.dart';
import 'package:isometric_cs/data/datasources/product_remote_datasource.dart';
import 'package:isometric_cs/data/models/product_model.dart';
import 'package:isometric_cs/domain/entities/product_entity.dart';
import 'package:isometric_cs/domain/interfaces/product_repository.dart';

class ProductRepositoryImpl
    with RepositoryErrorMapper
    implements ProductRepository {
  const ProductRepositoryImpl(this._dataSource);

  final ProductRemoteDataSource _dataSource;

  @override
  Future<Result<List<ProductEntity>>> getAll() async {
    try {
      final response = await _dataSource.getAll();
      ensureSuccess(response);
      final products = (response.data as List<dynamic>)
          .map((json) => ProductModel.fromJson(json as Map<String, dynamic>))
          .toList();
      return Result.ok(products);
    } on Object catch (error, stackTrace) {
      return Result.error(toAppException(error, stackTrace));
    }
  }

  @override
  Future<Result<ProductEntity>> create(ProductEntity product) async {
    try {
      final data = ProductModel.fromEntity(product).toJson();
      final response = await _dataSource.create(data);
      ensureSuccess(response);
      final model = ProductModel.fromJson(
        response.data as Map<String, dynamic>,
      );
      return Result.ok(model);
    } on Object catch (error, stackTrace) {
      return Result.error(toAppException(error, stackTrace));
    }
  }

  @override
  Future<Result<void>> delete(String id) async {
    try {
      final response = await _dataSource.delete(id);
      ensureSuccess(response);
      return Result.ok(null);
    } on Object catch (error, stackTrace) {
      return Result.error(toAppException(error, stackTrace));
    }
  }
}
```

> `ensureSuccess` e `toAppException` vêm do mixin `RepositoryErrorMapper`. Com o Dio, um `401` chega como
> `DioException.badResponse` no `catch` — o `toAppException` o converte em `UnauthorizedException` pela mesma
> tabela de status.

---

## 6. State

```dart
// lib/presentation/products/view_model/products_state.dart
import 'package:isometric_cs/domain/entities/product_entity.dart';
import 'package:flutter/foundation.dart';

@immutable
sealed class ProductsState {
  const ProductsState();

  @override
  String toString();
}

class ProductsInitial extends ProductsState {
  const ProductsInitial();

  @override
  String toString() => 'ProductsInitial';
}

class ProductsLoading extends ProductsState {
  const ProductsLoading();

  @override
  String toString() => 'ProductsLoading';
}

class ProductsLoaded extends ProductsState {
  const ProductsLoaded({
    required this.products,
    this.isMutating = false,
    this.failure,
  });

  final List<ProductEntity> products;

  /// create/delete em andamento — a lista continua na tela.
  final bool isMutating;

  /// Falha da última mutação. Aviso de uso único: a View mostra em SnackBar
  /// e a emissão seguinte já vem sem ele.
  final ProductsErrorKind? failure;

  @override
  String toString() =>
      'ProductsLoaded(products: ${products.length}, '
      'isMutating: $isMutating, failure: $failure)';
}

/// Falha ao carregar: não há conteúdo para mostrar, só erro + retry.
class ProductsError extends ProductsState {
  const ProductsError(this.kind, {this.error});

  /// Causa, não texto — o Cubit não tem context.l10n.
  final ProductsErrorKind kind;
  final Object? error;

  @override
  String toString() => 'ProductsError(kind: $kind, error: $error)';
}

enum ProductsErrorKind { load, create, delete, offline }
```

---

## 7. Cubit

```dart
// lib/presentation/products/view_model/products_cubit.dart
import 'package:isometric_cs/config/error/app_exception.dart';
import 'package:isometric_cs/domain/entities/product_entity.dart';
import 'package:isometric_cs/domain/interfaces/product_repository.dart';
import 'package:isometric_cs/presentation/products/view_model/products_state.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

class ProductsCubit extends Cubit<ProductsState> {
  ProductsCubit(this._repository) : super(const ProductsInitial());

  final ProductRepository _repository;

  Future<void> loadAll() async {
    emit(const ProductsLoading());
    await _reload();
  }

  Future<void> create(ProductEntity product) async {
    final current = state;
    if (current is! ProductsLoaded || current.isMutating) return;

    emit(ProductsLoaded(products: current.products, isMutating: true));
    final result = await _repository.create(product);
    if (isClosed) return;

    await result.whenAsync(
      ok: (_) => _reload(),
      error: (e) async => emit(
        ProductsLoaded(
          products: current.products,
          failure: _kindOf(e, ProductsErrorKind.create),
        ),
      ),
    );
  }

  Future<void> delete(String id) async {
    final current = state;
    if (current is! ProductsLoaded || current.isMutating) return;

    emit(ProductsLoaded(products: current.products, isMutating: true));
    final result = await _repository.delete(id);
    if (isClosed) return;

    await result.whenAsync(
      ok: (_) => _reload(),
      error: (e) async => emit(
        ProductsLoaded(
          products: current.products,
          failure: _kindOf(e, ProductsErrorKind.delete),
        ),
      ),
    );
  }

  /// Busca a lista sem emitir Loading — quem chama decide o que mostrar
  /// enquanto espera.
  Future<void> _reload() async {
    final result = await _repository.getAll();
    if (isClosed) return;

    result.when(
      ok: (products) => emit(ProductsLoaded(products: products)),
      error: (e) => emit(
        ProductsError(_kindOf(e, ProductsErrorKind.load), error: e),
      ),
    );
  }

  /// Sem rede vence a operação: a mensagem útil é "você está offline",
  /// não "falha ao excluir".
  ProductsErrorKind _kindOf(Exception error, ProductsErrorKind operation) =>
      error is NetworkException ? ProductsErrorKind.offline : operation;
}
```

---

## 8. Widget de Item

```dart
// lib/presentation/products/widgets/product_list_item.dart
import 'package:isometric_cs/domain/entities/product_entity.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:flutter/material.dart';

class ProductListItem extends StatelessWidget {
  const ProductListItem({
    required this.product,
    required this.onDelete,
    super.key,
  });

  final ProductEntity product;

  /// `null` desabilita o botão (ex.: outra exclusão em andamento).
  final VoidCallback? onDelete;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;

    return ListTile(
      title: Text(product.name),
      subtitle: Text(l10n.currencyLabel(product.price)),
      trailing: IconButton(
        icon: const Icon(Icons.delete),
        tooltip: l10n.deleteTooltip,
        onPressed: onDelete,
      ),
    );
  }
}
```

O preview deste widget está em `references/widget-preview.md`.

---

## 9. View

```dart
// lib/presentation/products/view/products_view.dart
import 'dart:async';

import 'package:isometric_cs/common/widgets/feedback/app_snackbar.dart';
import 'package:isometric_cs/config/inject/app_injector.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/products/view_model/products_cubit.dart';
import 'package:isometric_cs/presentation/products/view_model/products_state.dart';
import 'package:isometric_cs/presentation/products/widgets/product_list_item.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

class ProductsView extends StatefulWidget {
  const ProductsView({super.key});

  @override
  State<ProductsView> createState() => _ProductsViewState();
}

class _ProductsViewState extends State<ProductsView> {
  final ProductsCubit _cubit = AppInjector.inject.get<ProductsCubit>();

  @override
  void initState() {
    super.initState();
    unawaited(_cubit.loadAll());
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;

    return BlocProvider.value(
      value: _cubit,
      child: Scaffold(
        appBar: AppBar(title: Text(l10n.productsTitle)),
        body: SafeArea(
          top: false,
          child: BlocConsumer<ProductsCubit, ProductsState>(
            // Falha de mutação: aviso de uso único, não tela de erro.
            listenWhen: (previous, current) =>
                current is ProductsLoaded && current.failure != null,
            listener: (context, state) {
              if (state is! ProductsLoaded) return;
              final failure = state.failure;
              if (failure == null) return;
              AppSnackbar.showError(
                context,
                message: _errorText(l10n, failure),
              );
            },
            builder: (context, state) {
              if (state is ProductsLoading) {
                return const Center(child: CircularProgressIndicator());
              }
              if (state is ProductsError) {
                return Center(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(_errorText(l10n, state.kind)),
                      const SizedBox(height: 16),
                      FilledButton(
                        onPressed: _cubit.loadAll,
                        child: Text(l10n.retryButton),
                      ),
                    ],
                  ),
                );
              }
              if (state is ProductsLoaded) {
                if (state.products.isEmpty) {
                  return Center(child: Text(l10n.emptyProductsLabel));
                }
                return Column(
                  children: [
                    if (state.isMutating) const LinearProgressIndicator(),
                    Expanded(
                      child: ListView.builder(
                        itemCount: state.products.length,
                        itemBuilder: (context, index) {
                          final product = state.products[index];
                          return ProductListItem(
                            key: ValueKey(product.id),
                            product: product,
                            onDelete: state.isMutating
                                ? null
                                : () => _cubit.delete(product.id),
                          );
                        },
                      ),
                    ),
                  ],
                );
              }
              // ProductsInitial e estados futuros: branch padrão
              return const SizedBox.shrink();
            },
          ),
        ),
      ),
    );
  }

  /// Tradução da causa. Retorna String, não Widget — permitido na View.
  String _errorText(AppLocalizations l10n, ProductsErrorKind kind) =>
      switch (kind) {
        ProductsErrorKind.offline => l10n.errorOffline,
        ProductsErrorKind.load => l10n.errorLoadProducts,
        ProductsErrorKind.create => l10n.errorCreateProduct,
        ProductsErrorKind.delete => l10n.errorDeleteProduct,
      };

  @override
  void dispose() {
    unawaited(_cubit.close());
    super.dispose();
  }
}
```

---

## 10. DI

```dart
// lib/config/inject/app_injector.dart

// 4. DataSources — recebe HttpService
inject.registerLazySingleton<ProductRemoteDataSource>(
  () => ProductRemoteDataSource(inject()),
);

// 5. Repositories — registrado pela interface
inject.registerLazySingleton<ProductRepository>(
  () => ProductRepositoryImpl(inject()),
);

// 6. Cubits
inject.registerFactory<ProductsCubit>(
  () => ProductsCubit(inject()),
);
```

---

## 11. Rota

```dart
// lib/config/routes/app_routes.dart
static const String products = '/products';

// lib/config/routes/app_router.dart
GoRoute(
  path: AppRoutes.products,
  builder: (context, state) => const ProductsView(),
),
```

---

## 12. Chaves de l10n usadas

`productsTitle`, `emptyProductsLabel`, `retryButton`, `deleteTooltip`, `currencyLabel(value)`,
`errorOffline`, `errorLoadProducts`, `errorCreateProduct`, `errorDeleteProduct` — adicione em **todos** os
`.arb` e rode `flutter gen-l10n`.

---

## 13. Testes

Os testes desta feature — Cubit com fake tipado, RepositoryImpl pelos dois caminhos de erro e View com mock
via `AppInjector` — estão em `references/testing.md`.
