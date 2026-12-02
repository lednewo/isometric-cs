# Montando o gauntlet

O cerco automatizado que decide se o código do agente passa. Objetivo: nenhuma implementação quebrada
consegue chegar ao merge sem que alguém tenha lido a saída vermelha.

Índice:
- [Ordem de execução](#ordem-de-execução)
- [Análise estática](#análise-estática)
- [Cobertura com threshold](#cobertura-com-threshold)
- [Métricas de código](#métricas-de-código)
- [Mutation testing](#mutation-testing)
- [Teste flaky](#teste-flaky)
- [Suíte lenta](#suíte-lenta)
- [CI](#ci)
- [Gauntlet fora do alcance da mudança](#gauntlet-fora-do-alcance-da-mudança)
- [Gate de fim de sessão](#gate-de-fim-de-sessão)
- [Medir se a verificação funciona](#medir-se-a-verificação-funciona)
- [Poda](#poda)
- [Instalando num projeto existente](#instalando-num-projeto-existente)

## Ordem de execução

Do mais barato para o mais caro — falha cedo economiza minutos por rodada:

1. `dart format --set-exit-if-changed lib test`
2. `dart fix --dry-run` e, com decisão explícita, `dart fix --apply`
3. `flutter analyze --fatal-infos --fatal-warnings`
4. `flutter test --coverage`
5. threshold de cobertura
6. métricas (complexidade, dependências não usadas)
7. integration test (só no CI, ou antes de release)

`assets/check.sh` faz de 1 a 5.

A mesma lógica vale entre o local e o compartilhado: o gauntlet roda na máquina do agente **antes** do
push. CI e revisão de PR são fila comum; um push sem verificação local gasta o tempo de todo mundo com um
erro que o autor acharia sozinho em um minuto.

## Análise estática

`assets/analysis_options.yaml` traz a configuração pronta. As promoções a `error` que mais importam:

- **`unawaited_futures`** — `Future` sem `await` é a fonte mais comum de bug silencioso em código gerado:
  a operação parece ter acontecido, o estado atualiza fora de ordem, e o teste passa por sorte de timing.
- **`avoid_dynamic_calls`** — chamada em `dynamic` só quebra em runtime, quase sempre no dispositivo do
  usuário.
- **`missing_required_param`**, **`invalid_use_of_protected_member`** — em Flutter, warning aqui vira
  crash.
- **`use_build_context_synchronously`** — usar `context` depois de um `await` sem checar `mounted` é
  crash clássico pós-navegação.

Exclua sempre código gerado (`*.g.dart`, `*.freezed.dart`, `*.mocks.dart`) do analyzer e da cobertura.

Não use `// ignore:` em código autoral para esconder uma falha de análise. Se uma exceção for inevitável,
limite-a no `analysis_options.yaml`, explique o motivo e mantenha uma regra estreita.

Para excluir trechos da cobertura, use somente quando o trecho é realmente impossível de executar no teste e
registre a razão:

```dart
// coverage:ignore-line — fallback de plataforma impossível no host do CI
return PlatformDispatcher.instance.locale;

// coverage:ignore-start
// bootstrap gerado pelo plugin, exercitado apenas no device
// coverage:ignore-end
```

`// coverage:ignore-file` é aceitável para um arquivo inteiro gerado ou exclusivamente de bootstrap, nunca
para uma feature só porque ela ainda não tem testes.

## Cobertura com threshold

```bash
flutter test --coverage
```

Gera `coverage/lcov.info`. Para impor um mínimo, duas opções sem dependência exótica:

```bash
# opção A — Very Good CLI
dart pub global activate very_good_cli
very_good test --min-coverage 80

# opção B — lcov puro
lcov --remove coverage/lcov.info \
  '**/*.g.dart' '**/*.freezed.dart' '**/generated/**' \
  -o coverage/lcov_clean.info
genhtml coverage/lcov_clean.info -o coverage/html
lcov --summary coverage/lcov_clean.info
```

Trate 80% como piso administrativo, não como meta. Cobertura mede linhas executadas, não comportamento
verificado — 100% de cobertura com `verify(...).called(1)` em tudo não prova nada. A pergunta que vale é
sempre a do fim de `antipadroes.md`.

Faça o threshold subir junto com o projeto, nunca descer. Se o agente propuser baixar o mínimo para fazer
o CI passar, isso é um sinal de que a suíte nova é fraca.

## Métricas de código

```yaml
# analysis_options.yaml
dart_code_metrics:
  metrics:
    cyclomatic-complexity: 15
    number-of-parameters: 5
    maximum-nesting-level: 4
    source-lines-of-code: 100
  rules:
    - avoid-unused-parameters
    - no-empty-block
    - prefer-conditional-expressions
```

```bash
dart run dart_code_metrics:metrics analyze lib
dart run dependency_validator          # dependência declarada e não usada
```

Complexidade alta num arquivo escrito por agente costuma indicar que ele resolveu o caso com camadas de
`if` em vez de mudar a modelagem — vale pedir refactor antes de testar.

## Mutation testing

É a única técnica que mede a **qualidade** das asserções, não a quantidade de linhas cobertas: ela altera
a implementação de propósito (inverte condição, troca operador, remove chamada) e verifica se algum teste
fica vermelho. Mutante sobrevivente = teste que não protege nada.

Em Dart existe o pacote `mutation_test` no pub.dev. É bem menos maduro que Stryker (JS) ou PIT (Java) e é
lento, então rode pontualmente:

```bash
dart pub global activate mutation_test
mutation_test lib/domain/ --builder=flutter
```

Escopo recomendado: só o núcleo de negócio (cálculos, regras, máquinas de estado), fora do CI de PR —
num job noturno ou manual.

## Teste flaky

Flaky corrói a confiança na suíte mais rápido que teste ausente, porque ensina o time a reexecutar até
passar. Para caçar:

```bash
flutter test --test-randomize-ordering-seed=random   # acoplamento entre testes
for i in {1..10}; do flutter test test/suspeito_test.dart || break; done
```

Causas quase sempre são as mesmas: `DateTime.now()` sem `Clock`, `Random()` sem seed, `Future.delayed`,
estado global entre testes, e dependência de ordem. Todas têm conserto em `padroes-de-teste.md`.

Três saídas são proibidas, porque todas mantêm o teste na suíte sem que ele signifique nada: `skip`,
`sleep`/`Future.delayed` para "dar tempo", e retry até passar (`--retry`, `retry:` no teste, laço no CI).
Ou acha a causa raiz e conserta, ou apaga — e, ao apagar, registra na entrega o que o teste cobria e por
que saiu, para a lacuna ficar visível e alguém decidir se vale reescrever. `skip` acumulado vira suíte
morta; teste apagado com registro vira pendência conhecida.

## Suíte lenta

Lentidão é defeito da verificação, não incômodo. Com a suíte lenta o agente passa a rodá-la a cada lote
maior de mudanças, e quando ela fica vermelha já não dá para saber qual das dez edições causou.

- No loop de desenvolvimento, rode o arquivo em que está trabalhando; a suíte completa, antes de declarar
  pronto.
- Unit em Dart puro deve dominar o tempo total. Se um punhado de testes concentra a demora, quase sempre é
  `pumpAndSettle` esperando animação, `Future.delayed` real ou I/O de verdade — conserte a causa.
- O que é pesado por natureza (integration test, mutation testing, property com muitas rodadas) sai do
  caminho do PR e vai para `--full`, job noturno ou pré-release — mas roda, com dono e com alerta.

## CI

`assets/ci.yml` traz um workflow de GitHub Actions pronto. Pontos que importam:

- Rodar em todo PR, com o job marcado como obrigatório para merge. Gauntlet que não bloqueia merge é
  decoração.
- Fixar a versão do Flutter (`flutter-version: 'x.y.z'`, sem `channel: master`) — senão a suíte quebra
  sozinha num dia qualquer.
- Cache do pub para o tempo não explodir.
- Golden test em um único sistema operacional.
- Integration test em job separado, não bloqueante no PR se for lento — ou só no merge para `main`.

## Gauntlet fora do alcance da mudança

Se a mudança consegue alterar o check que a julga, o check está quebrado. Um agente pressionado a ficar
verde tem três atalhos à mão: baixar o `MIN_COVERAGE`, rebaixar uma regra do `analysis_options.yaml` e
tirar um passo do `check.sh`. Os três passam no CI se o CI usar a versão que veio no próprio PR.

`assets/ci.yml` fecha essa porta: em pull request, antes de rodar o gauntlet, ele restaura
`scripts/check.sh` e `analysis_options.yaml` **da branch base**. O PR é julgado pelas regras que já
estavam aprovadas, não pelas que ele mesmo trouxe.

Consequências a conhecer:

- Um PR que endurece ou corrige o gauntlet só passa a valer depois do merge. É o comportamento desejado:
  mudança de regra é um PR à parte, revisado por uma pessoa.
- O primeiro PR que instala o gauntlet não tem versão na base; o passo percebe e usa a do PR.
- O workflow em si (`.github/workflows/`) ainda vem do PR. Proteja com `CODEOWNERS` exigindo revisão
  humana para `.github/`, `scripts/check.sh`, `analysis_options.yaml` e os arquivos de instrução do agente
  (`CLAUDE.md`, `AGENTS.md`).

No trabalho local a regra é de conduta: não alterar esses arquivos na mesma mudança que eles avaliam, e
sinalizar ao usuário quando for preciso mexer neles.

## Gate de fim de sessão

Regra escrita em `CLAUDE.md` é lembrete; hook é garantia. `assets/gate-hook.sh` é um hook `Stop` do
Claude Code: quando o agente tenta encerrar com Dart alterado e ainda não verificado, o hook roda
`scripts/check.sh`.

Instalação: copie para `scripts/gate-hook.sh`, `chmod +x`, e registre em `.claude/settings.json`:

```json
{
  "hooks": {
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "\"$CLAUDE_PROJECT_DIR\"/scripts/gate-hook.sh",
            "timeout": 600
          }
        ]
      }
    ]
  }
}
```

O modo vem da variável `GAUNTLET_GATE`, e a ordem de adoção importa:

| Modo | O que faz | Quando usar |
|---|---|---|
| `off` | nada | desligar sem desinstalar |
| `observe` (padrão) | roda e registra em `.dart_tool/gauntlet-gate/gate.log` o que teria bloqueado; não interfere | primeiro, por alguns dias |
| `enforce` | devolve a falha ao agente e impede o encerramento | depois de revisar o log |

Comece em `observe`. Gate novo ligado direto em `enforce` bloqueia por motivo errado (lcov ausente,
suíte já vermelha antes da sessão, teste flaky antigo) e o time aprende a desligá-lo. Leia o log, elimine
os falsos positivos, e só então troque para `enforce` no bloco `env` do `settings.json`.

Duas decisões de desenho que valem manter se você adaptar o script:

- **Saída de emergência.** Depois de dois bloqueios na mesma sessão o gate libera e registra. Sem isso,
  uma falha que o agente não consegue resolver o prende num laço sem fim; com isso, a terceira parada é a
  hora de ele reportar a falha ao humano — a mesma regra de três rodadas do SKILL.md.
- **Verificação carimbada no estado do código.** O hook guarda a impressão digital do estado que passou
  (commit + alterações em Dart) e não roda de novo enquanto ela não mudar. Aprovação de um estado antigo
  não vale para o atual, e reverificar o que não mudou só gasta tempo.

O hook é específico do Claude Code. Em Copilot e Codex a regra equivalente fica no arquivo de instruções
e no CI.

## Medir se a verificação funciona

Cobertura mede o código. Estas três medem a suíte:

- **Bug que escapou.** Todo defeito que chegou ao usuário é uma falha da verificação antes de ser uma
  falha do código. Ao corrigir, anote qual camada deveria ter pego. Se a resposta se repete ("não havia
  teste de fluxo", "ninguém testou dado antigo"), é ali que a suíte precisa crescer.
- **Mutantes sobreviventes** no núcleo de negócio (seção de mutation testing). É o único número que diz
  se as asserções distinguem código certo de código errado.
- **Alarme falso.** Quantas vezes o gauntlet ficou vermelho sem haver defeito — flaky, golden sensível a
  plataforma, lint barulhento. Alarme falso frequente ensina a ignorar o vermelho, e aí os verdadeiros
  passam junto.

Ao endurecer a verificação, pare quando a próxima regra só estiver pegando o caso específico que a
motivou. Regra moldada num único incidente gera ruído em todos os outros.

## Poda

Suíte, checklist e arquivos de instrução só crescem se ninguém cortar, e cada linha a mais custa tempo de
execução ou atenção em toda sessão. Numa rotina periódica (ou ao tocar na área):

- teste que quebra exatamente pelas mesmas mutações que outro → fique com o mais legível;
- teste diferencial e código `legacy*` de migração já aprovada → apague juntos;
- item de checklist ou regra do `CLAUDE.md` que virou lint ou passo do gauntlet → remova o texto, a
  máquina já garante;
- regra que ninguém lembra por que existe e que não dispara há meses → pergunte ao dono e remova;
- fixture órfã em `test/fixtures/`.

Proponha a poda ao usuário com a lista do que sai e por quê; não apague teste em silêncio.

## Instalando num projeto existente

Projeto legado sem testes trava se você exigir 80% de cara. Sequência que funciona:

1. Ligue `dart format` e o analyzer **sem** as promoções a `error`, e corrija o que aparecer.
2. Ative as promoções uma por vez, começando por `unawaited_futures`.
3. Defina o threshold de cobertura no valor atual do projeto (mesmo que seja 12%) e trave a queda:
   cobertura só pode subir. Isso já impede que código novo entre sem teste.
4. Escreva teste primeiro para o núcleo de negócio e para os bugs que já apareceram em produção — cada
   bug corrigido ganha um teste de regressão antes do fix.
5. Suba o threshold conforme a suíte cresce.
6. Com o gauntlet estável, instale o gate de fim de sessão em `observe` e só depois em `enforce`.

Nunca proponha uma varredura escrevendo teste para o código inteiro de uma vez: gera centenas de testes
decorativos, infla a cobertura e não pega nada.
