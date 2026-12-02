# Data Layer — Flutter

## Leitura Rápida

- **Model**: estende a Entity, implementa `fromJson()` com pattern matching (campo obrigatório ausente **lança**; default só em campo opcional), `toJson()` e `copyWith()` retornando o Model.
- **DataSource**: devolve dado bruto (`HttpResponse`/`Map`/`List`) e não trata erro — quem trata é o Repository.
- **RepositoryImpl**: `try` / `on Object catch (error, stackTrace)`, `ensureSuccess(response)` antes do parsing, falha classificada em `AppException`, retorno sempre `Result<T>` — nunca `throw`.
- **Status HTTP chega por dois caminhos**: como `HttpResponse` (cliente que não lança) ou como exceção (`DioException.badResponse`, o padrão do Dio). O `RepositoryErrorMapper` cobre os dois.
- **Dependências do DataSource**: `HttpService` (não `Dio`) via construtor.
- **Lógica de negócio** não mora aqui — Data apenas transforma e transporta.

As assinaturas de `Result<T>`, `HttpService` e `HttpResponse` estão em `foundation.md`.

---

## Estrutura

```
lib/
├── config/error/
│   ├── result_pattern.dart
│   ├── app_exception.dart            # hierarquia de erros tipados
│   └── repository_error_mapper.dart  # ensureSuccess + toAppException
└── data/
    ├── models/
    │   ├── user_model.dart
    │   └── product_model.dart
    ├── datasources/
    │   ├── user_remote_datasource.dart
    │   └── user_local_datasource.dart
    └── repositories/
        ├── user_repository_impl.dart
        └── product_repository_impl.dart
```

---

## Criando Models (DTOs)

### Template Base

O `switch` com map pattern valida presença **e** tipo dos campos obrigatórios no mesmo ponto em que os lê.

```dart
import 'package:isometric_cs/config/error/app_exception.dart';
import 'package:isometric_cs/domain/entities/user_entity.dart';

class UserModel extends UserEntity {
  const UserModel({
    required super.id,
    required super.name,
    required super.email,
  });

  factory UserModel.fromJson(Map<String, dynamic> json) {
    return switch (json) {
      {
        'id': final String id,
        'name': final String name,
        'email': final String email,
      } =>
        UserModel(id: id, name: name, email: email),
      _ => throw const ResponseParsingException(
        'UserModel: campos obrigatórios ausentes ou inválidos',
      ),
    };
  }

  factory UserModel.fromEntity(UserEntity entity) {
    return UserModel(id: entity.id, name: entity.name, email: entity.email);
  }

  Map<String, dynamic> toJson() {
    return {'id': id, 'name': name, 'email': email};
  }

  @override
  UserModel copyWith({String? id, String? name, String? email}) {
    return UserModel(
      id: id ?? this.id,
      name: name ?? this.name,
      email: email ?? this.email,
    );
  }
}
```

Campo **opcional** fica fora do pattern, lido direto do mapa com o tipo nullable ou um default explícito:

```dart
UserModel(
  id: id,
  name: name,
  email: email,
  nickname: json['nickname'] as String?,       // pode faltar: nullable
  avatarUrl: json['avatar_url'] as String? ?? '', // pode faltar: default
),
```

Número vindo de JSON pode ser `int` ou `double`: capture como `num` e converta
(`'price': final num price` → `price.toDouble()`).

### Por que o default não pode mascarar resposta inválida

`json['id'] as String? ?? ''` protege contra campo ausente — e também transforma um corpo de erro em objeto
vazio. Um corpo `{"error": "..."}` vira `UserModel(id: '', name: '', email: '')`, o Repository devolve
`Result.ok` e a tela mostra conteúdo em branco no lugar do erro.

Regra prática: **identidade e campos sem os quais a tela não funciona → lance**; campo de exibição que pode
faltar legitimamente → default. Nunca use default para disfarçar que a resposta veio errada.

### Model com Lista

```dart
factory HomeModel.fromJson(Map<String, dynamic> json) {
  return switch (json) {
    {'message': final String message} => HomeModel(
      message: message,
      // lista opcional: ausente vira vazia
      items: (json['items'] as List<dynamic>? ?? const [])
          .map((item) => item.toString())
          .toList(),
    ),
    _ => throw const ResponseParsingException(
      'HomeModel: "message" ausente ou inválido',
    ),
  };
}
```

### Model com Objetos Aninhados

O objeto aninhado obrigatório entra no pattern já tipado como `Map<String, dynamic>`; se vier `null` ou em
outro formato, cai no ramo de erro em vez de virar um endereço vazio.

