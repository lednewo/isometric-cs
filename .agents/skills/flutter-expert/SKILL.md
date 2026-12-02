---
name: flutter-expert
description: >
  Guia de implementação Flutter em Clean Architecture (Presentation → Domain ← Data) com BLoC/Cubit, GetIt e
  GoRouter. Use SEMPRE antes de escrever ou alterar código de app Flutter: criar feature, tela, View, Cubit/State,
  widget, service, rota, guard, repositório, model, datasource ou registro de DI; decidir o que criar (UI simples,
  dados locais ou API); integrar endpoint REST; tratar erro com Result/AppException; diagnosticar erro de runtime
  ou de analyze em BLoC + GetIt + GoRouter; revisar se o código segue a arquitetura; auditar submissão na App
  Store. Ative mesmo que o usuário diga só "cria a tela de perfil", "adiciona esse endpoint", "faz o CRUD de
  produtos", "onde coloco esse widget?", "a tela fica em branco ao voltar" ou "organiza essa feature", sem citar
  arquitetura, Cubit ou camadas.
metadata:
  version: "2.2.0"
  last_modified: 2026-11-16
  min_flutter: "3.47"
  example_prompt: "Implemente uma feature Flutter com API, rota protegida, l10n e preview dos widgets"
---

# Flutter Expert

Os padrões aqui descritos são uma **proposta de arquitetura de referência**, não uma regra universal.

**Em projeto desconhecido, explore antes de gerar código.** Se o projeto já tem convenção própria de pastas,
nomenclatura ou tratamento de erro, siga a do projeto — `references/architecture.md` explica como identificá-la
e onde a proposta continua valendo mesmo em estruturas diferentes.

Os templates chamam contratos de infraestrutura que não pertencem a nenhuma feature — `Result<T>`,
`HttpService`/`HttpResponse`, `StorageService`, `AppInjector`, `context.l10n`. Antes de usá-los, leia a
assinatura real no projeto; `references/foundation.md` traz a versão de referência e o que fazer quando o
projeto não os tem. Assinatura presumida é a causa mais comum de código gerado que não compila
(ex.: `StorageService.setBool(key, value: true)` recebe parâmetro nomeado).

## Referências

Leia apenas o que a tarefa exigir.

| Referência | Quando ler |
|---|---|
| `references/architecture.md` | Projeto desconhecido — entender a proposta e mapear a estrutura real |
| `references/foundation.md` | Assinaturas de `Result<T>`, `HttpService`, `StorageService`, `l10n`; projeto sem esses contratos |
| `references/view.md` | Views (tela, StatefulWidget, BlocBuilder, BlocConsumer, SafeArea) |
| `references/view-model.md` | Cubits e States (async, `Result<T>`, mutação sem perder conteúdo, debounce, formulário, paginação, logs) |
| `references/widget.md` | Criar ou extrair widgets (`widgets/`, `content/`, `common/widgets/`) |
| `references/domain.md` | Entities e Repository Interfaces (`lib/domain/**`) |
| `references/data.md` | Models, DataSources, RepositoryImpl e erros tipados (`lib/data/**`, `AppException`) |
| `references/service.md` | Services em `common/services/` (flags, contadores, gating, onboarding, premium) |
| `references/di.md` | Registro de dependências no AppInjector (`lib/config/inject/**`) |
| `references/navigation.md` | Rotas, guards, navegação, `StatefulShellRoute`, `PopScope` (`lib/config/routes/**`) |
| `references/deep-linking.md` | Configuração nativa de Universal Links/App Links e validação por plataforma |
| `references/widget-preview.md` | `@Preview`, estados visuais e validação sem iniciar o app completo |
| `references/testing.md` | Como testar **esta arquitetura**: `blocTest` com fake tipado, RepositoryImpl com fake de DataSource, View com mock via `AppInjector` |
| `references/layout-theming.md` | `Stack`/`OverlayPortal`, `MediaQuery`, `ThemeExtension`, `WidgetStateProperty`, component themes |
| `references/troubleshooting.md` | Erro em runtime, build ou análise estática durante a implementação |
| `references/apple-guidelines.md` | Submissão na App Store, rejeição Apple, `NSUsageDescription`, ATT, IAP obrigatório, Sign in with Apple, HIG, ATS |

### Skills relacionadas

Esta skill define a arquitetura; os temas abaixo têm skill própria e devem ser lidos lá.

