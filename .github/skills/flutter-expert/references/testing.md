# Testing — padrões desta arquitetura

Este arquivo cobre **como testar as peças desta arquitetura**: Cubit com fake tipado, RepositoryImpl com fake
de DataSource e View com mock injetado pelo `AppInjector`. Estratégia de testes, pirâmide, golden,
integração, cobertura, análise estática e CI ficam na skill `flutter-testing` — leia-a quando a tarefa for
montar ou revisar a suíte, e não apenas testar uma feature.

## Leitura Rápida

- **Cubit**: `blocTest<Cubit, State>()` com um `FakeRepository` que devolve **falha tipada** — é o que permite verificar o `XErrorKind` de cada ramo.
- **RepositoryImpl**: `FakeDataSource` concreto que `implements` o DataSource real e devolve `HttpResponse`. Cubra o status de erro pelos **dois caminhos**: resposta com status e exceção do cliente.
- **View**: o mock entra pelo `AppInjector`, porque é de lá que a View resolve o Cubit. Stub de todo método chamado no `initState`.
- **Fakes antes de mocks**: fake para Repository e DataSource; `MockCubit` (do `bloc_test`) só em teste de View.
- **Assertions**: use a biblioteca que o projeto já usa — `expect` + matchers do `flutter_test` por padrão. Não introduza `package:checks` em um projeto que não o tem no `pubspec.yaml`.
- **Overflow**: verifique tela estreita **e** fonte ampliada; o default 800×600 do binding não pega nada.

---

## Estrutura

```
test/
├── presentation/
│   └── <feature>/
│       ├── <feature>_cubit_test.dart
│       ├── <feature>_view_test.dart
│       └── fakes/
│           └── fake_<feature>_repository.dart
└── data/
    └── <feature>/
        ├── <feature>_repository_impl_test.dart
        └── fakes/
            └── fake_<feature>_remote_datasource.dart
```

Se o projeto já espelha `lib/` de outra forma (`test/presentation/<feature>/view_model/...`), siga a do
projeto.

---

## Testando Cubits com blocTest

### FakeRepository com falha tipada

Um `bool shouldFail` só permite testar "deu erro". Com a falha tipada dá para verificar que o Cubit escolhe
a causa certa para cada tipo de `AppException`.

```dart
// test/presentation/products/fakes/fake_product_repository.dart
import 'package:isometric_cs/config/error/app_exception.dart';
import 'package:isometric_cs/config/error/result_pattern.dart';
import 'package:isometric_cs/domain/entities/product_entity.dart';
import 'package:isometric_cs/domain/interfaces/product_repository.dart';

class FakeProductRepository implements ProductRepository {
  /// Falha a ser devolvida; `null` = caminho feliz.
  AppException? failure;
  List<ProductEntity> products = const [
    ProductEntity(id: '1', name: 'Café', price: 10, imageUrl: ''),
  ];
  int deleteCallCount = 0;

  @override
  Future<Result<List<ProductEntity>>> getAll() async {
    final failure = this.failure;
    if (failure != null) return Result.error(failure);
    return Result.ok(products);
  }

  @override
  Future<Result<ProductEntity>> create(ProductEntity product) async {
    final failure = this.failure;
    if (failure != null) return Result.error(failure);
    products = [...products, product];
    return Result.ok(product);
  }

  @override
  Future<Result<void>> delete(String id) async {
    deleteCallCount++;
    final failure = this.failure;
    if (failure != null) return Result.error(failure);
    products = products.where((p) => p.id != id).toList();
    return Result.ok(null);
  }
}
```

### Testes do Cubit