```dart
factory UserModel.fromJson(Map<String, dynamic> json) {
  return switch (json) {
    {
      'id': final String id,
      'name': final String name,
      'address': final Map<String, dynamic> address,
    } =>
      UserModel(
        id: id,
        name: name,
        address: AddressModel.fromJson(address),
      ),
    _ => throw const ResponseParsingException(
      'UserModel: campos obrigatórios ausentes ou inválidos',
    ),
  };
}
```

Para um aninhado **opcional**, resolva fora do pattern e mantenha o campo nullable na Entity:

```dart
address: switch (json['address']) {
  final Map<String, dynamic> address => AddressModel.fromJson(address),
  _ => null,
},
```

### Regras para Models

1. **Estende a Entity** — `class UserModel extends UserEntity`
2. **Campo obrigatório no pattern; default só em campo opcional**
3. **`toJson()` implementado**
4. **`copyWith()` override retornando Model** (não Entity)
5. **`fromEntity()` quando o Model precisa ser enviado** (create/update)

---

## Criando DataSources

### Remote DataSource (API)

```dart
import 'package:isometric_cs/common/services/http/http_service.dart';

class UserRemoteDataSource {
  const UserRemoteDataSource(this._httpService);

  final HttpService _httpService;

  Future<HttpResponse> getUsers() => _httpService.get('/users');

  Future<HttpResponse> getUserById(String id) => _httpService.get('/users/$id');

  Future<HttpResponse> createUser(Map<String, dynamic> userData) =>
      _httpService.post('/users', data: userData);

  Future<HttpResponse> updateUser(String id, Map<String, dynamic> userData) =>
      _httpService.put('/users/$id', data: userData);

  Future<HttpResponse> deleteUser(String id) => _httpService.delete('/users/$id');
}
```

### Local DataSource

```dart
import 'dart:convert';

import 'package:isometric_cs/common/services/storage_service.dart';

class UserLocalDataSource {
  const UserLocalDataSource(this._storage);

  final StorageService _storage;
  static const String _userKey = 'user_data';

  Future<void> saveUser(Map<String, dynamic> userData) async {
    await _storage.setString(_userKey, jsonEncode(userData));
  }

  Future<Map<String, dynamic>?> getUser() async {
    final jsonString = await _storage.getString(_userKey);
    if (jsonString == null) return null;
    return jsonDecode(jsonString) as Map<String, dynamic>;
  }

  Future<void> deleteUser() => _storage.remove(_userKey);

  Future<bool> hasUser() => _storage.containsKey(_userKey);
}
```

### Regras para DataSources

1. **Classe concreta** (não abstrata)
2. **Recebe dependências via construtor** (`HttpService`, `StorageService`)
3. **Retorna dados brutos** (`HttpResponse`, `Map`, `List`)
4. **Não trata erros** — deixe propagar para o Repository
5. **Não retorna Models/Entities**

---

## Erros tipados

`Result.error(Exception('Failed to get user: $e'))` destrói a informação: o Cubit recebe uma string
e não consegue distinguir sem-rede de `404` de `401`. Sem isso não dá para escolher a mensagem certa
para o usuário, nem disparar refresh de token, nem decidir se cabe um botão de "tentar de novo".

Defina a hierarquia uma vez em `lib/config/error/app_exception.dart`:

```dart
import 'package:flutter/foundation.dart';

@immutable
sealed class AppException implements Exception {
  const AppException(this.message, {this.cause, this.stackTrace});

  /// Mensagem técnica, para log. Nunca vai para a tela.
  final String message;
  final Object? cause;
  final StackTrace? stackTrace;

  @override
  String toString() {
    // `switch` exaustivo sobre a sealed class: subclasse nova sem nome aqui
    // não compila — e o log nunca vira "Instance of ...".
    final name = switch (this) {
      NetworkException() => 'NetworkException',
      UnauthorizedException() => 'UnauthorizedException',
      NotFoundException() => 'NotFoundException',
      ServerException() => 'ServerException',
      ResponseParsingException() => 'ResponseParsingException',
      UnknownException() => 'UnknownException',
    };
    return '$name(message: $message, cause: $cause)';
  }
}

/// Sem conexão, DNS, timeout — a requisição não chegou a ser respondida.
class NetworkException extends AppException {
  const NetworkException(super.message, {super.cause, super.stackTrace});
}

/// 401/403 — a View deve levar ao login ou pedir novo consentimento.
class UnauthorizedException extends AppException {
  const UnauthorizedException(super.message, {super.cause, super.stackTrace});
}

/// 404 — recurso inexistente; normalmente vira estado vazio, não erro.
class NotFoundException extends AppException {
  const NotFoundException(super.message, {super.cause, super.stackTrace});
}

/// 5xx — falha do servidor; "tentar de novo" faz sentido.
class ServerException extends AppException {
  const ServerException(
    super.message, {
    super.cause,
    super.stackTrace,
    this.statusCode,
  });

  final int? statusCode;
}

/// Resposta 2xx com corpo fora do contrato esperado.
class ResponseParsingException extends AppException {
  const ResponseParsingException(super.message, {super.cause, super.stackTrace});
}

/// Qualquer coisa não classificada.
class UnknownException extends AppException {
  const UnknownException(super.message, {super.cause, super.stackTrace});
}
```

