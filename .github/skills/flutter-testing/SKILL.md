---
name: flutter-testing
description: Estratégia e implementação de testes em Flutter/Dart para validar código escrito por agentes de IA sem revisão linha a linha — testes unitários, de widget, de fluxo, property, diferencial, golden e integração, mocks com mocktail, checklist acionado pelo diff, análise estática rígida, cobertura e CI. USE SEMPRE que o usuário pedir para escrever, revisar ou corrigir testes em Flutter/Dart; pedir para "garantir que funciona", "validar a implementação", "provar que o refactor/migração não mudou nada", "criar suíte de testes", "configurar CI do app"; reclamar de teste flaky, teste que não pega bug, bug que escapou ou cobertura baixa; ou quando você mesmo for implementar uma feature Flutter e precisar provar que ela funciona. Use também quando o usuário falar em testabilidade, mock, golden test, widget test, integration_test, E2E, property-based testing, mutation testing ou análise estática em projeto Flutter — mesmo sem a palavra "teste". NÃO use em mudança que não altera comportamento (padding, cor, string, asset, renomeação, typo), em projeto sem código Dart, nem para pergunta conceitual sobre testes que não vai virar código.
metadata:
  version: "1.2.0"
  last_modified: 2026-11-17
  min_flutter: "3.35"
  example_prompt: "Crie testes de widget para uma lista longa com fonte ampliada e cobertura"
---

# Flutter Testing

Testes aqui não servem para "ter cobertura". Servem para substituir a leitura linha a linha do código
implementado por um agente. Se a suíte é fraca, ninguém revisou nada — só deixou de verificar.

Isso muda a prioridade: **um teste que não consegue falhar é pior que teste nenhum**, porque produz
confiança falsa. Todo teste escrito sob esta skill precisa passar num critério simples: *se eu quebrar
a implementação de propósito, esse teste fica vermelho?*

E muda o papel do humano: ele deixa de ler cada diff e passa a **definir o que é "pronto" e revisar a
evidência**. O fluxo abaixo existe para produzir essas duas coisas — critério de aceite no começo,
evidência no fim — e para que só o que falhou precise de olho humano.

## Fluxo de trabalho

### 1. Escrever o critério de aceite antes do código

Antes de implementar qualquer coisa, escreva o comportamento esperado em linguagem natural, do ponto de
vista do usuário e incluindo os caminhos ruins. Esse texto é a única parte que o humano precisa revisar
de verdade — e é a régua contra a qual a entrega será julgada no passo 10.

```gherkin
Cenário: token expirado durante sync
  Dado que o usuário está logado com token expirado
  Quando o app tenta sincronizar
  Então deve tentar refresh uma única vez
  E se o refresh falhar, deslogar e navegar para /login
  E não deve perder os dados locais não sincronizados
```

Mostre os critérios ao usuário e confirme antes de escrever teste ou implementação. Se ele já descreveu
o comportamento na conversa, extraia dali e apenas confirme — não faça o usuário repetir. Se o projeto
tem `docs/flow/` com o fluxo da feature, leia antes: ele já lista telas, ordem de chamada e regras, e
critério que contradiz o flow é sinal de ambiguidade para resolver agora, não depois.

### 2. Verificar testabilidade antes de escrever o teste

Código não testável gera teste tautológico. Em feature nova isso é decisão de design: defina as costuras
(interface na frente do I/O, dependência pelo construtor) antes da primeira linha. Em código que já existe,
cheque e corrija antes de testar:

- I/O direto (`http`, `SharedPreferences`, `Firebase*`, `path_provider`, `File`) dentro de widget ou de
  lógica de negócio → extraia para uma interface e injete pelo construtor.
- `DateTime.now()`, `Random()`, `Platform.isX` chamados diretamente → injete `Clock` (pacote `clock`),
  `Random` com seed, ou uma abstração de plataforma. Sem isso o teste vira flaky e o "conserto" natural
  do agente é `Future.delayed`, que só esconde o problema.
- Lógica dentro de `build()` ou de `State` → mova para notifier/bloc/use case, testável em Dart puro.
- Singleton acessado por dentro (`GetIt.I<X>()` no meio do método) → receba por parâmetro.
- App que não sobe com dependências injetadas (o `main()` monta tudo por dentro) → separe a raiz do app
  da montagem das dependências. Sem isso não existe teste de fluxo, só integration test em device.

Se a mudança de arquitetura for grande, avise o usuário e proponha o refactor antes de prosseguir —
não escreva teste ruim para contornar código não testável.

### 3. Escolher a camada certa