```dart
// test/presentation/products/products_cubit_test.dart
import 'package:isometric_cs/config/error/app_exception.dart';
import 'package:isometric_cs/presentation/products/view_model/products_cubit.dart';
import 'package:isometric_cs/presentation/products/view_model/products_state.dart';
import 'package:bloc_test/bloc_test.dart';
import 'package:flutter_test/flutter_test.dart';

import 'fakes/fake_product_repository.dart';

void main() {
  late FakeProductRepository fakeRepository;

  setUp(() {
    fakeRepository = FakeProductRepository();
  });

  group('ProductsCubit', () {
    blocTest<ProductsCubit, ProductsState>(
      'loadAll_whenRepositorySucceeds_emitsLoadedWithProducts',
      build: () => ProductsCubit(fakeRepository),
      act: (cubit) => cubit.loadAll(),
      expect: () => [
        isA<ProductsLoading>(),
        isA<ProductsLoaded>().having((s) => s.products.length, 'length', 1),
      ],
    );

    blocTest<ProductsCubit, ProductsState>(
      'loadAll_whenOffline_emitsOfflineError',
      build: () => ProductsCubit(
        fakeRepository..failure = const NetworkException('sem rede'),
      ),
      act: (cubit) => cubit.loadAll(),
      expect: () => [
        isA<ProductsLoading>(),
        isA<ProductsError>().having(
          (s) => s.kind,
          'kind',
          ProductsErrorKind.offline,
        ),
      ],
    );

    // Mutação: a lista precisa continuar no estado, antes e depois da falha.
    blocTest<ProductsCubit, ProductsState>(
      'delete_whenServerFails_keepsListAndReportsFailure',
      build: () => ProductsCubit(fakeRepository),
      seed: () => ProductsLoaded(products: fakeRepository.products),
      act: (cubit) {
        fakeRepository.failure = const ServerException('500');
        return cubit.delete('1');
      },
      expect: () => [
        isA<ProductsLoaded>().having((s) => s.isMutating, 'isMutating', true),
        isA<ProductsLoaded>()
            .having((s) => s.products.length, 'length', 1)
            .having((s) => s.failure, 'failure', ProductsErrorKind.delete),
      ],
      verify: (_) => expect(fakeRepository.deleteCallCount, 1),
    );
  });
}
```

- `seed` coloca o Cubit em um estado de partida sem depender de outro método — use-o para testar mutações.
- `isA<X>().having(...)` verifica o campo que importa; `isA<X>()` sozinho aceita um `Loaded` com dados errados.
- States sem `==` são comparados por identidade: `expect: () => [const XLoading()]` funciona por ser `const`,
  mas `XLoaded(items: [...])` literal não casa com a instância emitida. Use `isA`/`having`.

---

## Testando RepositoryImpl

### FakeDataSource

O fake precisa devolver **o mesmo tipo do DataSource real** (`HttpResponse`), senão o RepositoryImpl — que
faz `response.data as Map` e `ensureSuccess(response)` — não compila contra ele. O `implements` não é
decorativo: é ele que faz o teste quebrar quando a assinatura do DataSource real muda.

```dart
// test/data/products/fakes/fake_product_remote_datasource.dart
import 'package:isometric_cs/common/services/http/http_service.dart';
import 'package:isometric_cs/data/datasources/product_remote_datasource.dart';

class FakeProductRemoteDataSource implements ProductRemoteDataSource {
  /// Exceção a lançar no lugar da resposta (ex.: `SocketException`,
  /// `DioException`); `null` = devolve [statusCode] + [data].
  Exception? error;
  int statusCode = 200;
  Object? data = const [
    {'id': '1', 'name': 'Café', 'price': 10},
  ];

  Future<HttpResponse> _respond() async {
    final error = this.error;
    if (error != null) throw error;
    return HttpResponse(statusCode: statusCode, data: data);
  }

  @override
  Future<HttpResponse> getAll() => _respond();

  @override
  Future<HttpResponse> create(Map<String, dynamic> data) => _respond();

  @override
  Future<HttpResponse> delete(String id) => _respond();
}
```

### Os cenários que importam

