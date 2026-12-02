# View Model (Cubit e State) — Flutter

## Leitura Rápida

- **State**: `sealed class` + `@immutable` + construtores `const`; mínimo `Initial`, `Loading`, `Loaded`, `Error`; `toString()` legível em cada State concreto.
- **Cubit**: recebe dependências via construtor; nunca um DataSource — use Repository.
- **Método async**: emite `Loading` → chama o repository → `if (isClosed) return;` → `result.when()`.
- **Erro**: emita a **causa** (enum `XErrorKind`), nunca o texto — o Cubit não tem `context.l10n`. Guarde a `AppException` original no campo `error`, para o log.
- **Mutação (create/update/delete)**: mantém o State de conteúdo na tela (`isMutating`) e reporta falha como aviso de uso único — não troque `Loaded` por `Creating`/`Deleting`.
- **Navegação**: estado de navegação (`XNavigateToY`) só quando a View é descartada (`go`/`replace`); com `push`, navegue direto na View.
- **Dados locais** (preferências, cache, flags): injete `StorageService` direto no Cubit — sem Repository, sem DataSource.

---

## Estrutura

```
lib/presentation/<feature>/view_model/
├── <feature>_state.dart        # Estados da feature
└── <feature>_cubit.dart        # Gerenciador de estado
```

---

## Criando States

### Template Base

```dart
import 'package:flutter/foundation.dart';

@immutable
sealed class ProfileState {
  const ProfileState();

  @override
  String toString();
}

class ProfileInitial extends ProfileState {
  const ProfileInitial();

  @override
  String toString() => 'ProfileInitial';
}

class ProfileLoading extends ProfileState {
  const ProfileLoading();

  @override
  String toString() => 'ProfileLoading';
}

class ProfileLoaded extends ProfileState {
  const ProfileLoaded({required this.name, required this.email});

  final String name;
  final String email;

  @override
  String toString() => 'ProfileLoaded(name: $name, email: $email)';
}

class ProfileError extends ProfileState {
  const ProfileError(this.kind, {this.error, this.stackTrace});

  /// Causa em forma de dado — a View traduz com context.l10n.
  final ProfileErrorKind kind;
  final Object? error;
  final StackTrace? stackTrace;

  @override
  String toString() =>
      'ProfileError(kind: $kind, error: $error, stackTrace: $stackTrace)';
}

enum ProfileErrorKind { offline, sessionExpired, notFound, generic }
```

### O State de erro carrega a causa, não o texto

O Cubit não tem `BuildContext`, logo não tem acesso a `context.l10n`. Uma mensagem literal no Cubit
(`emit(ProfileError('Erro ao carregar perfil'))`) quebra a regra de zero strings hardcoded e trava
o app em um idioma só. Emita a **causa**; a View resolve o texto:

```dart
// Cubit — classifica pelo tipo da falha vinda do Repository
result.when(
  ok: (data) => emit(ProfileLoaded(name: data.name, email: data.email)),
  error: (e) => emit(ProfileError(_kindOf(e), error: e)),
);

ProfileErrorKind _kindOf(Exception error) => switch (error) {
  NetworkException() => ProfileErrorKind.offline,
  UnauthorizedException() => ProfileErrorKind.sessionExpired,
  NotFoundException() => ProfileErrorKind.notFound,
  _ => ProfileErrorKind.generic,
};

// View — único lugar com acesso ao l10n
if (state is ProfileError) {
  return Center(
    child: Text(switch (state.kind) {
      ProfileErrorKind.offline => l10n.errorOffline,
      ProfileErrorKind.sessionExpired => l10n.errorSessionExpired,
      ProfileErrorKind.notFound => l10n.errorProfileNotFound,
      ProfileErrorKind.generic => l10n.errorGeneric,
    }),
  );
}
```

> `switch` sobre o **enum** é deliberado: a preferência por `if` + early return no `builder` vale para
> discriminar o State; para mapear um enum, o `switch` exaustivo é o idioma correto e o compilador cobra
> o caso novo.
>
> O campo `error` guarda a `AppException` original — ele nunca vai para a tela, só para o log do
> `BlocObserver`.

### Regras para States

1. **`sealed class`** — hierarquia fechada, pattern matching exaustivo onde for usado
2. **`@immutable`**, construtores `const`, propriedades `final`
3. **Estados mínimos**: Initial, Loading, Loaded, Error
4. **`toString()` legível em cada State concreto** — nome explícito + campos relevantes
5. **Sem métodos de negócio** — States carregam dados; `toString()` é a exceção diagnóstica