| Situação | Camada | Peso na suíte |
|---|---|---|
| Regra de negócio, mapper, validação, notifier/bloc | unit em Dart puro | a maior parte |
| Parser, serialização, cálculo, normalização, qualquer regra com "sempre"/"nunca" | property test | junto do unit, no núcleo |
| Estados de tela (loading/error/empty/success), interação | `testWidgets` | uma fatia menor |
| Critério de aceite que atravessa telas (carrinho → pagamento → confirmação) | teste de fluxo: app real, fake só na borda de I/O, em `flutter test` | um por critério crítico |
| Refactor, migração ou troca de pacote que não deve mudar comportamento | teste diferencial contra a implementação antiga | enquanto durar a migração |
| Caminho do dinheiro em device real (plugin nativo, permissão, compra) | `integration_test` | mínimo, fora do loop |
| Componente de design system, regressão visual | golden | pontual, nunca tela inteira |

Duas forças puxam em direções opostas, e a tabela é o equilíbrio entre elas:

- **Teste pequeno é rápido, mas dá para passar com a feature quebrada.** Cada unit test verde e o usuário
  ainda sem conseguir finalizar a compra — porque nem o teste nem quem o escreveu olhou para a tarefa
  inteira. O teste de fluxo é difícil de enganar: ou o usuário chega à confirmação, ou não chega. Por
  isso todo critério de aceite crítico ganha um, mesmo com as peças já cobertas por unit.
- **Teste lento e flaky ensina o agente a rodar de novo em vez de corrigir.** Por isso o fluxo roda em
  `flutter test`, sem device, e o `integration_test` fica só para o que depende de código nativo.

Suba de camada só quando a de baixo não consegue provar o comportamento.

Receitas de código para cada camada: leia `references/padroes-de-teste.md`.

### 4. Escrever o teste — e vê-lo falhar

Padrões inegociáveis:

- **`mocktail`, não `mockito`.** `mockito` exige codegen (`@GenerateMocks` + `build_runner`), passo que
  agente esquece de rodar e que quebra a compilação do teste. `mocktail` é runtime.
- **Prefira fake a mock para estado.** Um repositório em memória testa comportamento; um mock testa que
  você chamou um método.
- **Assere resultado observável**, não chamada interna. `verify(...).called(1)` pode complementar uma
  asserção, nunca ser a única.
- **Cubra os quatro estados** de qualquer operação assíncrona: sucesso, erro, vazio, carregando.
- **Cubra as bordas que o agente ignora**: lista vazia, `null`, timeout, offline, resposta malformada,
  chamada concorrente, cancelamento.
- **Não confie só nos casos que você imaginou.** Quem escreveu o código escolhe as bordas com o mesmo
  viés com que escreveu o código. Onde a regra tem forma de "sempre" ou "nunca" (ida e volta de JSON,
  total nunca negativo, normalizar duas vezes dá no mesmo), escreva a propriedade e deixe entradas
  geradas tentarem derrubá-la.
- **Um `expect` que importa** por teste, com nome que descreve o comportamento — não `'test 1'`. Em teste
  de fluxo, que tem vários passos, cada `expect` leva `reason:` dizendo o passo, para a falha apontar onde
  o usuário travou em vez de um "expected 1, found 0" solto.

Escrito o teste, rode antes de existir implementação. Ele precisa falhar, e falhar **pela razão certa**: a
asserção de comportamento — não `MissingStubError`, import quebrado ou `UnimplementedError`. Teste que já
passa contra código que ainda não existe não está olhando para nada.

### 5. Implementar até ficar verde

Só agora a implementação, e a menor que satisfaz os critérios do passo 1 — não a generalização que você
imagina que vai precisar depois.

Durante o loop, rode só o arquivo em que está trabalhando (`flutter test test/caminho/x_test.dart`). Rodada
curta mantém cada falha colada na mudança que a causou; a suíte inteira fica para o passo 8.

Enquanto o teste está vermelho, o teste é fixo: quem muda é a implementação. Se no meio da implementação
você concluir que a expectativa estava errada, isso é o caso do passo 9 — pare e fale com o usuário, não
ajuste a asserção em silêncio.

### 6. Provar que o teste consegue falhar

Verde não prova nada sozinho — pode estar verde porque a asserção é fraca. No núcleo de negócio (cálculo,
regra, máquina de estado, mapper), faça a checagem à mão antes de seguir:

1. Inverta uma condição ou troque uma constante na implementação.
2. `flutter test` — o teste tem que ficar **vermelho**.
3. Desfaça a quebra.

Se continuou verde com a implementação quebrada, o teste é decorativo: conserte a asserção agora, não
depois. Para rodar isso em escala existe `mutation_test` — lento, pontual e fora do CI de PR, detalhes em
`references/gauntlet-setup.md`.

### 7. Passar o checklist acionado pelo diff

Os bugs que mais escapam não estão no critério de aceite, porque ninguém lembra deles na hora de
escrever: JSON antigo salvo no aparelho sem o campo novo, `emit` depois do `close`, toque duplo no botão,
migration que só roda em quem atualiza. `references/checklist-por-diff.md` guarda essa memória em itens
com **gatilho legível no diff**.

