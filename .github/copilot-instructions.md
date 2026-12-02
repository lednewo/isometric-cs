# GitHub Copilot Instructions — isometric-cs Flutter

## Contexto

- **Projeto**: isometric_cs — Flutter ^3.50.0 / Dart SDK ^3.14.0
- **Template**: Very Good CLI
- **Plataformas**: iOS (deployment target 14.0), Android (minSdk: `flutter.minSdkVersion` ≥ 21)
- **Flavors**: `development`, `staging`, `production`
- **State management**: Cubit (BLoC) — `flutter_bloc` ^9.1.1
- **DI**: GetIt ^8.0.2 via `AppInjector`
- **Navegação**: GoRouter ^16.2.4

---

Este arquivo é lido primeiro pelo Copilot e serve como ponto de entrada para todas as instruções do projeto.
Ele referencia os arquivos filhos que detalham cada camada e contexto específico.

---

## Prioridade de Leitura

1. **Este arquivo** — visão geral e referência central
2. **`architecture.instructions.md`** — regras gerais de arquitetura (vale para `**`)
3. Skills correspondentes à camada que está sendo modificada (listadas abaixo)

---

## 📂 Arquivos de Instrução

| Arquivo | Aplica-se a | Descrição |
|---|---|---|
| [`architecture.instructions.md`](instructions/architecture.instructions.md) | `**` | Arquitetura geral, fluxo de dados, convenções e anti-patterns |

---

## 🛠️ Agent Skills

Skills são capacidades especializadas carregadas automaticamente conforme o contexto da tarefa.
Ficam em `.github/skills/<skill-name>/SKILL.md` e seguem o padrão aberto [agentskills.io]

| Skill | Arquivo | Quando é carregada automaticamente |
|---|---|---|
| `implement-view` | [`SKILL.md`](skills/implement-view/SKILL.md) | Ao criar ou modificar Views em `lib/presentation/**/view/**` |
| `implement-view-model` | [`SKILL.md`](skills/implement-view-model/SKILL.md) | Ao criar ou modificar Cubits/States em `lib/presentation/**/view_model/**` |
| `implement-widget` | [`SKILL.md`](skills/implement-widget/SKILL.md) | Ao criar ou modificar Widgets em `lib/presentation/**/widgets/**` ou `lib/common/widgets/**` |
| `implement-domain` | [`SKILL.md`](skills/implement-domain/SKILL.md) | Ao trabalhar em `lib/domain/**` |
| `implement-data` | [`SKILL.md`](skills/implement-data/SKILL.md) | Ao trabalhar em `lib/data/**` |
| `configure-di` | [`SKILL.md`](skills/configure-di/SKILL.md) | Ao trabalhar em `lib/config/inject/**` |
| `configure-navigation` | [`SKILL.md`](skills/configure-navigation/SKILL.md) | Ao trabalhar em `lib/config/routes/**` ou navegação |
| `implement-in-app-purchase` | [`SKILL.md`](skills/implement-in-app-purchase/SKILL.md) | Ao implementar compras in-app, assinaturas ou paywall — pergunta se há back-end e gera o código completo seguindo a arquitetura do projeto |
| `implement-admob` | [`SKILL.md`](skills/implement-admob/SKILL.md) | Ao implementar ou modificar anúncios AdMob — banner, nativo, intersticial, AdConfig, AdService e DI |
| `custom-paint` | [`SKILL.md`](skills/custom-paint/SKILL.md) | Ao desenhar formas, gráficos, animações canvas, clipping customizado ou qualquer pintura 2D com CustomPaint/CustomPainter |
| `guideline-apple` | [`SKILL.md`](skills/guideline-apple/SKILL.md) | Ao revisar, preparar ou auditar o app para submissão na App Store — verifica privacidade, IAP, ATT, SafeArea, acessibilidade, metadados e conformidade com as Apple App Store Review Guidelines |
| `implement-auth-token-flow` | [`SKILL.md`](skills/implement-auth-token-flow/SKILL.md) | Ao implementar autenticação com Bearer token — login, salvar token, refresh proativo, expiração, redirecionamento ao login e logout |
| `implement-firebase-notifications` | [`SKILL.md`](skills/implement-firebase-notifications/SKILL.md) | Ao implementar ou auditar push notifications via Firebase Cloud Messaging — cobre iOS (APNs, entitlements, AppDelegate) e Android (manifest, canal), NotificationService, DI e diagnóstico |
| `flutter-isolates` | [`SKILL.md`](skills/flutter-isolates/SKILL.md) | Ao trabalhar com paralelismo, concorrência, performance de UI, jank ou tarefas CPU-intensivas — cobre compute(), Isolate.spawn, Isolate.run, SendPort, ReceivePort e critérios de decisão |
| `flutter-animating-apps` | [`SKILL.md`](skills/flutter-animating-apps/SKILL.md) | Ao implementar animações visuais, efeitos, transições de tela, hero animations, animações implícitas/explícitas ou physics-based animations |
| `skill-creator` | [`SKILL.md`](skills/skill-creator/SKILL.md) | Ao criar, modificar, melhorar ou medir a performance de skills de IA |