### Logs legíveis no BlocObserver

O `Change` do BLoC usa o `toString()` dos States. Sem sobrescrita, o log perde o payload:

```text
Change { currentState: Instance of 'HomeLoading', nextState: Instance of 'HomeLoaded' }
```

Com `toString()` em cada State, o log passa a servir para diagnóstico:

```text
Change { currentState: HomeLoading, nextState: HomeLoaded(items: 12) }
Change { currentState: HomeLoading, nextState: HomeError(kind: HomeErrorKind.offline, error: NetworkException(message: Falha de conexão, cause: ...)) }
```

Regras de observabilidade:

- Use o nome literal do State e os nomes dos campos (`'HomeLoaded(items: ...)'`). Nome literal é estável e
  evita o lint `no_runtimetype_tostring`.
- Para listas e objetos grandes, registre contagem, identificadores ou uma amostra curta
  (`items: ${items.length}`) em vez de serializar o payload inteiro.
- Em erros, mostre a causa (`kind`) e o erro técnico. Capture o `stackTrace` em
  `on Object catch (error, stackTrace)` quando ele estiver disponível.
- Nunca inclua senha, token, cookie, documento ou outro dado sensível.
- Se um campo aparecer como `Instance of 'X'`, implemente `toString()` nessa Entity/Value Object ou resuma
  seus campos no próprio State.

> **A redeclaração `@override String toString();` na sealed class é só um lembrete.** O Dart não obriga a
> sobrescrita: `Object` já tem implementação concreta, então um State novo sem `toString()` compila
> normalmente e volta a logar `Instance of ...`. Quem garante é a revisão — o item está no checklist.

---

## Criando Cubits

### Opção A: Cubit apenas UI (sem fonte de dados)

Use quando a tela tem apenas estado de UI local (tabs, toggles, contadores). Não há `Result<T>` porque não há
chamada assíncrona.

```dart
import 'package:isometric_cs/presentation/counter/view_model/counter_state.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

class CounterCubit extends Cubit<CounterState> {
  CounterCubit() : super(const CounterInitial());

  void increment() => emit(CounterLoaded(count: _count + 1));
  void decrement() => emit(CounterLoaded(count: _count - 1));

  /// O Cubit é a fonte da verdade: lê o valor do próprio estado em vez de
  /// recebê-lo da View.
  int get _count => switch (state) {
    CounterLoaded(:final count) => count,
    CounterInitial() => 0,
  };
}
```

### Opção A2: Cubit com StorageService (dados locais)

Use quando precisar persistir localmente (preferências, cache, flags de onboarding) **sem** API externa.
Injete `StorageService` diretamente — sem Repository. Como não há `Result<T>`, o Cubit trata a exceção.

```dart
import 'package:isometric_cs/common/services/storage_service.dart';
import 'package:isometric_cs/presentation/settings/view_model/settings_state.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

class SettingsCubit extends Cubit<SettingsState> {
  SettingsCubit(this._storage) : super(const SettingsInitial());

  final StorageService _storage;

  static const _keyTheme = 'theme';

  Future<void> loadSettings() async {
    emit(const SettingsLoading());
    try {
      final theme = await _storage.getString(_keyTheme) ?? 'light';
      if (isClosed) return;
      emit(SettingsLoaded(theme: theme));
    } on Object catch (error, stackTrace) {
      if (isClosed) return;
      emit(
        SettingsError(
          SettingsErrorKind.generic,
          error: error,
          stackTrace: stackTrace,
        ),
      );
    }
  }

  Future<void> saveTheme(String theme) async {
    try {
      await _storage.setString(_keyTheme, theme);
      if (isClosed) return;
      emit(SettingsLoaded(theme: theme));
    } on Object catch (error, stackTrace) {
      if (isClosed) return;
      emit(
        SettingsError(
          SettingsErrorKind.generic,
          error: error,
          stackTrace: stackTrace,
        ),
      );
    }
  }
}
```

Se a mesma chave ou regra for usada por mais de um Cubit (flag de onboarding, contador de uso, premium),
encapsule em um Service — ver `service.md`.

**Registro no DI:**
```dart
inject.registerFactory<SettingsCubit>(() => SettingsCubit(inject()));
```