```dart
// test/data/products/product_repository_impl_test.dart
import 'dart:io';

import 'package:isometric_cs/config/error/app_exception.dart';
import 'package:isometric_cs/config/error/result_pattern.dart';
import 'package:isometric_cs/data/repositories/product_repository_impl.dart';
import 'package:isometric_cs/domain/entities/product_entity.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'fakes/fake_product_remote_datasource.dart';

void main() {
  late FakeProductRemoteDataSource fakeDataSource;
  late ProductRepositoryImpl repository;

  setUp(() {
    fakeDataSource = FakeProductRemoteDataSource();
    repository = ProductRepositoryImpl(fakeDataSource);
  });

  /// Extrai a falha de um Result sem cast solto no meio do teste.
  Exception errorOf(Result<Object?> result) => switch (result) {
    Error(:final error) => error,
    Ok() => fail('esperava Result.error, veio Result.ok'),
  };

  group('ProductRepositoryImpl.getAll', () {
    test('getAll_whenBodyIsValid_returnsProducts', () async {
      final result = await repository.getAll();

      expect(result.valueOrNull, hasLength(1));
      expect(result.valueOrNull?.first, isA<ProductEntity>());
    });

    // Caminho 1: o cliente devolve a resposta com status de erro.
    test('getAll_whenClientReturns500_returnsServerException', () async {
      fakeDataSource.statusCode = 500;

      final result = await repository.getAll();

      expect(errorOf(result), isA<ServerException>());
    });

    // Caminho 2: o cliente lança (comportamento padrão do Dio).
    test('getAll_whenDioThrows401_returnsUnauthorizedException', () async {
      final options = RequestOptions(path: '/products');
      fakeDataSource.error = DioException.badResponse(
        statusCode: 401,
        requestOptions: options,
        response: Response<dynamic>(requestOptions: options, statusCode: 401),
      );

      final result = await repository.getAll();

      expect(errorOf(result), isA<UnauthorizedException>());
    });

    test('getAll_whenBodyMissesId_returnsParsingException', () async {
      fakeDataSource.data = const [
        {'name': 'Café', 'price': 10}, // sem "id"
      ];

      final result = await repository.getAll();

      expect(errorOf(result), isA<ResponseParsingException>());
    });

    test('getAll_whenBodyIsNotAList_returnsParsingException', () async {
      fakeDataSource.data = '<html>gateway</html>';

      final result = await repository.getAll();

      expect(errorOf(result), isA<ResponseParsingException>());
    });

    test('getAll_whenSocketFails_returnsNetworkException', () async {
      fakeDataSource.error = const SocketException('network error');

      final result = await repository.getAll();

      expect(errorOf(result), isA<NetworkException>());
    });
  });
}
```

O teste do `401` lançado pelo Dio é o que protege a classificação por status: sem o mapeamento de
`badResponse` no `RepositoryErrorMapper`, ele falha devolvendo `UnknownException`.

---

## Testando Views

### O mock entra pelo AppInjector, não por um BlocProvider externo

A View resolve o próprio Cubit no service locator (`AppInjector.inject.get<ProductsCubit>()`) e cria o
`BlocProvider.value` dela mesma — ver `view.md`. Portanto:

```dart
// ❌ NÃO funciona: a View ignora este provider e vai ao GetIt,
//    que está vazio no teste → StateError antes do primeiro expect.
await tester.pumpWidget(
  MaterialApp(
    home: BlocProvider<ProductsCubit>.value(
      value: mockCubit,
      child: const ProductsView(),
    ),
  ),
);
```

Substitua o Cubit **no injector**, que é por onde a View realmente o obtém:

