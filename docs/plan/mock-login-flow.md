# Fluxo de Login Mockado

> **Objetivo:** Entregar um login demonstrativo com validação, autenticação simulada e navegação até a Home, limitado às camadas de apresentação e configuração do app.

## Contexto

O template inicia no Splash e segue diretamente para a Home. O novo fluxo deve inserir uma tela de login entre essas rotas, usando Cubit sem repository, API, token ou persistência. A interface seguirá o design system existente, terá textos localizados em inglês e português, oferecerá login por e-mail/senha e opções sociais simuladas para Apple e Google. “Esqueci a senha” e “Criar conta” serão apenas ações secundárias na própria tela, sem abrir novos fluxos ou rotas.

## Arquitetura / Escopo

| Arquivo | Ação | Responsabilidade |
|---------|------|-----------------|
| `test/presentation/login/view_model/login_cubit_test.dart` | criar | Definir o contrato dos estados de validação, loading, sucesso e erro do login mockado |
| `lib/presentation/login/view_model/login_state.dart` | criar | Declarar estados imutáveis, erros tipados do formulário e provedores sociais suportados |
| `lib/presentation/login/view_model/login_cubit.dart` | criar | Validar credenciais e simular autenticação por e-mail, Apple ou Google sem dependências externas |
| `lib/presentation/login/widgets/login_form.dart` | criar | Controlar campos de e-mail/senha, visibilidade da senha, botões sociais e ações secundárias |
| `lib/presentation/login/view/login_view.dart` | criar | Orquestrar Cubit, estados, layout e navegação após sucesso |
| `lib/config/inject/app_injector.dart` | modificar | Registrar `LoginCubit` como factory |
| `lib/config/routes/app_routes.dart` | modificar | Declarar a rota de login |
| `lib/config/routes/app_router.dart` | modificar | Associar a rota à `LoginView` |
| `lib/presentation/splash/view/splash_view.dart` | modificar | Direcionar o fluxo inicial para o login |
| `lib/l10n/arb/app_en.arb` | modificar | Adicionar textos e mensagens do login em inglês |
| `lib/l10n/arb/app_pt.arb` | modificar | Adicionar textos e mensagens do login em português |

## Fases

### Fase 1 — Testes do contrato do Cubit

> Os testes vão falhar inicialmente — isso é intencional.

- [x] Criar `test/presentation/login/view_model/login_cubit_test.dart` com cobertura do estado inicial
- [x] Testar validação de e-mail vazio/inválido e senha vazia/curta sem iniciar autenticação
- [x] Testar emissão sequencial de loading e sucesso para `demo@baseapp.com` / `123456`
- [x] Testar emissão sequencial de loading e erro para credenciais válidas no formato, mas diferentes das demonstrativas
- [x] Testar emissão sequencial de loading e sucesso para login social mockado com Apple e Google
- [x] Verificação: `flutter test test/presentation/login/view_model/login_cubit_test.dart` falha pelos contratos/imports de login ainda ausentes, sem erro sintático no próprio teste

### Fase 2 — Estado e Cubit mockado

- [x] Criar `login_state.dart` com `LoginInitial`, `LoginValidationError`, `LoginLoading`, `LoginSuccess` e `LoginError`, além de códigos tipados para erros de campo e do enum de provedor social
- [x] Criar `login_cubit.dart` sem dependências externas, com credenciais demonstrativas constantes, validação local, login social simulado e atraso assíncrono curto
- [x] Garantir que uma nova submissão substitua corretamente erros anteriores e nunca exponha mensagens localizadas dentro do Cubit
- [x] Verificação: `flutter test test/presentation/login/view_model/login_cubit_test.dart` passa sem erros

### Fase 3 — Interface de login

- [x] Criar `login_form.dart` como `StatefulWidget`, gerenciando e descartando controllers, alternando a visibilidade da senha e exibindo botões Apple e Google sem SDKs ou assets externos
- [x] Incluir no formulário os botões “Esqueci a senha” e “Criar conta” como ações secundárias, sem navegação para novas telas
- [x] Criar `login_view.dart` com `SafeArea`, largura máxima para telas amplas, tema existente, credenciais demonstrativas, divisor entre métodos de acesso e `BlocConsumer`
- [x] Mapear códigos de erro do Cubit para mensagens localizadas e bloquear nova submissão enquanto o estado estiver carregando
- [x] Conectar Apple e Google ao login social simulado e navegar para `AppRoutes.home` quando o Cubit emitir `LoginSuccess`
- [x] Adicionar todas as chaves do login nos ARBs inglês e português e regenerar l10n com `flutter gen-l10n`
- [x] Verificação: `dart format --output=none --set-exit-if-changed lib/presentation/login test/presentation/login` e `flutter analyze lib/presentation/login test/presentation/login` passam sem erros. A análise global permanece com o aviso preexistente `depend_on_referenced_packages` em `lib/bootstrap.dart:4`

### Fase 4 — Integração com o template

- [x] Registrar `LoginCubit` como factory em `lib/config/inject/app_injector.dart`
- [x] Adicionar `AppRoutes.login` e a respectiva `GoRoute`
- [x] Alterar o destino concluído do Splash de Home para Login
- [x] Verificação: `flutter analyze --no-fatal-infos` e `flutter test` passam; permanecem 39 testes verdes e apenas o aviso informativo preexistente em `lib/bootstrap.dart:4`

## Critérios de Sucesso

- [x] O Splash direciona para a tela de login
- [x] Campos inválidos mostram mensagens específicas e localizadas
- [x] As credenciais demonstrativas emitem loading e navegam para a Home
- [x] Os botões Apple e Google executam login social simulado e navegam para a Home
- [x] “Esqueci a senha” e “Criar conta” aparecem como botões, sem criar telas, rotas ou lógica adicional
- [x] Credenciais diferentes emitem erro localizado e mantêm o usuário no login
- [x] Não foram criados SDKs sociais, repository, datasource, serviço de autenticação, token ou persistência
- [x] Build/análise estática sem erros
- [x] Todos os testes unitários passando
- [ ] _(manual — feito pelo usuário)_ Validação funcional e visual no app

## Riscos e Mitigações

| Risco | Probabilidade | Mitigação |
|-------|--------------|-----------|
| O atraso do mock tornar os testes lentos ou instáveis | Baixa | Permitir duração injetável no construtor do Cubit, mantendo valor padrão curto para o app e zero nos testes |
| Mensagens do Cubit ficarem acopladas a um idioma | Média | Emitir códigos tipados e traduzi-los apenas na camada de UI |
| O formulário transbordar em telas pequenas ou com teclado aberto | Média | Usar `SingleChildScrollView`, `SafeArea` e largura máxima centralizada |
| Os botões sociais sugerirem integração real inexistente | Média | Identificar o fluxo como demonstrativo na própria tela e manter Apple/Google limitados ao Cubit mockado |

## Rollback

Remover `lib/presentation/login/` e o teste correspondente; depois retirar o registro do Cubit, a rota, as chaves de localização e restaurar o redirecionamento do Splash para `AppRoutes.home`.

## Após a Implementação

> Perguntar ao usuário: "Deseja criar um flow dessa funcionalidade em `./docs/flow/`? Ele documenta o caminho completo do fluxo e serve de referência para futuros planos e revisões."