Quando a API tiver um erro que a UI precisa distinguir (`409` de conflito, `422` de validação), acrescente a
subclasse aqui e o caso correspondente em `_fromStatus` — o `switch` do `toString()` cobra o nome novo.

O Cubit passa a escolher a causa pelo tipo, sem inspecionar strings:

```dart
result.when(
  ok: (user) => emit(ProfileLoaded(user: user)),
  error: (e) => emit(
    ProfileError(
      switch (e) {
        NetworkException() => ProfileErrorKind.offline,
        UnauthorizedException() => ProfileErrorKind.sessionExpired,
        NotFoundException() => ProfileErrorKind.notFound,
        _ => ProfileErrorKind.generic,
      },
      error: e,
    ),
  ),
);
```

> O Cubit não tem `BuildContext`, então ele emite a **causa** (enum), não o texto.
> A View traduz com `context.l10n` ao renderizar o State de erro. As mensagens dentro das exceções
> (`'Falha de conexão'`) são técnicas: servem ao log e nunca aparecem na tela.

---

## Checagem de status e classificação

Os helpers são idênticos em todo RepositoryImpl — mantenha-os em um mixin em
`lib/config/error/repository_error_mapper.dart`:

```dart
import 'dart:async';
import 'dart:io';

import 'package:isometric_cs/common/services/http/http_service.dart';
import 'package:isometric_cs/config/error/app_exception.dart';
import 'package:dio/dio.dart';

mixin RepositoryErrorMapper {
  /// Status fora de 2xx vira exceção tipada antes de qualquer parsing.
  ///
  /// Só dispara em clientes que devolvem a resposta de erro em vez de lançar.
  /// O Dio, por padrão, lança `DioException.badResponse` — esse caminho é
  /// tratado em [toAppException] com a mesma tabela de status.
  void ensureSuccess(HttpResponse response) {
    final status = response.statusCode;
    if (status >= 200 && status < 300) return;
    throw _fromStatus(status);
  }

  /// Preserva a causa e o stack trace originais em toda conversão.
  AppException toAppException(Object error, StackTrace stackTrace) {
    if (error is AppException) return error;

    // Adapte este bloco à exceção do cliente HTTP do projeto.
    if (error is DioException) {
      return switch (error.type) {
        DioExceptionType.connectionTimeout ||
        DioExceptionType.sendTimeout ||
        DioExceptionType.receiveTimeout ||
        DioExceptionType.connectionError => NetworkException(
          'Falha de conexão',
          cause: error,
          stackTrace: stackTrace,
        ),
        DioExceptionType.badResponse => _fromStatus(
          error.response?.statusCode,
          cause: error,
          stackTrace: stackTrace,
        ),
        _ when error.error is SocketException => NetworkException(
          'Falha de conexão',
          cause: error,
          stackTrace: stackTrace,
        ),
        _ => UnknownException(
          'Falha inesperada',
          cause: error,
          stackTrace: stackTrace,
        ),
      };
    }

    if (error is SocketException || error is TimeoutException) {
      return NetworkException(
        'Falha de conexão',
        cause: error,
        stackTrace: stackTrace,
      );
    }

    // `response.data as Map<String, dynamic>` com corpo em outro formato.
    if (error is TypeError || error is FormatException) {
      return ResponseParsingException(
        'Corpo da resposta fora do contrato',
        cause: error,
        stackTrace: stackTrace,
      );
    }

    return UnknownException(
      'Falha inesperada',
      cause: error,
      stackTrace: stackTrace,
    );
  }

  AppException _fromStatus(
    int? status, {
    Object? cause,
    StackTrace? stackTrace,
  }) {
    return switch (status) {
      401 || 403 => UnauthorizedException(
        'Não autorizado ($status)',
        cause: cause,
        stackTrace: stackTrace,
      ),
      404 => NotFoundException(
        'Recurso não encontrado',
        cause: cause,
        stackTrace: stackTrace,
      ),
      final int code when code >= 500 => ServerException(
        'Erro no servidor',
        statusCode: code,
        cause: cause,
        stackTrace: stackTrace,
      ),
      _ => UnknownException(
        'Resposta inesperada ($status)',
        cause: cause,
        stackTrace: stackTrace,
      ),
    };
  }
}
```