```dart
// test/presentation/products/products_view_test.dart
import 'package:isometric_cs/config/inject/app_injector.dart';
import 'package:isometric_cs/domain/entities/product_entity.dart';
import 'package:isometric_cs/presentation/products/view/products_view.dart';
import 'package:isometric_cs/presentation/products/view_model/products_cubit.dart';
import 'package:isometric_cs/presentation/products/view_model/products_state.dart';
import 'package:bloc_test/bloc_test.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';

class MockProductsCubit extends MockCubit<ProductsState>
    implements ProductsCubit {}

void main() {
  late MockProductsCubit mockCubit;

  const loaded = ProductsLoaded(
    products: [
      ProductEntity(id: '1', name: 'Café especial', price: 39.9, imageUrl: ''),
    ],
  );

  setUp(() {
    mockCubit = MockProductsCubit();

    // A View chama loadAll() no initState. Sem stub, o mocktail devolve null
    // onde se espera uma Future e o teste morre no primeiro pump.
    when(() => mockCubit.loadAll()).thenAnswer((_) async {});

    AppInjector.inject.registerFactory<ProductsCubit>(() => mockCubit);
  });

  tearDown(() async {
    await AppInjector.inject.reset();
  });

  Future<void> pumpView(
    WidgetTester tester,
    ProductsState state, {
    double textScale = 1.0,
  }) async {
    when(() => mockCubit.state).thenReturn(state);
    await tester.pumpWidget(
      MaterialApp(
        // Em projeto real, inclua aqui os localizationsDelegates e
        // supportedLocales do app — a View usa context.l10n.
        builder: (context, child) => MediaQuery.withClampedTextScaling(
          minScaleFactor: textScale,
          maxScaleFactor: textScale,
          child: child!,
        ),
        home: const ProductsView(),
      ),
    );
  }

  testWidgets('productsView_whenLoaded_showsProductName', (tester) async {
    await pumpView(tester, loaded);

    expect(find.text('Café especial'), findsOneWidget);
  });

  testWidgets('productsView_whenError_retryCallsLoadAll', (tester) async {
    await pumpView(tester, const ProductsError(ProductsErrorKind.offline));
    clearInteractions(mockCubit); // descarta a chamada do initState

    await tester.tap(find.byType(FilledButton));

    verify(() => mockCubit.loadAll()).called(1);
  });

  // Transição de estado: use whenListen em vez de trocar o retorno de `state`.
  testWidgets('productsView_whenMutationFails_showsSnackBarAndKeepsList', (
    tester,
  ) async {
    whenListen(
      mockCubit,
      Stream<ProductsState>.fromIterable([
        ProductsLoaded(
          products: loaded.products,
          failure: ProductsErrorKind.delete,
        ),
      ]),
      initialState: loaded,
    );

    await tester.pumpWidget(const MaterialApp(home: ProductsView()));
    await tester.pump(); // entrega o estado do stream ao listener

    expect(find.byType(SnackBar), findsOneWidget);
    expect(find.text('Café especial'), findsOneWidget);
  });

  // ⚠️ O binding de teste roda em 800×600 lógicos — tamanho em que quase nada
  //    estoura. Um único teste nesse default dá falsa segurança: verifique
  //    tela estreita E fonte ampliada.
  testWidgets('productsView_whenNarrowScreen_hasNoOverflow', (tester) async {
    tester.view.physicalSize = const Size(320, 568); // iPhone SE
    tester.view.devicePixelRatio = 1.0; // sem isso o default 3.0 vira 107×189
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await pumpView(tester, loaded);

    expect(tester.takeException(), isNull);
  });

  testWidgets('productsView_whenLargeTextScale_hasNoOverflow', (tester) async {
    await pumpView(tester, loaded, textScale: 2);

    expect(tester.takeException(), isNull);
  });
}
```

Pontos que quebram testes de View e não são óbvios:

- **Stub de todo método chamado no `initState`.** `MockCubit` cobre `state`, `stream` e `close`;
  qualquer método do seu Cubit precisa de `when(...)` explícito.
- **`reset()` do GetIt é assíncrono** — `await` no `tearDown`, senão o registro vaza para o próximo teste.
- **A View chama `close()` no `dispose`.** O `MockCubit` aceita, mas a instância não serve para outro teste —
  recrie no `setUp`.
- **Localização.** A View usa `context.l10n`; sem os delegates do app no `MaterialApp` do teste,
  `AppLocalizations.of(context)` falha. Extraia um helper de teste (`pumpApp`) que já os inclua.