| Tarefa | Skill |
|---|---|
| Estratégia de testes, golden, cobertura, análise estática, CI | `flutter-testing` |
| `l10n.yaml`, `.arb`, plurals, delegates, `context.l10n` | `flutter-setup-localization` |
| Breakpoints, navegação responsiva, overflow sem causa óbvia | `flutter-adaptive-ui` |
| Animações e transições | `flutter-animating-apps` |
| Jank, parsing pesado, tarefa que trava a UI | `flutter-isolates` |
| Desenho em canvas | `custom-paint` |
| Login com token, refresh e 401 | `implement-auth-token-flow` |
| Assinatura, paywall, restauração de compra | `implement-in-app-purchase` |
| Anúncios | `implement-admob` |
| Push notifications | `implement-firebase-notifications` |

## Exemplos

Código pronto para adaptar. Prefira partir do cenário mais próximo a gerar do zero.

| Exemplo | Cenário |
|---|---|
| `examples/example-tela-simples.md` | Tela sem API — View + Cubit + State + Rota + DI |
| `examples/example-feature-api.md` | Feature completa com API REST — todas as camadas, erro com retry, mutação sem apagar a lista |
| `examples/example-service.md` | Common Services — onboarding, feature gate, review prompt |
| `examples/example-widgets.md` | Extração de widgets — StatelessWidget, StatefulWidget, content vs widgets |
| `examples/example-navegacao.md` | Navegação — push/go/pop, parâmetros, guard reativo, StatefulShellRoute |
| `examples/example-formulario.md` | Formulário com validação de campos e submit assíncrono |

---

## Convenções do time

Valem em todas as camadas. Onde o projeto já tiver convenção conflitante, siga o projeto.

- **Imports absolutos** — `package:<app>/...`, nunca relativos.
- **Import de Material igual ao do projeto** — `package:material_ui/material_ui.dart` em projetos já migrados,
  `package:flutter/material.dart` nos demais. Os exemplos usam `flutter/material.dart`; confira um arquivo
  existente antes de copiar, para não misturar os dois.
- **Textos da UI via `context.l10n.<chave>`** — nenhuma string visível ao usuário hardcoded.
- **`SafeArea`** envolvendo o conteúdo principal da View.
- **Navegação fica na View ou em `BlocListener`** — o Cubit não recebe `BuildContext`.
- **Erros viram `Result<T>` (Ok/Error) no Repository** — o Repository não relança exceção para cima.
  Ele classifica a falha em `AppException` (status HTTP → tipo, tanto quando o cliente devolve a resposta
  quanto quando lança, como o Dio), preservando causa e stack trace. O Cubit escolhe a mensagem pelo **tipo**
  da falha, nunca por string.
- **DI**: Cubits em `registerFactory`; o restante em `registerLazySingleton`.
- **Entities**: `@immutable`, `const`, campos `final`, `copyWith()`, `==` e `hashCode` sobre os mesmos
  campos — `listEquals` no `==` exige `Object.hashAll` no `hashCode`, e `==` não checa `runtimeType`.
- **Cubit async**: emite `Loading` → chama o repository → `if (isClosed) return;` → resolve com
  `result.when()`. A checagem existe porque a View pode ser descartada durante o `await`.
- **Mutação não apaga conteúdo**: create/update/delete mantêm o State de conteúdo na tela (`isMutating`) e
  reportam falha como aviso de uso único, não como tela de erro — ver `view-model.md`.
- **Persistência local passa por `StorageService`** — o Cubit não fala com `SharedPreferences`.
- **Future sem `await` fica explícita**: `unawaited(_cubit.load())` no `initState` e
  `unawaited(_cubit.close())` no `dispose`. Sem isso o lint `discarded_futures` reprova o `flutter analyze`.
- **Widgets extraídos têm preview** — `@Preview` em `widgets/`, `content/` e `common/widgets/` quando o projeto
  estiver em Flutter 3.47+ (`widget-preview.md`).
- **`toString()` legível em todo State**, para o log do `BlocObserver`: cada State concreto retorna o próprio
  nome e os campos relevantes; States de erro mostram a causa (`kind`) e o erro técnico. Resuma payloads
  grandes e nunca exponha senha, token ou outro segredo. A `sealed class` redeclara `toString()` como
  lembrete, mas o Dart não obriga a sobrescrita — confira no checklist.
- **Nome de View**: `snake_case` com sufixo `_view.dart` derivado do nome real da feature — não `view-teste.dart`,
  `nova_view` ou `screen1`.
- **Não crie arquivos `.md`** para documentar mudanças de código.

### Composição de View