**Por que os dois caminhos.** Com o `DioHttpService` do template, um `401` nunca chega ao `ensureSuccess`:
o Dio lança antes. Se `badResponse` fosse mapeado para `UnknownException`, o Cubit jamais receberia
`UnauthorizedException`, `NotFoundException` ou `ServerException`, e toda falha de API cairia na mensagem
genérica. O `ensureSuccess` continua necessário para clientes que não lançam (`package:http`, Dio com
`validateStatus` customizado) e para fakes de teste que devolvem `HttpResponse(statusCode: 500)`.

---

## Criando Repository Implementations

O RepositoryImpl é o único lugar que converte falha em `Result.error`. Ele faz três coisas que o template
ingênuo esquece: **checa o status HTTP**, **preserva o erro original e o stack trace** e **classifica** a falha.

### Template Base

```dart
import 'package:isometric_cs/config/error/repository_error_mapper.dart';
import 'package:isometric_cs/config/error/result_pattern.dart';
import 'package:isometric_cs/data/datasources/user_remote_datasource.dart';
import 'package:isometric_cs/data/models/user_model.dart';
import 'package:isometric_cs/domain/entities/user_entity.dart';
import 'package:isometric_cs/domain/interfaces/user_repository.dart';

class UserRepositoryImpl with RepositoryErrorMapper implements UserRepository {
  const UserRepositoryImpl(this._remoteDataSource);

  final UserRemoteDataSource _remoteDataSource;

  @override
  Future<Result<UserEntity>> getUserById(String id) async {
    try {
      final response = await _remoteDataSource.getUserById(id);
      ensureSuccess(response); // ✅ 4xx/5xx nunca chega ao fromJson
      final model = UserModel.fromJson(response.data as Map<String, dynamic>);
      return Result.ok(model);
    } on Object catch (error, stackTrace) {
      return Result.error(toAppException(error, stackTrace));
    }
  }

  @override
  Future<Result<List<UserEntity>>> getAllUsers() async {
    try {
      final response = await _remoteDataSource.getUsers();
      ensureSuccess(response);
      final users = (response.data as List<dynamic>)
          .map((json) => UserModel.fromJson(json as Map<String, dynamic>))
          .toList();
      return Result.ok(users);
    } on Object catch (error, stackTrace) {
      return Result.error(toAppException(error, stackTrace));
    }
  }

  @override
  Future<Result<UserEntity>> createUser(UserEntity user) async {
    try {
      final userData = UserModel.fromEntity(user).toJson();
      final response = await _remoteDataSource.createUser(userData);
      ensureSuccess(response);
      final model = UserModel.fromJson(response.data as Map<String, dynamic>);
      return Result.ok(model);
    } on Object catch (error, stackTrace) {
      return Result.error(toAppException(error, stackTrace));
    }
  }

  @override
  Future<Result<void>> deleteUser(String id) async {
    try {
      final response = await _remoteDataSource.deleteUser(id);
      ensureSuccess(response);
      return Result.ok(null);
    } on Object catch (error, stackTrace) {
      return Result.error(toAppException(error, stackTrace));
    }
  }
}
```

> **`on Object catch (error, stackTrace)`, não `on Exception catch (e)`.** O cast `response.data as Map` em um
> corpo inesperado lança `TypeError`, que é `Error` e não `Exception` — com `on Exception` ele escaparia do
> Repository e derrubaria o Cubit. O `on Object` também satisfaz o lint `avoid_catches_without_on_clauses`,
> que reprova o `catch` sem cláusula `on`. E sempre capture os dois parâmetros: `catch (e)` sozinho perde o
> stack trace que o State de erro registra no `BlocObserver` (ver `view-model.md`).

### Parsing grande no DataSource

Quando a resposta contém milhares de itens, faça o parsing fora da thread da UI no próprio DataSource,
usando uma função top-level com `compute()`. Não mova essa decisão para o Cubit ou para a View: o Data Layer
é o ponto que conhece o formato da resposta. Veja o padrão completo na skill `flutter-isolates`.