- **Assertar texto traduzido** amarra o teste ao idioma. Prefira `find.byType`/`find.byKey`, ou carregue um
  locale fixo e compare com o valor do próprio `AppLocalizations`.

> Se preferir manter os testes de View independentes do GetIt, a alternativa é a View aceitar um
> Cubit opcional (`ProductsView({super.key, @visibleForTesting this.cubit})` com
> `late final ProductsCubit _cubit = widget.cubit ?? AppInjector.inject.get<ProductsCubit>()`). Escolha
> **um** dos dois padrões e aplique em todas as Views — o que não funciona é testar como se a View aceitasse
> injeção externa quando ela não aceita.

---

## Regras

1. **`blocTest` para Cubits** — a sequência de estados emitidos é o contrato; checar só `cubit.state` no fim esconde estados intermediários errados
2. **Fakes sobre mocks** — `MockCubit` do `bloc_test` somente em testes de View
3. **Arrange → Act → Assert** — Arrange no `setUp`/`build`/`seed`, Act no `act`/corpo do teste, Assert no `expect`/`verify`
4. **Naming**: `<método>_<cenário>_<resultado>` — ex.: `loadAll_whenOffline_emitsOfflineError` (se o projeto já usa frases descritivas, siga o projeto)
5. **Um comportamento por teste**
6. **Falha tipada no fake** — cada `XErrorKind` do Cubit tem um teste que o provoca
7. **Status de erro pelos dois caminhos** no RepositoryImpl — resposta com status e exceção do cliente HTTP
8. **Mutação preserva conteúdo** — teste com `seed` que a lista continua no estado quando create/delete falha
9. **Overflow em Views** — `expect(tester.takeException(), isNull)` em tela estreita (`tester.view.physicalSize`) **e** com `textScale` 2.0

---

## Checklist

### Cubit:
- [ ] Arquivo em `test/presentation/<feature>/<feature>_cubit_test.dart`
- [ ] Usa `blocTest<XCubit, XState>` com fake criado em `fakes/` e instanciado no `setUp`
- [ ] Cobre sucesso, cada causa de erro (`XErrorKind`) e mutação com falha preservando o conteúdo

### RepositoryImpl:
- [ ] Arquivo em `test/data/<feature>/<feature>_repository_impl_test.dart`
- [ ] Fake `implements` o DataSource real e devolve `HttpResponse`
- [ ] Cobre: corpo válido, status de erro como resposta, status de erro como exceção do cliente, corpo fora do contrato, falha de rede

### View:
- [ ] Arquivo em `test/presentation/<feature>/<feature>_view_test.dart`
- [ ] Mock registrado no `AppInjector`; `await AppInjector.inject.reset()` no `tearDown`
- [ ] Métodos chamados no `initState` estão stubados
- [ ] Cobre loading, conteúdo, erro com retry e aviso de falha de mutação
- [ ] Verifica overflow em tela estreita (320×568) **e** com `textScale` 2.0

---

## Erros Comuns

| Erro | Correto |
|---|---|
| `expect(cubit.state, isA<XLoaded>())` como único teste | `blocTest(..., expect: () => [isA<XLoading>(), isA<XLoaded>()])` |
| `bool shouldFail` no fake | `AppException? failure` — permite testar cada causa |
| `expect: () => [isA<XError>()]` sem conferir a causa | `.having((s) => s.kind, 'kind', XErrorKind.offline)` |
| Fake do DataSource retornando `Map` | Retornar `HttpResponse` e `implements` o DataSource real |
| Testar só `statusCode = 500` no fake | Testar também `DioException.badResponse` — é o caminho real com Dio |
| Passar o mock por `BlocProvider.value` externo | Registrar no `AppInjector` — a View resolve de lá |
| Esquecer `await` no `AppInjector.inject.reset()` | `reset()` é assíncrono; sem `await` o registro vaza |
| Método do `initState` sem stub | `when(() => mockCubit.loadX()).thenAnswer((_) async {})` |
| Adicionar `package:checks` só para o teste novo | Usar a biblioteca de assertion que o projeto já usa |
