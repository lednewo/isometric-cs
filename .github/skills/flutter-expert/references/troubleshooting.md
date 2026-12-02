# Troubleshooting — BLoC + GetIt + GoRouter

Consulte quando um erro em runtime, build ou análise estática aparecer durante a implementação.

| Sintoma | Causa provável | Recovery |
|---|---|---|
| `GetIt: Object/factory with type XxxCubit is not registered` | Cubit (ou uma dependência do construtor dele) não registrado | Adicionar `registerFactory(() => XxxCubit(...))` no AppInjector; conferir o tipo exato de cada dependência (`HttpService`, não `Dio`; a interface, não o `Impl`) |
| Tela funciona na primeira visita e quebra na segunda com `Cannot emit new states after calling close` | Cubit registrado como `registerLazySingleton`: a View fechou a única instância no `dispose` | Registrar o Cubit com `registerFactory` — cada View recebe e fecha a própria instância |
| Toda falha de API mostra a mensagem genérica; `401`/`404`/`500` nunca viram `sessionExpired`/`notFound` | O Dio lança `DioException.badResponse` antes do `ensureSuccess`, e o mapper devolve `UnknownException` | Mapear `badResponse` pelo `error.response?.statusCode` no `toAppException` — ver `data.md` |
| `discarded_futures` / `unawaited_futures` no `flutter analyze` | Future chamada sem `await` em função não-`async` (`initState`, `dispose`, callback em bloco) | `unawaited(_cubit.load())`; em callback sem argumento use tearoff (`onPressed: _cubit.load`) |
| `avoid_catches_without_on_clauses` | `catch (e)` sem cláusula `on` | `on Object catch (error, stackTrace)` no Repository; `on XException catch` quando o tipo é conhecido |
| `specify_nonobvious_property_types` no campo do Cubit | `final _cubit = AppInjector.inject.get<XCubit>()` | `final XCubit _cubit = AppInjector.inject.get<XCubit>()` |
| `one_member_abstracts` em interface de Repository/Service com um método | O lint sugere trocar a classe por função, mas a interface existe para DI e fakes | `// ignore: one_member_abstracts` com o motivo na linha, ou desligar a regra no `analysis_options.yaml` do projeto |
| `The method 'setBool' ... 1 positional argument expected, 2 found` | `StorageService.setBool` recebe o valor nomeado | `setBool(key, value: true)` — confira a assinatura real em `foundation.md` |
| `BlocProvider.of<XxxCubit>` lança erro em runtime | Cubit não está acima do widget na árvore | Verificar se a rota provê o Cubit via `BlocProvider`; usar `context.read<XxxCubit>()` somente abaixo do provider |
| `flutter analyze` com erros de import | Import relativo em vez de absoluto | Substituir `import '../...'` por `import 'package:<app>/...'` |
| Chave l10n não encontrada em `context.l10n.<chave>` | Chave ausente em algum `.arb` ou código não regenerado | Adicionar a chave em todos os `.arb` e rodar `flutter gen-l10n` |
| Redirect loop no GoRouter | Condição do guard nunca é satisfeita | Logar o estado antes do `redirect`; verificar se o provider de autenticação já foi inicializado antes da avaliação da rota |
| Exceção atravessa o Repository e derruba o Cubit | Método do RepositoryImpl sem `try`, ou com `on Exception catch` (não pega `TypeError` de cast) | `try` / `on Object catch (error, stackTrace)` devolvendo `Result.error(toAppException(...))` |
| Lista some durante create/delete, ou falha de exclusão troca a tela inteira por erro | A mutação emite um State próprio (`XDeleting`) que substitui o de conteúdo | Manter `XLoaded` com `isMutating`/`failure` — ver `view-model.md` (Opção C) |
| Método assíncrono chamado dentro de `result.when` não é aguardado; erro some | O ramo do `when` devolve uma Future que ninguém espera | `await result.whenAsync(ok: (_) => _reload(), error: (e) async => ...)` |
| Hot reload não reflete mudanças de estado | Estado persiste no Cubit em memória | Hot restart (`R` no terminal) |
| Entity/State não dispara rebuild quando os dados mudam | `==`/`hashCode` comparam por identidade e o BLoC descarta o novo estado como igual | Implementar `==`/`hashCode` sobre todos os campos relevantes, ou usar uma instância nova em vez de mutar a existente |
| Entity some de um `Set`/`Map` mesmo sendo "igual" | `==` usa `listEquals` mas `hashCode` usa `Object.hash(campo, lista)` — hash por identidade | `Object.hash(campo, Object.hashAll(lista))` — ver `domain.md` |
| Teste falha com `Expected: UserEntity … Actual: UserModel` | `==` da Entity checa `runtimeType`, e o Repository devolve Model | Remover `runtimeType == other.runtimeType` do `==`; `other is UserEntity` basta |
| API responde erro mas a tela mostra conteúdo vazio, sem mensagem | RepositoryImpl não checa status e o `fromJson` preencheu tudo com defaults (`?? ''`) | `ensureSuccess(response)` antes do parsing e defaults só em campos opcionais — ver `data.md` |
| Tela fica em branco depois de navegar e ao voltar | Estado de navegação substituiu o estado de conteúdo, e o `BlocBuilder` caiu no branch padrão | Com `push`, navegue direto na View; estado de navegação só quando a View é descartada — ver `navigation.md` |
| Teste de View lança `StateError: Object/factory not found` | O mock foi passado por `BlocProvider.value`, mas a View resolve o Cubit no `AppInjector` | Registrar o mock no `AppInjector` no `setUp` e `await reset()` no `tearDown` — ver `testing.md` |
| `MissingStubError` no primeiro `pump` de um teste de View | Método chamado no `initState` não foi stubado no `MockCubit` | `when(() => mockCubit.loadX()).thenAnswer((_) async {})` |
| Jank / frames perdidos | `build()` pesado, falta de `const`, rebuilds excessivos | `const` em widgets estáticos; extrair subárvores para `content/` ou `widgets/`; `BlocSelector` para reduzir o escopo do rebuild |
| `Cannot emit new states after calling close` ao sair da tela com requisição em voo | `emit` após `await` em um Cubit já descartado | `if (isClosed) return;` depois do `await`, antes do `emit`; cancelar timers/subscriptions em `close()` |
| Busca mostra resultado de uma consulta antiga | Resposta atrasada da consulta anterior chegou depois da mais nova | Guardar a última query e descartar resultado divergente — ver debounce em `view-model.md` |
| Rota quebra com `type 'Null' is not a subtype of type 'XEntity'` ao abrir por deep link ou dar refresh no web | `state.extra as XEntity` — `extra` só existe em navegação interna | ID no path + `switch (state.extra)` tratando ausência — ver `navigation.md` |
| `An InputDecorator... cannot have an unbounded width` | `TextField` dentro de `Row` sem largura | Envolver o campo em `Expanded`/`Flexible` |
| `Incorrect use of ParentData widget` | `Expanded` fora de `Flex` ou `Positioned` fora de `Stack` | Mover o widget para filho direto do pai que fornece o ParentData correto |
| `RenderBox was not laid out` | Sintoma; a primeira exceção do stack explica a constraint quebrada | Corrigir a primeira mensagem, não o `RenderBox` final |
| `type 'List<dynamic>' is not a subtype of 'List<X>'` | JSON dinâmico não convertido | `(json['items'] as List<dynamic>).cast<Map<String, dynamic>>()` antes do `fromJson` |
| `Null check operator used on a null value` | `!` aplicado em resposta, rota ou estado nullable | Tratar `null` com `?.`/`??` e validar `late`; não espalhar `!` |
| `DioException [connectionTimeout]` ou `connectionError` | Timeout ou rede indisponível | Mapear `DioExceptionType` para `NetworkException` no RepositoryImpl |
| `Target of URI doesn't exist: package:flutter_gen/...` | Import de pacote sintético removido | Usar `synthetic-package: false`, `flutter generate: true` e importar o arquivo gerado em `lib/l10n/` |
| `The getter 'foo' isn't defined` após editar ARB | Geração não executada ou chave ausente | Corrigir todos os ARBs e rodar `flutter gen-l10n` |
| `use_build_context_synchronously` | `context` usado depois de `await` | Retornar cedo se `!context.mounted` antes de navegar ou exibir SnackBar |
| `setState() called after dispose()` | Callback assíncrono terminou depois de desmontar o widget | Verificar `mounted` antes de `setState`, ou cancelar o recurso em `dispose()` |
| `WillPopScope` deprecated ou back gesture quebrado | API antiga de interceptação de back | Migrar para `PopScope(canPop:, onPopInvokedWithResult:)` |
| `withOpacity` deprecated | API de cor descontinuada no SDK atual | Usar `color.withValues(alpha: value)` |