---

## 📝 Prompts Disponíveis

Prompt files em `.github/prompts/` para tarefas pré-definidas:

| Prompt | Descrição |
|---|---|
| [`setup-project-context.prompt.md`](prompts/setup-project-context.prompt.md) | Analisar o projeto e gerar arquivos de contexto de IA |

---

## ⚡ Regras Globais (resumo)

- Arquitetura em camadas: `presentation` → `domain` ← `data`
- Imports **sempre absolutos**: `package:isometric_cs/...`
- State management: **Cubit (BLoC)**
- Error handling: **`Result<T>`** (Ok/Error)
- DI: **GetIt** via `AppInjector`
- Navegação: **GoRouter** — sempre na View, nunca no Cubit
- Textos visíveis: **sempre** `context.l10n.<chave>` — zero strings hardcoded
- Entities: `@immutable`, `const`, `final`, `copyWith()`, `==`, `hashCode`
- Cubits → `registerFactory`; todo o resto → `registerLazySingleton`
- Performance: **nunca** crie métodos `Widget _buildXxx()` nem classes privadas de widget (ex: `_RecursosContent`) dentro da View — extraia para `widgets/` se reutilizável, ou para `content/` se for auxiliar específico da View (dialog/bottomSheet são exceção)
- SafeArea: **sempre** envolva o conteúdo principal da View com `SafeArea` para respeitar limites do dispositivo
- Storage: **nunca** acesse `SharedPreferences` diretamente no Cubit — use `StorageService`
- **Nunca** crie arquivos `.md` para documentar mudanças de código

---

### Compatibilidade de Plataformas

| Plataforma | Status | Observações |
|---|---|---|
| iOS | ✅ Suportada | Deployment target 14.0 — Podfile configurado com 3 flavors |
| Android | ✅ Suportada | `minSdk` via `flutter.minSdkVersion`, 3 flavors (production/staging/development) |
| Web | ❌ Não configurada | Sem suporte no projeto atual |
| macOS | ❌ Não configurada | Sem suporte no projeto atual |
| Linux | ❌ Não configurada | Sem suporte no projeto atual |
| Windows | ❌ Não configurada | Sem suporte no projeto atual |

---

### Convenções de Nomenclatura

| Elemento | Convenção | Exemplo |
|---|---|---|
| Arquivos | `snake_case` | `home_view.dart` |
| Classes | `PascalCase` | `HomeCubit`, `HomeState` |
| Variáveis/Métodos | `camelCase` | `loadHome()`, `_cubit` |
| Privados | `_` prefix | `_homeRepository` |
| States | sufixo da feature | `HomeLoading`, `HomeLoaded`, `HomeError` |
| Rotas | constante em `AppRoutes` | `AppRoutes.home = '/home'` |

---

### Estrutura de Pastas

```
lib/
├── app.dart / bootstrap.dart
├── main_development.dart / main_staging.dart / main_production.dart
├── common/
│   ├── services/     # StorageService, BiometricService, etc.
│   ├── styles/       # Design tokens e temas
│   ├── utils/        # Helpers compartilhados
│   └── widgets/      # Widgets reutilizáveis entre features
├── config/
│   ├── error/        # Result<T>, tipos de erro
│   ├── inject/       # AppInjector (GetIt)
│   ├── network/      # DioClient, AuthInterceptor
│   └── routes/       # AppRouter, AppRoutes
├── data/
│   ├── datasources/  # RemoteDataSources
│   ├── models/       # JSON models (extends Entity)
│   └── repositories/ # RepositoryImpl (try/catch + Result)
├── domain/
│   ├── entities/     # Business entities (@immutable)
│   └── interfaces/   # Repository contracts (abstract)
├── l10n/             # i18n (ARB + gerados)
└── presentation/
    └── <feature>/
        ├── view/           # StatefulWidget + SafeArea
        ├── view_model/     # Cubit + sealed State
        ├── widgets/        # Widgets reutilizáveis da feature
        └── content/        # Auxiliares de UI específicos
```