### Opção B: Cubit com Repository (API / banco de dados externo)

```dart
import 'package:isometric_cs/config/error/app_exception.dart';
import 'package:isometric_cs/domain/interfaces/profile_repository.dart';
import 'package:isometric_cs/presentation/profile/view_model/profile_state.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

class ProfileCubit extends Cubit<ProfileState> {
  ProfileCubit(this._repository) : super(const ProfileInitial());

  final ProfileRepository _repository;

  Future<void> loadProfile() async {
    emit(const ProfileLoading());

    final result = await _repository.getProfile();
    if (isClosed) return; // a View pode ter sido descartada durante o await

    result.when(
      ok: (data) => emit(ProfileLoaded(name: data.name, email: data.email)),
      error: (e) => emit(ProfileError(_kindOf(e), error: e)),
    );
  }

  ProfileErrorKind _kindOf(Exception error) => switch (error) {
    NetworkException() => ProfileErrorKind.offline,
    UnauthorizedException() => ProfileErrorKind.sessionExpired,
    NotFoundException() => ProfileErrorKind.notFound,
    _ => ProfileErrorKind.generic,
  };
}
```

> **`if (isClosed) return;` depois de cada `await` que precede um `emit`.** A View fecha o Cubit no
> `dispose()`. Se o usuário sai da tela com a requisição em voo, o `emit` seguinte lança
> `StateError: Cannot emit new states after calling close`.

### Opção C: CRUD — mutação sem perder o conteúdo

O State é **um só**. Se `delete()` emitir `ProductsDeleting`, ele substitui `ProductsLoaded`: a lista some
durante a operação e, se a exclusão falhar, a tela inteira vira erro sem caminho de volta. O mesmo vale para
create e update.

Mantenha o conteúdo no State e descreva a mutação como **campos** dele:

```dart
class ProductsLoaded extends ProductsState {
  const ProductsLoaded({
    required this.products,
    this.isMutating = false,
    this.failure,
  });

  final List<ProductEntity> products;

  /// create/update/delete em andamento — a lista continua na tela.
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

  final ProductsErrorKind kind;
  final Object? error;

  @override
  String toString() => 'ProductsError(kind: $kind, error: $error)';
}

/// A operação que falhou faz parte da causa — a View escolhe o texto.
enum ProductsErrorKind { load, create, update, delete, offline }
```

```dart
class ProductsCubit extends Cubit<ProductsState> {
  ProductsCubit(this._repository) : super(const ProductsInitial());

  final ProductRepository _repository;

  Future<void> loadAll() async {
    emit(const ProductsLoading());
    await _reload();
  }

  Future<void> delete(String id) async {
    final current = state;
    if (current is! ProductsLoaded || current.isMutating) return;

    emit(ProductsLoaded(products: current.products, isMutating: true));
    final result = await _repository.delete(id);
    if (isClosed) return;

    // whenAsync: o ramo `ok` é assíncrono e precisa ser aguardado.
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

  // create() e update() seguem exatamente a forma do delete(),
  // trocando a chamada ao repository e o ProductsErrorKind.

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

Na View, `BlocConsumer` mostra a falha de mutação em SnackBar e mantém a lista; a falha de carregamento é o
único caso que troca a tela por erro + botão de tentar de novo. O exemplo completo está em
`examples/example-feature-api.md`.

| Falha | Onde aparece | Por quê |
|---|---|---|
| Ao carregar (não há conteúdo) | `XError` → tela de erro com retry | Não existe nada para preservar |
| Em create/update/delete (há conteúdo) | `XLoaded(failure: ...)` → SnackBar | O usuário não perde o que estava vendo |

---

## States para outros cenários

Os States seguem o template base (`toString()` em cada um); abaixo só o que muda.

### Formulário

```dart
class RegisterSubmitting extends RegisterState { /* const, sem campos */ }

class RegisterSuccess extends RegisterState {
  const RegisterSuccess({required this.userId});
  final String userId;

  @override
  String toString() => 'RegisterSuccess(userId: $userId)';
}

class RegisterFieldError extends RegisterState {
  const RegisterFieldError({this.emailError, this.passwordError});
  final FieldErrorKind? emailError;
  final FieldErrorKind? passwordError;

  @override
  String toString() =>
      'RegisterFieldError(emailError: $emailError, passwordError: $passwordError)';
}

enum RegisterErrorKind { emailAlreadyUsed, weakPassword, offline, generic }