Para travamento de UI durante processamento pesado, use a skill `flutter-isolates`.
Para erro de `flutter gen-l10n`, placeholder divergente entre ARBs ou delegate ausente, use `flutter-setup-localization`.

---

## Overflow de layout (`RenderFlex overflowed by N pixels`)

Overflow é sintoma de **tamanho disponível**, não de widget errado: o mesmo `build()` que cabe no
simulador do dev estoura em tela estreita, em landscape, com o teclado aberto ou com fonte de
acessibilidade ampliada. Corrigir verificando um único tamanho é o mesmo que não ter corrigido.

| Sintoma | Causa provável | Recovery |
|---|---|---|
| `RenderFlex overflowed ... on the right` | `Row` com `Text` longo — o `Row` não impõe constraint de largura ao filho | `Expanded`/`Flexible` no `Text` + `overflow: TextOverflow.ellipsis`; `Wrap` quando os itens podem quebrar linha |
| `RenderFlex overflowed ... on the bottom` | `Column` mais alta que a tela em aparelho pequeno ou em landscape | `SingleChildScrollView` na `Column`, ou `Expanded` na seção que deve encolher |
| Overflow aparece só ao focar um campo | O teclado reduz a altura disponível e a `Column` não rola | `SingleChildScrollView` + `resizeToAvoidBottomInset: true` (default); `MediaQuery.viewInsetsOf(context).bottom` para padding extra |
| Overflow só com fonte grande | Altura fixa (`SizedBox(height:)`, `Container(height:)`) dimensionada para `textScaler` 1.0 | Trocar altura fixa por `Padding`/`ConstrainedBox(minHeight:)` e deixar o texto definir a altura |
| `Vertical viewport was given unbounded height` | `ListView` dentro de `Column` sem constraint de altura | `Expanded` em volta do `ListView`, ou `shrinkWrap: true` quando a lista é curta |
| Overflow só em tablet/desktop | Largura fixa em pixels ou conteúdo esticado sem largura máxima | `ConstrainedBox(maxWidth:)` no conteúdo de leitura; breakpoints — ver skill `flutter-adaptive-ui` |

**Não resolva com `OverflowBox`, `ClipRect` ou `FittedBox` genérico** — eles apagam a faixa listrada
sem devolver o conteúdo ao usuário: o corte continua, agora silencioso.

### Verificação obrigatória depois de corrigir

Toda correção de overflow é validada em mais de um tamanho:

1. **Estreita** — 320×568 lógicos (iPhone SE) em portrait.
2. **Larga** — largura ≥ 840 lógicos (iPad/desktop).
3. **`textScaler` ampliado** — 1.5× no mínimo; 2.0× em telas com texto denso.
4. **Landscape na tela estreita**, quando a tela permite rotação.

Cubra ao menos os itens 1 e 3 com widget test (`tester.view.physicalSize` e
`MediaQuery.withClampedTextScaling` — ver `testing.md`), porque são os que regridem em silêncio.

Para entender **por que** o filho recebeu aquele tamanho (modelo de constraints do Flutter), leia
`references/layout-constraints.md` da skill `flutter-adaptive-ui`.