### Repository com Cache (Remote + Local)

```dart
@override
Future<Result<UserEntity>> getUserById(String id) async {
  try {
    final response = await _remoteDataSource.getUserById(id);
    ensureSuccess(response);
    final model = UserModel.fromJson(response.data as Map<String, dynamic>);
    await _localDataSource.saveUser(model.toJson());
    return Result.ok(model);
  } on Object catch (error, stackTrace) {
    final failure = toAppException(error, stackTrace);

    // ✅ Cache só substitui falha de rede. Um 401 ou um corpo inválido
    //    precisam chegar à UI — servir cache aqui esconderia o problema.
    if (failure is! NetworkException) return Result.error(failure);

    try {
      final cachedData = await _localDataSource.getUser();
      if (cachedData != null) return Result.ok(UserModel.fromJson(cachedData));
    } on Object catch (cacheError, cacheStackTrace) {
      // ✅ Falha de cache não sobrescreve a falha original, mas também não some.
      log(
        'Cache indisponível para user $id',
        error: cacheError,
        stackTrace: cacheStackTrace,
      );
    }

    return Result.error(failure);
  }
}
```

> `catch (_) {}` vazio é o pior desfecho possível: o app fica sem cache **e** sem registro de por quê.
> Se o erro não muda o fluxo, ele ainda precisa ser logado (`log` vem de `dart:developer`).

### Regras para Repository Implementations

1. **Implementa a interface do domínio** — `implements UserRepository`
2. **Recebe DataSources via construtor**
3. **Envolve cada método em `try` / `on Object catch (error, stackTrace)`**
4. **Checa o status HTTP antes de fazer parsing** — `ensureSuccess(response)`
5. **Retorna `Result<T>`** — nunca lança exceções
6. **Classifica a falha em `AppException`** preservando causa e stack trace
7. **Converte HttpResponse/Map em Model**

---

## Checklist

### Model:
- [ ] Arquivo em `lib/data/models/<nome>_model.dart`
- [ ] Estende a Entity correspondente
- [ ] `fromJson()` com pattern nos campos obrigatórios; campo de identidade ausente lança `ResponseParsingException`
- [ ] Default só em campo opcional
- [ ] `toJson()` implementado
- [ ] `copyWith()` override retornando Model
- [ ] `fromEntity()` se o Model é enviado à API

### DataSource:
- [ ] Arquivo em `lib/data/datasources/<nome>_<tipo>_datasource.dart`
- [ ] Classe concreta (não abstrata)
- [ ] Recebe `HttpService` ou `StorageService` via construtor
- [ ] Métodos retornam `HttpResponse`, `Map` ou `List`
- [ ] Não trata erros

### Repository Implementation:
- [ ] Arquivo em `lib/data/repositories/<nome>_repository_impl.dart`
- [ ] Implementa a interface do domínio e usa `with RepositoryErrorMapper`
- [ ] Todos os métodos têm `try` / `on Object catch (error, stackTrace)`
- [ ] `ensureSuccess(response)` antes de qualquer `fromJson`
- [ ] Falha classificada em `AppException`, com `cause` e `stackTrace` preservados
- [ ] Retorna `Result<T>` sempre
- [ ] Teste cobre status de erro pelos dois caminhos: resposta com status e exceção do cliente (ver `testing.md`)

---

## Erros Comuns

| Erro | Correto |
|---|---|
| `json['id']` sem validação de tipo | Pattern `{'id': final String id}` e lançar no ramo `_` |
| Default `?? ''` em campo de identidade | Lançar `ResponseParsingException` — default mascara resposta inválida |
| `fromJson` direto, sem olhar o status | `ensureSuccess(response)` antes do parsing |
| `DioExceptionType.badResponse` virando `UnknownException` | Mapear pelo `error.response?.statusCode` com a mesma tabela do `ensureSuccess` |
| DataSource com `try/catch` | DataSource apenas retorna, Repository trata |
| Repository sem `try/catch` | Envolver cada método em `try` / `on Object catch (error, stackTrace)` |
| `on Exception catch (e)` no Repository | `on Object catch (error, stackTrace)` — `TypeError` de cast não é `Exception` |
| `Result.error(Exception('falhou: $e'))` | `Result.error(toAppException(error, stackTrace))` |
| `catch (_) {}` vazio no fallback de cache | Logar o erro mesmo quando ele não muda o fluxo |
| `Future<UserEntity>` no Repository | `Future<Result<UserEntity>>` |