Leia o diff da mudança (`git diff`), abra o checklist e execute **só os itens cujo gatilho casa** —
costumam ser poucos. Item acionado vira teste novo ou vai para a evidência como "verificado, não se
aplica porque…". Não percorra o checklist inteiro: é o gatilho que o mantém barato o bastante para ser
usado em toda mudança.

### 8. Rodar o gauntlet antes de declarar pronto

Nunca diga que a implementação está pronta sem rodar a verificação completa e mostrar a saída:

```bash
dart format --set-exit-if-changed lib test
flutter analyze --fatal-infos --fatal-warnings
flutter test --coverage
```

O resultado vale para o estado exato do código em que rodou. Qualquer edição depois do verde — inclusive
"só um ajuste de nome" — invalida a verificação: rode de novo antes de reportar. E rode aqui, localmente,
antes de qualquer push: CI e revisão são tempo compartilhado, e gastá-los com um erro que o gauntlet local
pegaria em um minuto é desperdício.

A mudança não julga a si mesma. Não altere `scripts/check.sh`, `analysis_options.yaml`, o threshold de
cobertura nem o workflow de CI na mesma mudança que eles vão avaliar. Se uma regra do gauntlet estiver
de fato errada, isso é uma mudança separada, explicada ao usuário e aprovada por ele.

Antes da análise, ofereça `dart fix --dry-run` para mostrar migrações seguras. Só aplique com
`APPLY_FIXES=1` e revisão do diff: `APPLY_FIXES=1 ./scripts/check.sh --apply-fixes`. Nunca aplique fixes
automaticamente em código gerado sem conferir os arquivos incluídos/excluídos.

Se o projeto ainda não tem esse cerco montado (analysis_options rígido, threshold de cobertura, CI, gate
de fim de sessão), ofereça montar — os arquivos prontos estão em `assets/`. Detalhes e métricas avançadas
(complexidade ciclomática, dependência não usada, mutation testing) em `references/gauntlet-setup.md`.

### 9. Quando o teste falhar

A ordem de investigação é sempre: **a implementação está errada** → o critério de aceite estava ambíguo
→ o teste está errado. Nessa ordem.

Isso é a regra mais importante desta skill. Alterar a asserção para casar com o output errado transforma
a suíte em teatro. Se depois de investigar você concluir que o teste é que está errado, **pare e explique
ao usuário** por que a expectativa original era inválida antes de mudar qualquer coisa.

**Três rodadas, depois um humano.** Se a mesma checagem continuar vermelha depois de três tentativas de
correção, pare. A quarta tentativa quase nunca é a que resolve; é a que afrouxa a asserção ou contorna a
regra. Reporte: o que falha (com a saída), o que cada tentativa mudou e por que não resolveu, e qual é a
sua hipótese atual. Falha persistente é exatamente o sinal que diz ao humano onde olhar — escondê-la
desperdiça o único momento em que a atenção dele é necessária.

**Teste flaky tem o mesmo tratamento que bug.** Ache a causa raiz (quase sempre relógio, `Random`,
estado global ou ordem — ver `references/gauntlet-setup.md`). Não vale pular, colocar `sleep`, nem rodar
de novo até passar. Se a causa raiz não aparecer, apague o teste e registre na evidência o que ele cobria
e por que saiu: lacuna declarada é melhor que teste em que ninguém confia.

Proibido para fazer a suíte passar: `skip: true`, `// ignore:`, `expect(true, isTrue)`, remover o teste
em silêncio, afrouxar a asserção, retry até passar, e `flutter test --update-goldens` (regravar golden é
aceitar a regressão visual sem olhar — só o humano decide isso).

### 10. Entregar a evidência

A entrega não é "pronto, os testes passam". É o material que permite ao humano decidir sem abrir o diff.
Use esta estrutura:

```markdown
## Critérios de aceite
- [x] <critério> — `test/caminho/x_test.dart` › "<nome do teste>"
- [ ] <critério não coberto> — <por quê>

## Verificação executada
- Gauntlet: <comando> → <resultado, com a saída relevante>
- Quebra proposital: <o que foi quebrado> → <qual teste ficou vermelho>
- Checklist por diff: <itens acionados e o que cada um virou>

## Não verificado
- <o que ficou de fora e por quê — device real, plugin nativo, visual>

## Teste manual
- <passo objetivo que o usuário deve executar e o que deve ver>

## Precisa de olho humano
- <item da lista abaixo que a mudança tocou, e o motivo>
```