/// Erro de campo também é causa, não texto — o `errorText` do campo é
/// resolvido na View com context.l10n.
enum FieldErrorKind { required, invalidFormat, tooShort }
```

Os controllers de texto ficam no widget do formulário, então trocar de State não apaga o que o usuário
digitou. Exemplo completo em `examples/example-formulario.md`.

### Paginação

A página seguinte é uma mutação sobre conteúdo existente — mesma ideia da Opção C, sem duplicar a lista em um
State `LoadingMore`:

```dart
class PostsLoaded extends PostsState {
  const PostsLoaded({
    required this.posts,
    required this.hasMore,
    this.isLoadingMore = false,
    this.failure,
  });

  final List<PostEntity> posts;
  final bool hasMore;
  final bool isLoadingMore;
  final PostsErrorKind? failure; // falha ao buscar a próxima página

  @override
  String toString() =>
      'PostsLoaded(posts: ${posts.length}, hasMore: $hasMore, '
      'isLoadingMore: $isLoadingMore, failure: $failure)';
}

enum PostsErrorKind { firstPage, nextPage, offline }
```

```dart
Future<void> loadMore() async {
  final current = state;
  if (current is! PostsLoaded || current.isLoadingMore || !current.hasMore) return;

  emit(
    PostsLoaded(posts: current.posts, hasMore: true, isLoadingMore: true),
  );
  final result = await _repository.getPage(page: _page + 1);
  if (isClosed) return;

  result.when(
    ok: (page) {
      _page = page.currentPage; // só avança quando a página chegou
      emit(
        PostsLoaded(
          posts: [...current.posts, ...page.items],
          hasMore: page.currentPage < page.totalPages,
        ),
      );
    },
    error: (e) => emit(
      PostsLoaded(
        posts: current.posts,
        hasMore: true,
        failure: e is NetworkException
            ? PostsErrorKind.offline
            : PostsErrorKind.nextPage,
      ),
    ),
  );
}
```

---

## Regras para Cubits

1. **Herda de Cubit** — `class XCubit extends Cubit<XState>`, estado inicial no construtor
2. **Emite Loading antes de operação assíncrona que não tem conteúdo na tela**
3. **`if (isClosed) return;` depois de cada `await` que precede um `emit`**
4. **`result.when()`** para tratar `Result<T>`; `await result.whenAsync()` quando um ramo é assíncrono
5. **Converte a falha técnica em causa** (`XErrorKind`) — o texto é resolvido na View
6. **Mutação preserva o conteúdo** — `isMutating`/`failure` no State de conteúdo
7. **Não acessa DataSource** — use Repository
8. **Não contém lógica de UI** (cores, tamanhos, textos) nem recebe `BuildContext`
9. **Dados locais**: `StorageService` direto, com `try`/`catch` — sem Repository

### Qual dependência injetar?

| Cenário | Dependência no Cubit |
|---|---|
| Apenas estado de UI local | Nenhuma |
| Persistência local (prefs, cache, flags) | `StorageService` |
| Regra local compartilhada (onboarding, gating, contador) | Service de `common/services/` |
| API REST / banco de dados externo | `XRepository` (interface do domínio) |

### result.when() vs switch

```dart
// ✅ result.when() — preferido, mais conciso
result.when(
  ok: (data) => emit(LoginSuccess(user: data)),
  error: (e) => emit(LoginError(_kindOf(e), error: e)),
);

// ✅ whenAsync — quando um ramo precisa de await
await result.whenAsync(
  ok: (_) => _reload(),
  error: (e) async => emit(LoginError(_kindOf(e), error: e)),
);

// ✅ switch com destructuring — para lógica com mais de uma instrução por ramo
switch (result) {
  case Ok<User>(:final value):
    emit(LoginSuccess(user: value));
  case Error<User>(:final error):
    emit(LoginError(_kindOf(error), error: error));
}

// ❌ if/else — perde a exaustividade e o valor tipado
if (result is Ok) { emit(LoginSuccess()); }

// ❌ ramo assíncrono dentro de when() — a Future é descartada e o erro some
result.when(ok: (_) => loadAll(), error: ...);
```

---

## Padrões Comuns

### Debounce (busca com delay)

Além de cancelar o timer, descarte a resposta de uma busca antiga que chega depois de uma mais nova — a
ordem de chegada da rede não segue a ordem de digitação.

```dart
import 'dart:async';

