# Dependency Injection (GetIt) — Flutter

## Leitura Rápida

- **GetIt** é o único service locator: use `AppInjector.inject`.
- **Quando registrar um Cubit**: SEMPRE `registerFactory` — nunca singleton.
- **Quando registrar Service/Repository/DataSource/Dio**: SEMPRE `registerLazySingleton`.
- **Quando adicionar dependências**: mantenha a ordem do arquivo — flavor → services → network → datasources → repositories → cubits. Os registros são lazy, então a ordem não muda o comportamento; ela existe para o arquivo continuar legível.
- **Quando resolver dependência na View**: `AppInjector.inject.get<XCubit>()` e feche no `dispose()`.
- **Quando o DataSource precisar de rede**: ele recebe `HttpService`, que é registrado sobre o `Dio` — o `Dio` não é injetado em DataSource.

---

## Estrutura

```
lib/config/
├── app_initializer.dart       # Inicialização central
└── inject/
    └── app_injector.dart      # Configuração de DI
```

---

## Template de AppInjector

```dart
import 'package:isometric_cs/common/services/http/dio_http_service.dart';
import 'package:isometric_cs/common/services/http/http_service.dart';
import 'package:isometric_cs/common/services/shared_preferences_service.dart';
import 'package:isometric_cs/common/services/storage_service.dart';
import 'package:isometric_cs/config/network/dio_client.dart';
import 'package:isometric_cs/data/datasources/home_remote_datasource.dart';
import 'package:isometric_cs/data/repositories/home_repository_impl.dart';
import 'package:isometric_cs/domain/interfaces/home_repository.dart';
import 'package:isometric_cs/presentation/home/view_model/home_cubit.dart';
import 'package:isometric_cs/presentation/splash/view_model/splash_cubit.dart';
import 'package:dio/dio.dart';
import 'package:get_it/get_it.dart';

enum AppFlavor { development, staging, production }

class AppInjector {
  static GetIt inject = GetIt.instance;

  static Future<void> setupDependencies({required AppFlavor flavor}) async {
    // 1. Flavor
    inject.registerLazySingleton<AppFlavor>(() => flavor);

    final baseUrl = _getBaseUrlForFlavor(flavor);
    final enableLogs = flavor != AppFlavor.production;

    // 2. Services
    inject.registerLazySingleton<StorageService>(
      SharedPreferencesService.new,
    );

    // 3. Network — Dio é detalhe interno; o app enxerga HttpService
    inject.registerLazySingleton<Dio>(
      () => makeDio(
        storageService: inject(),
        baseUrl: baseUrl,
        enableLogs: enableLogs,
      ),
    );
    inject.registerLazySingleton<HttpService>(
      () => DioHttpService(inject()),
    );

    // 4. DataSources
    inject.registerLazySingleton<HomeRemoteDataSource>(
      () => HomeRemoteDataSource(inject()),
    );

    // 5. Repositories
    inject.registerLazySingleton<HomeRepository>(
      () => HomeRepositoryImpl(inject()),
    );

    // 6. Cubits (SEMPRE Factory)
    inject.registerFactory<HomeCubit>(() => HomeCubit(inject()));
    inject.registerFactory<SplashCubit>(SplashCubit.new);
  }

  static String _getBaseUrlForFlavor(AppFlavor flavor) {
    return switch (flavor) {
      AppFlavor.development => 'https://dev-api.example.com',
      AppFlavor.staging => 'https://staging-api.example.com',
      AppFlavor.production => 'https://api.example.com',
    };
  }
}
```

---

## Tipos de Registro

### registerLazySingleton — Services, Repositories, DataSources, Network

```dart
// ✅ USE PARA:
inject.registerLazySingleton<StorageService>(SharedPreferencesService.new);
inject.registerLazySingleton<HttpService>(() => DioHttpService(inject()));
inject.registerLazySingleton<UserRepository>(() => UserRepositoryImpl(inject()));
inject.registerLazySingleton<UserRemoteDataSource>(() => UserRemoteDataSource(inject()));
```

### registerFactory — Cubits (SEMPRE)

```dart
// ✅ USE PARA CUBITS:
inject.registerFactory<HomeCubit>(() => HomeCubit(inject()));
inject.registerFactory<ProfileCubit>(() => ProfileCubit(inject(), inject()));
```

---

## Adicionando uma Nova Feature (checklist)

### DataSource:
```dart
inject.registerLazySingleton<ProductRemoteDataSource>(
  () => ProductRemoteDataSource(inject()),
);
```

### Repository:
```dart
// 1. Interface em lib/domain/interfaces/
// 2. Implementação em lib/data/repositories/
inject.registerLazySingleton<ProductRepository>(
  () => ProductRepositoryImpl(inject()),
);
```

### Cubit:
```dart
inject.registerFactory<ProductsCubit>(
  () => ProductsCubit(inject()),
);
```

---

## Resolvendo na View

```dart
class _HomeViewState extends State<HomeView> {
  final HomeCubit _cubit = AppInjector.inject.get<HomeCubit>();

  @override
  void dispose() {
    unawaited(_cubit.close()); // ✅ sempre feche
    super.dispose();
  }
}
```

Como o Cubit é `registerFactory`, cada `get` devolve uma instância nova: quem pede é dono dela e responsável
por fechá-la. Se o Cubit fosse singleton, a segunda visita à tela receberia a instância já fechada pela
primeira e todo `emit` lançaria `StateError`.

### Múltiplas Dependências

```dart
// No DI
inject.registerFactory<ProfileCubit>(
  () => ProfileCubit(
    inject<UserRepository>(),  // ✅ Especifica tipo
    inject<StorageService>(),
  ),
);
```

---

## Multi-Flavor Configuration

```dart
// Registro
inject.registerLazySingleton<AppFlavor>(() => flavor);

// Acesso em qualquer lugar
final flavor = AppInjector.inject<AppFlavor>();
if (flavor == AppFlavor.development) {
  log('Debug mode');
}
```

---

## Testando com DI

Teste de Cubit e de Repository **não precisa do GetIt**: passe o fake pelo construtor. O injector só entra em
teste de View, porque é de lá que a View resolve o Cubit — registre o mock no `setUp` e limpe com
`await AppInjector.inject.reset()` no `tearDown` (o `reset()` é assíncrono; sem `await` o registro vaza para o
próximo teste). O padrão completo está em `testing.md`.

---

## Checklist ao Adicionar Dependência

- [ ] Seção correta do arquivo: flavor → services → network → datasources → repositories → cubits
- [ ] Cubits com `registerFactory`, resto com `registerLazySingleton`
- [ ] Tipo explícito ao resolver: `inject<UserRepository>()`
- [ ] Cubit fechado no `dispose()` da View

---

## Erros Comuns

| Erro | Correto |
|---|---|
| `registerLazySingleton<HomeCubit>(...)` | `registerFactory<HomeCubit>(...)` |
| `inject.get()` sem tipo | `inject.get<HomeCubit>()` |
| Dependência do construtor não registrada | Registrar o tipo exato pedido (`HttpService`, não `Dio`; a interface, não o `Impl`) |
| DataSource recebendo `Dio` | DataSource recebe `HttpService` |
| Não chamar `_cubit.close()` no dispose | Sempre feche o Cubit no `dispose()` |

---

**Resumo das regras de ouro:**
- ✅ Cubits são **sempre** Factory
- ✅ Repositories são **sempre** LazySingleton
- ✅ Registre **toda** dependência que um construtor pede, na seção correspondente do arquivo
- ✅ Especifique **tipo explícito** ao resolver
- ✅ Feche Cubits no `dispose()`
