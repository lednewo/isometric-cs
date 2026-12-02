# Estrutura do Projeto: isometric_cs

> **Resumo:** Template Flutter (base do Very Good CLI) que adota Clean Architecture com Cubit (BLoC), GetIt e GoRouter, organizado em três flavors (development, staging, production) e pronto para evoluir features com camadas de domínio e dados.

## Stack e Tecnologias

| Elemento | Valor |
|----------|-------|
| Linguagem | Dart (SDK ^3.14.0) |
| Framework | Flutter ^3.50.0 |
| Gerenciador de pacotes | pub |
| Principais dependências | `flutter_bloc` (state), `get_it` (DI), `go_router` (navegação), `dio` (rede), `shared_preferences` (storage), `verify_local_purchase` (IAP), `intl` + `flutter_localizations` (i18n) |

## Arquitetura

O projeto segue **Clean Architecture** com três camadas: `presentation` (UI + Cubit/State), `domain` (entities + interfaces de repositório) e `data` (datasources, models e implementações de repositório). A camada de apresentação usa o padrão **Cubit/State** do `flutter_bloc`; o domínio define contratos abstratos que a camada de dados implementa. A comunicação entre camadas é mediada por **GetIt** (`AppInjector`), e todo retorno de repositório usa o padrão **`Result<T>`** (`Ok`/`Error`) em vez de lançar exceções.

```
Presentation (View → Cubit → State)
        ↓ depende de
     Domain (Entity, Repository interface)  ← implementa
        ↑
     Data (DataSource → Model → RepositoryImpl)
```

### Regras de dependência

- `presentation` depende de `domain` (consome interfaces de repositório via Cubit), nunca de `data` diretamente.
- `data` implementa as interfaces de `domain`; `Model` estende `Entity`.
- `domain` não importa `presentation` nem `data`.
- Imports são **sempre absolutos** (`package:isometric_cs/...`).
- Repositórios envolvem chamadas em `try/catch` e retornam `Result.error(...)` — nunca relançam exceções para a UI.
- Navegação (`GoRouter`) acontece na View ou em `BlocListener`, nunca no Cubit.

## Features

| Feature | Caminho principal | Descrição resumida |
|---------|------------------|-------------------|
| splash | `lib/presentation/splash/` | Tela inicial do app; aguarda inicialização e redireciona para a home. Possui apenas View + Cubit + State (lógica local, sem domain/data). |
| home | `lib/presentation/home/` | Tela principal; carrega dados da home via repositório. Stack completo: View + Cubit + State + Entity + Repository interface + Model + DataSource + RepositoryImpl. |

## Camadas / Módulos Compartilhados

| Tipo | Caminho | Responsabilidade |
|------|---------|-----------------|
| Serviços — Storage | `lib/common/services/storage_service.dart` + `shared_preferences_service.dart` | Interface `StorageService` e implementação via SharedPreferences |
| Serviços — HTTP | `lib/common/services/http/http_service.dart` + `dio_http_service.dart` | Abstração `HttpService` e implementação `DioHttpService` |
| Serviços — IAP | `lib/common/services/in_app_purchase/in_app_purchase_service.dart` | Compras in-app: produtos, assinaturas, verificação local e restore |
| Estilos / Theme | `lib/common/styles/app_theme.dart` | Design system: `AppColors` (escala + tokens semânticos light/dark), `AppSpacing`, `AppRadius`, `AppTextStyles` (escala M3 + `themeOf`), `AppTheme` (temas light/dark M3 com `ColorScheme.fromSeed` e component themes) |
| Utils / Helpers | `lib/common/utils/extensions.dart` | Extensions de String/Iterable e `AppConstants` |
| Widgets compartilhados | `lib/common/widgets/app_snackbar.dart` | `AppSnackbar` (success/error) |
| i18n | `lib/l10n/l10n.dart` + `lib/l10n/gen/` | Extensão `context.l10n` e classes geradas (en, pt) |

## Configuração

| Componente | Arquivo | Responsabilidade |
|-----------|---------|-----------------|
| DI / Injeção | `lib/config/inject/app_injector.dart` | `AppInjector` (GetIt) — registra services, datasources, repositories e cubits; define `AppFlavor` e base URLs por flavor |
| Inicialização | `lib/config/app_initializer.dart` | `AppInitializer.initialize(flavor)` — ensureInitialized, IAP, setup de DI |
| Bootstrap | `lib/bootstrap.dart` | `bootstrap()` — `BlocObserver`, captura de `FlutterError.onError`, `runApp` |
| Entry points | `lib/main_development.dart`, `main_staging.dart`, `main_production.dart` | Pontos de entrada por flavor |
| Widget raiz | `lib/app.dart` | `MaterialApp.router` com tema, l10n e `appRouter` |
| Rotas / Navegação | `lib/config/routes/app_router.dart` + `app_routes.dart` | `GoRouter` (`appRouter`) e constantes de rota (`AppRoutes`) |
| Network | `lib/config/network/dio_client.dart` + `auth_interceptor.dart` + `error_interceptor.dart` | Factory `makeDio`, injeção de Bearer token e mapeamento de erros HTTP |
| Error handling | `lib/config/error/result_pattern.dart` | `Result<T>` (`Ok`/`Error`) com `when`, `whenAsync`, `valueOrNull` |

## Dependências Externas Principais

| Pacote / Biblioteca | Versão | Uso no projeto |
|--------------------|--------|---------------|
| `flutter_bloc` | ^9.1.1 | Gerenciamento de estado (Cubit/State) |
| `get_it` | ^9.2.1 | Injeção de dependências |
| `go_router` | ^18.1.4 | Navegação declarativa |
| `dio` | ^5.9.2 | Cliente HTTP |
| `shared_preferences` | ^2.5.5 | Armazenamento local |
| `verify_local_purchase` | ^2.0.3 | Verificação local de compras in-app |
| `intl` | ^0.20.2 | Internacionalização |
| `package_info_plus` | ^10.0.0 | Informações do pacote/app |
| `bloc_test` / `mocktail` | ^10.0.0 / ^1.0.4 | Testes (dev) |
| `very_good_analysis` | ^11.0.0 | Lint (dev) |

## Observações

- **Dados mockados na Home:** `HomeRemoteDataSource.getMockHomeData()` retorna dados simulados com delay; `HomeRepositoryImpl` consome o mock (`getMockHomeData`) em vez dos métodos reais `getHomeData`/`refreshHomeData` que usam `HttpService`. Trocar para a API real ao integrar o backend.
- **Credenciais placeholder:** `AppInitializer` inicializa `VerifyLocalPurchase` com valores `'xxxxx'` para Apple/Google — devem ser preenchidos antes de usar IAP.
- **Base URLs de exemplo:** as URLs por flavor em `AppInjector` apontam para `*.example.com` — ajustar para o backend real.
- **Cobertura de testes:** existem testes para `result_pattern`, `home_repository_impl`, `home_entity` e `home_cubit`. Splash e camada de serviços ainda não têm testes.
- **Lint:** o projeto declara `flutter_lints: ^6.0.0` e `very_good_analysis: ^11.0.0` simultaneamente — verificar qual está ativo em `analysis_options.yaml`.