A View orquestra estado, navegação e estrutura principal. Blocos de UI ficam **inline no `build()`** — nunca como
`Widget _buildXxx()` nem como classe privada dentro do arquivo da View.

Extraia para arquivo próprio só quando o bloco passar na regra de corte: **>45 linhas, ou repetido 2+ vezes, ou
com estado próprio** (controller, timer, `setState`). Destino da extração:

| O que é | Pasta |
|---|---|
| Bloco auxiliar acoplado a uma única View | `presentation/<feature>/content/` |
| Componente com identidade própria (card, item de lista, form) ou reutilizado na feature | `presentation/<feature>/widgets/` |
| Compartilhado entre features | `common/widgets/` |

Dialogs, bottom sheets e handlers privados (`void _showXxx()`, `void _onXxx()`) podem permanecer na View.

---

## O que criar em uma nova feature

```
Precisa de API ou banco externo?
  ├─ SIM → Entity + Repository Interface (domain.md)
  │        + Model + DataSource + RepositoryImpl (data.md)
  │        + registro no AppInjector (di.md)
  │
  └─ NÃO ─ precisa persistir localmente?
             ├─ SIM → StorageService injetado no Cubit, sem Data Layer
             │        (view-model.md, Opção A2)
             └─ NÃO → View + Cubit + State + rota + DI
```

| Situação | O que criar | Referência |
|---|---|---|
| Tela simples / UI local | View + Cubit + State | `view.md` + `view-model.md` |
| Rota nova | AppRoutes + GoRoute | `navigation.md` |
| Cubit novo | `registerFactory` | `di.md` |
| Dados locais | StorageService no Cubit | `view-model.md` (Opção A2) |
| API externa | Entity + Interface + Model + DataSource + RepositoryImpl | `domain.md` + `data.md` |
| Flag, contador, gating, onboarding | `common/services/` | `service.md` |
| Widget novo | ver "Composição de View" acima | `widget.md` |

---

## Workflow: implementar uma feature

Copie este checklist para a resposta e marque conforme avançar. Leia só as referências necessárias.

- [ ] 1. Explorar a estrutura real (`find lib/ -type d | sort`), decidir entre proposta e convenção existente (`architecture.md`) e conferir as assinaturas dos contratos base (`foundation.md`).
- [ ] 2. **Se precisa de API/banco:** Entity + Interface → Model + DataSource + RepositoryImpl (`domain.md`, `data.md`).
- [ ] 3. **Se só persiste localmente:** `StorageService` direto no Cubit (`view-model.md`, Opção A2); não crie Data Layer sem necessidade.
- [ ] 4. Registrar dependências: Cubit em `registerFactory`, restante em `registerLazySingleton` (`di.md`).
- [ ] 5. Implementar State sealed + Cubit (`Loading → repository → isClosed → result.when()`); mutações preservam o conteúdo (`view-model.md`).
- [ ] 6. Implementar View com `SafeArea`, tratando loading, erro com ação de retry, vazio e conteúdo; extrair só o que passar na regra de corte (`view.md`, `widget.md`).
- [ ] 7. Adicionar rota/guard e deep link quando aplicável (`navigation.md`, `deep-linking.md`).
- [ ] 8. Criar as chaves `.arb`, rodar `flutter gen-l10n` e usar `context.l10n` (skill `flutter-setup-localization`).
- [ ] 9. Adicionar `@Preview` aos widgets extraídos e aos estados relevantes (`widget-preview.md`).
- [ ] 10. Escrever `blocTest` do Cubit + testes do RepositoryImpl com fake (`testing.md`; estratégia e cobertura na skill `flutter-testing`).
- [ ] 11. **Feedback loop:** `dart format --set-exit-if-changed lib test && flutter analyze --fatal-infos --fatal-warnings && flutter test` → revisar → corrigir → repetir até exit 0.
- [ ] 12. Informar ao usuário o que deve ser testado manualmente; o agente não inicia o app.

Comece pelo primeiro passo que a feature realmente exige: tela sem dados externos pula Domain e Data.
Quando algo falhar no caminho, consulte `references/troubleshooting.md`.

---

## Limites da arquitetura

Independentemente da estrutura de pastas do projeto, evite:

- Cubit acessando DataSource diretamente, sem passar por repositório ou serviço
- `domain/` importando qualquer coisa de `data/`
- Widgets fora de `presentation/` ou `common/widgets/`
- Arquivos barrel/export

A estrutura de pastas completa da proposta está em `references/architecture.md`.