"Não verificado" nunca fica vazio por omissão: se nada foi executado em device, diga. Verificar de verdade
é exercitar a mudança, e o teste de fluxo cobre isso até a borda do código nativo — daí em diante (plugin,
permissão, compra, câmera, aparência real) só o app rodando prova. Respeite as instruções do projeto sobre
quem roda o app: se elas reservam o teste funcional ao usuário, não suba emulador nem `integration_test`
por conta própria; entregue os passos em "Teste manual" e o comando pronto para ele rodar.

### Supressões e código gerado

`// ignore:` não corrige uma implementação e é proibido em código autoral. Se um warning legítimo exigir
exceção, prefira uma configuração estreita no `analysis_options.yaml` e documente o motivo. Arquivos gerados
(`*.g.dart`, `*.freezed.dart`, `*.mocks.dart`) podem ser excluídos pelo analyzer, mas não devem receber edição
manual.

## Fechar o loop: todo erro vira regra

Uma falha corrigida sem deixar rastro vai se repetir na próxima sessão, que não lembra desta. Quando um
bug escapar para o usuário, ou o mesmo tipo de erro aparecer pela segunda vez:

1. **Teste de regressão primeiro**, vermelho contra o código com o bug, antes do fix.
2. **Pergunte por que a suíte não pegou** — faltou camada (não havia teste de fluxo), faltou borda, ou a
   asserção era fraca? A resposta diz o que mais consertar além deste bug.
3. **Transforme em regra onde ela será lida**: se o erro tem gatilho visível no diff, vira item do
   checklist do projeto (`references/checklist-por-diff.md` explica o formato); se é proibição que precisa
   estar em toda sessão, vira linha no `CLAUDE.md`/`AGENTS.md`; se dá para checar por máquina, vira lint
   ou passo do gauntlet — o mais forte dos três, porque não depende de ninguém lembrar.

Proponha a regra ao usuário em vez de escrevê-la por conta própria: regra nasce de padrão (dois casos, não
um) e quem decide o que entra é o dono do código.

E pode: suíte, checklist e arquivos de instrução só crescem se ninguém cortar. Ao tocar numa área, remova
teste redundante (dois testes que quebram exatamente pelas mesmas mutações são um só), teste diferencial
de migração já concluída e regra que nunca mais disparou. Verificação inchada fica lenta, e verificação
lenta deixa de ser rodada.

## Anti-padrões

Agentes produzem um conjunto previsível de testes inúteis: mock da própria classe sob teste, asserção
só de `findsOneWidget`, `Future.delayed` no lugar de `fake_async`, `pumpAndSettle` em tela com animação
infinita, cobertura inflada com teste de getter. Antes de entregar a suíte, releia
`references/antipadroes.md` e verifique se algum deles entrou.

## O que continua exigindo olho humano

Métrica não pega vulnerabilidade nem dependência maliciosa. Sinalize explicitamente ao usuário — dizendo
o motivo, para ele não ter que descobrir no diff — e não trate como coberto pela suíte qualquer mudança em:

- `pubspec.yaml`: toda dependência nova, sem exceção
- permissões em `AndroidManifest.xml` / `Info.plist`
- auth, criptografia, storage de token (`flutter_secure_storage`, keychain)
- migrations de banco local (Drift/Isar/sqflite) — irreversível em produção
- endpoints novos: para onde a requisição está apontando
- o próprio gauntlet: `scripts/check.sh`, `analysis_options.yaml`, threshold de cobertura, workflow de CI,
  hooks e as regras de teste do `CLAUDE.md`/`AGENTS.md`

## Arquivos desta skill

- `references/padroes-de-teste.md` — receitas de unit, widget, fluxo, property, diferencial, golden e
  integration test, com mocktail, fake_async, MockClient e testes de notifier/bloc. Leia ao escrever
  qualquer teste.
- `references/checklist-por-diff.md` — itens de confiabilidade com gatilho no diff e o formato para o
  projeto registrar os próprios. Leia no passo 7 e ao transformar um bug em regra.
- `references/antipadroes.md` — catálogo de testes inúteis com o conserto de cada um. Leia antes de
  entregar a suíte.
- `references/gauntlet-setup.md` — cobertura com threshold, dart_code_metrics, mutation testing,
  teste flaky, gauntlet fora do alcance da mudança e gate de fim de sessão. Leia ao montar ou endurecer a
  verificação de um projeto.
- `assets/analysis_options.yaml` — análise estática rígida, pronta para copiar.
- `assets/check.sh` — o gauntlet num comando.
- `assets/ci.yml` — GitHub Actions rodando o gauntlet em cada PR, julgado pelas regras da branch base.
- `assets/gate-hook.sh` — hook `Stop` do Claude Code que roda o gauntlet ao fim da sessão, em modo
  observe ou enforce.
- `assets/regras-agente.md` — bloco para colar no `CLAUDE.md` do projeto, com as proibições que o agente
  precisa carregar em toda sessão.
