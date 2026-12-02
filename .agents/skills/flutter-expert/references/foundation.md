# Contratos base — o que os templates assumem

Os templates desta skill chamam classes de infraestrutura que não pertencem a nenhuma feature. Elas existem
no template de referência (`isometric_cs`), mas um projeto pode não tê-las ou tê-las com outra forma.

**Antes de usar qualquer uma, abra o arquivo real do projeto e confira a assinatura.** Este documento mostra a
versão de referência; ele não substitui a leitura do projeto.

```bash
find lib/config lib/common -name "*.dart" | sort
```

| Contrato | Arquivo na proposta | Quem usa |
|---|---|---|
| `Result<T>`, `Ok`, `Error` | `lib/config/error/result_pattern.dart` | Repository, Cubit, testes |
| `AppException` e subclasses | `lib/config/error/app_exception.dart` | RepositoryImpl, Cubit — definição em `data.md` |
| `RepositoryErrorMapper` | `lib/config/error/repository_error_mapper.dart` | RepositoryImpl — definição em `data.md` |
| `HttpService`, `HttpResponse` | `lib/common/services/http/http_service.dart` | DataSource |
| `StorageService` | `lib/common/services/storage_service.dart` | Cubit (dados locais), Services, LocalDataSource |
| `AppInjector` | `lib/config/inject/app_injector.dart` | Views, bootstrap — ver `di.md` |
| `context.l10n` | `lib/l10n/l10n.dart` | Views e widgets |
| `AppSnackbar` | `lib/common/widgets/feedback/app_snackbar.dart` | Views (feedback de uso único) |

---

## Result<T>

```dart
// lib/config/error/result_pattern.dart
sealed class Result<T> {
  const Result();

  factory Result.ok(T value) => Ok(value);
  factory Result.error(Exception error) => Error(error);

  R when<R>({
    required R Function(T value) ok,
    required R Function(Exception error) error,
  }) {
    return switch (this) {
      Ok<T>(:final value) => ok(value),
      Error<T>(error: final e) => error(e),
    };
  }

  /// Versão assíncrona do [when] — use quando um dos ramos precisa de `await`.
  Future<R> whenAsync<R>({
    required Future<R> Function(T value) ok,
    required Future<R> Function(Exception error) error,
  }) async {
    return switch (this) {
      Ok<T>(:final value) => ok(value),
      Error<T>(error: final e) => error(e),
    };
  }

  T? get valueOrNull => switch (this) {
    Ok<T>(:final value) => value,
    Error<T>() => null,
  };

  bool get isOk => this is Ok<T>;
  bool get isError => this is Error<T>;
}

final class Ok<T> extends Result<T> {
  const Ok(this.value);
  final T value;
}

final class Error<T> extends Result<T> {
  const Error(this.error);
  final Exception error;
}
```

O que isso implica para o código gerado:

- `Result.error` recebe `Exception`. Por isso `AppException implements Exception`, e o `catch` do Repository
  converte tudo com `toAppException` antes de devolver.
- O callback `error` do `when` recebe `Exception`; refine com `switch (e) { NetworkException() => ... }`.
- `result.when(ok: (_) => outroMetodoAsync(), ...)` **descarta** a Future do ramo. Quando um ramo é
  assíncrono, use `await result.whenAsync(...)`.

---

## HttpService e HttpResponse

```dart
// lib/common/services/http/http_service.dart
abstract class HttpService {
  Future<HttpResponse> get(
    String path, {
    Map<String, dynamic>? queryParameters,
    Map<String, dynamic>? headers,
  });

  Future<HttpResponse> post(
    String path, {
    dynamic data,
    Map<String, dynamic>? queryParameters,
    Map<String, dynamic>? headers,
  });

  // put e patch: mesma assinatura do post. delete: mesma do get.
}

class HttpResponse {
  const HttpResponse({
    required this.data,
    required this.statusCode,
    this.statusMessage,
    this.headers,
  });

  final dynamic data; // Map, List, String...
  final int statusCode;
  final String? statusMessage;
  final Map<String, dynamic>? headers;
}
```

A implementação padrão (`DioHttpService`) repassa a exceção do Dio. **O Dio lança `DioException` do tipo
`badResponse` para qualquer status fora de 2xx**, então um `401` ou `500` não chega como `HttpResponse`: chega
como exceção no `catch` do Repository. O `RepositoryErrorMapper` de `data.md` trata os dois caminhos com a
mesma tabela de status — não remova nenhum deles.

O DataSource recebe `HttpService`, nunca `Dio`: é o que permite trocar o cliente e escrever fakes sem rede.

---

## StorageService

```dart
// lib/common/services/storage_service.dart
abstract class StorageService {
  Future<void> setString(String key, String value);
  Future<String?> getString(String key);

  Future<void> setBool(String key, {required bool value}); // ⚠️ nomeado
  Future<bool?> getBool(String key);

  Future<void> setInt(String key, int value);
  Future<int?> getInt(String key);

  Future<void> setDouble(String key, double value);
  Future<double?> getDouble(String key);

  Future<void> setStringList(String key, List<String> value);
  Future<List<String>?> getStringList(String key);

  Future<void> remove(String key);
  Future<void> clear();
  Future<bool> containsKey(String key);
  Future<Set<String>> getKeys();
}
```

- `setBool` recebe o valor como parâmetro nomeado: `setBool(key, value: true)`. A forma posicional não compila.
- Todo getter devolve `null` quando a chave não existe — escolha o default no ponto de uso (`?? false`).
- Dado sensível (token, senha) não vai para `SharedPreferences` sem criptografia; use um storage seguro
  atrás da mesma interface.

---

## context.l10n

```dart
// lib/l10n/l10n.dart
import 'package:<app>/l10n/gen/app_localizations.dart';
import 'package:flutter/widgets.dart';

export 'package:<app>/l10n/gen/app_localizations.dart';

extension AppLocalizationsX on BuildContext {
  AppLocalizations get l10n => AppLocalizations.of(this);
}
```

Importar `package:<app>/l10n/l10n.dart` entrega a extensão e o tipo `AppLocalizations`. Configuração do
`l10n.yaml`, ARBs e delegates fica na skill `flutter-setup-localization`.

---

## AppSnackbar

```dart
AppSnackbar.showSuccess(context, message: l10n.profileSavedMessage);
AppSnackbar.showError(context, message: l10n.errorGeneric);
AppSnackbar.showWarning(context, message: ...);
AppSnackbar.showInfo(context, message: ...);
```

Se o projeto não tiver um equivalente, use `ScaffoldMessenger.of(context).showSnackBar(...)` — não crie um
utilitário novo só para um uso.

---

## Quando o projeto não tem o contrato

| Situação | Como agir |
|---|---|
| Projeto novo, sem nenhuma convenção | Crie os arquivos acima como estão, uma única vez, antes da primeira feature |
| Tem equivalente com outro nome ou forma (`Either`, `Failure`, `ApiClient`) | Use o do projeto; adapte os templates à assinatura real |
| Trata erro com exceção, sem `Result` | Siga o padrão do projeto (`architecture.md`); não introduza `Result` em uma feature isolada |
| Usa `Dio` direto nos DataSources | Siga o projeto; mantenha a classificação de erro no Repository |
| Dúvida se deve introduzir o contrato | Pergunte ao usuário antes — é uma decisão que afeta todas as features |