class SearchCubit extends Cubit<SearchState> {
  SearchCubit(this._repository) : super(const SearchInitial());

  final SearchRepository _repository;
  Timer? _debounce;
  String _latestQuery = '';

  void search(String query) {
    _debounce?.cancel();
    _latestQuery = query;
    if (query.isEmpty) {
      emit(const SearchInitial());
      return;
    }
    emit(const SearchLoading());
    _debounce = Timer(
      const Duration(milliseconds: 500),
      () => unawaited(_run(query)),
    );
  }

  Future<void> _run(String query) async {
    final result = await _repository.search(query);
    // Descarta resposta de busca antiga que chegou depois de uma mais nova.
    if (isClosed || query != _latestQuery) return;

    result.when(
      ok: (data) => emit(SearchLoaded(results: data)),
      error: (e) => emit(
        SearchError(
          e is NetworkException
              ? SearchErrorKind.offline
              : SearchErrorKind.generic,
          error: e,
        ),
      ),
    );
  }

  @override
  Future<void> close() {
    _debounce?.cancel();
    return super.close();
  }
}
```

### Estado de Navegação

Válido quando a View de origem é **descartada** na transição (`go`/`replace`), como login → home.
Se a View sobrevive (`push`), o estado de navegação substitui o de conteúdo e a tela fica em branco —
nesse caso navegue direto na View. Ver `navigation.md`.

```dart
class LoginNavigateToHome extends LoginState {
  const LoginNavigateToHome();

  @override
  String toString() => 'LoginNavigateToHome';
}

// No Cubit
result.when(
  ok: (_) => emit(const LoginNavigateToHome()),
  error: (e) => emit(LoginError(_kindOf(e), error: e)),
);

// Na View
BlocConsumer<LoginCubit, LoginState>(
  listener: (context, state) {
    if (state is LoginNavigateToHome) context.go(AppRoutes.home);
  },
  builder: (context, state) { /* ... */ },
)
```

---

## Checklist

### State:
- [ ] Arquivo em `lib/presentation/<feature>/view_model/<feature>_state.dart`
- [ ] `@immutable` + `sealed class`; propriedades `final`, construtores `const`
- [ ] Estados mínimos: Initial, Loading, Loaded, Error
- [ ] **Todo** State concreto tem `toString()` com nome explícito e campos relevantes (o compilador não cobra)
- [ ] State de erro carrega `XErrorKind` + erro técnico; nenhum texto para o usuário; nenhum dado sensível no log
- [ ] Mutações representadas como campos do State de conteúdo (`isMutating`, `failure`)

### Cubit:
- [ ] Arquivo em `lib/presentation/<feature>/view_model/<feature>_cubit.dart`
- [ ] Estende `Cubit<XState>`, estado inicial no construtor
- [ ] Dependência correta: `StorageService`/Service (local) ou `XRepository` (API) — nunca DataSource
- [ ] `if (isClosed) return;` depois de cada `await` que precede um `emit`
- [ ] `result.when()` para `Result<T>`; `whenAsync` quando há ramo assíncrono; `try`/`catch` para `StorageService`
- [ ] Registrado com `registerFactory` no `AppInjector`

---

## Erros Comuns

| Erro | Correto |
|---|---|
| `abstract class LoginState` | `sealed class LoginState` |
| Sem `emit(Loading)` antes de carregar | `emit(const XLoading()); final result = await ...` |
| `emit` depois de `await` sem checar `isClosed` | `if (isClosed) return;` antes do `emit` |
| `if (result is Ok)` | `result.when(ok: ..., error: ...)` |
| `result.when(ok: (_) => loadAll(), ...)` | `await result.whenAsync(ok: (_) => _reload(), ...)` |
| `emit(const XDeleting())` substituindo `XLoaded` | `emit(XLoaded(items: current.items, isMutating: true))` |
| Falha de exclusão virando tela de erro | `XLoaded(items: current.items, failure: kind)` + SnackBar na View |
| Cubit recebe DataSource | Cubit recebe Repository |
| `increment(int current)` recebendo o valor da View | O Cubit lê o valor do próprio `state` |
| Log mostra `Instance of 'HomeLoaded'` | `toString()` com nome explícito e campos relevantes no State concreto |
| `emit(XError('Erro ao carregar'))` com texto literal | `emit(XError(XErrorKind.generic, error: e))` — a View traduz com `context.l10n` |
