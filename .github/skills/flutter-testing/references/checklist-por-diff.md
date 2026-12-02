# Checklist de confiabilidade acionado pelo diff

Cada item guarda a memória de um tipo de bug que escapa de critério de aceite. Ninguém precisa decorar a
lista: leia o diff, ache os gatilhos que casam e execute só esses itens. Numa mudança comum são de três a
dez.

Índice:
- [Como usar](#como-usar)
- [Dados que sobrevivem ao deploy](#dados-que-sobrevivem-ao-deploy)
- [Assíncrono e ciclo de vida](#assíncrono-e-ciclo-de-vida)
- [Rede e sessão](#rede-e-sessão)
- [Navegação](#navegação)
- [Tela e entrada](#tela-e-entrada)
- [Valores](#valores)
- [Configuração e plataforma](#configuração-e-plataforma)
- [Itens do projeto](#itens-do-projeto)

## Como usar

1. `git diff` (ou o diff do PR) em mãos.
2. Para cada linha das tabelas, o gatilho aparece no diff? Se não, pule sem pensar duas vezes.
3. Item acionado: responda a pergunta com um teste. Se já existe teste que responde, cite-o. Se a pergunta
   não se aplica, diga por quê em uma frase.
4. Leve para a evidência de entrega a lista dos itens acionados e o que cada um virou.

O gatilho é sobre o que o diff **toca**, não sobre o que a feature "é". Uma tela nova que não persiste
nada não aciona o bloco de dados, por mais importante que a tela seja.

## Dados que sobrevivem ao deploy

O código antigo some na atualização; o dado que ele gravou no aparelho fica.

| Gatilho no diff | Pergunta | Check |
|---|---|---|
| Campo adicionado, removido ou renomeado em classe com `fromJson`/`toJson`, adapter Hive, ou qualquer model gravado em `SharedPreferences`/arquivo | O dado gravado pela versão anterior — que não tem o campo novo — ainda carrega? | Teste lendo um JSON fixo no formato antigo. Guarde a fixture em `test/fixtures/`; ela não pode ser gerada pelo `toJson` atual. |
| `schemaVersion` alterado, tabela/coluna nova em Drift/sqflite/Isar | Quem atualiza a partir de cada versão já publicada mantém os dados? | Teste de migration partindo do schema anterior **com linhas dentro**, não de banco vazio. |
| Valor de `enum` adicionado, removido ou reordenado, quando o enum é persistido ou vem da API | Valor desconhecido (de versão mais nova ou do backend) derruba o parse? Índice persistido mudou de significado? | Teste com valor fora do enum caindo num fallback explícito. Persistir por `name`, nunca por `index`. |
| Chave de storage renomeada (`prefs.getString('x')`, chave do secure storage) | O valor que estava na chave antiga é migrado ou o usuário perde sessão/preferência? | Teste com fake de storage pré-carregado na chave antiga. |
| Formato de resposta de endpoint existente passou a ser lido de outro jeito | Resposta em cache ou enfileirada offline no formato antigo ainda é entendida? | Teste alimentando o parser com a fixture antiga. |

## Assíncrono e ciclo de vida

| Gatilho no diff | Pergunta | Check |
|---|---|---|
| `await` novo dentro de `State`, callback de widget ou método que usa `context` depois | O widget pode ter sido desmontado enquanto esperava? | Teste que remove o widget da árvore com o future pendente e espera zero exceção (`tester.takeException()`). |
| `emit(...)` depois de `await` em Cubit/Bloc; `state =` depois de `await` em notifier | O que acontece se a tela fechar antes da resposta? | Teste que chama `close()` com a operação pendente e espera não lançar `StateError`. |
| `StreamSubscription`, `Timer`, `AnimationController`, `TextEditingController`, `FocusNode` ou listener novos | Tem `cancel`/`dispose` correspondente? | Teste de `dispose` com `fakeAsync`: avançar o tempo depois do dispose não dispara callback. |
| Ação nova disparada por botão que chama rede ou grava dado | Dois toques rápidos geram duas compras, dois posts, dois registros? | Teste chamando a ação duas vezes sem esperar a primeira e conferindo o estado final no fake. |
| Duas fontes novas alimentando o mesmo estado (cache + rede, stream + refresh manual) | Resposta antiga que chega depois da nova sobrescreve o dado mais recente? | Teste com `Completer`s resolvendo fora de ordem. |
| `Future` novo sem `await` de propósito (`unawaited`) | O erro dessa operação vai para algum lugar ou some? | Teste fazendo a operação falhar e conferindo que o erro é tratado/registrado. |

## Rede e sessão

| Gatilho no diff | Pergunta | Check |
|---|---|---|
| Interceptor, header de auth, refresh de token ou tratamento de 401 alterados | Três requisições simultâneas com token expirado fazem um refresh ou três? Refresh que falha entra em loop? | Teste com `MockClient` contando chamadas ao endpoint de refresh sob concorrência. |
| Chamada HTTP nova | O que a tela mostra em timeout, offline, 500 e corpo que não é JSON? | Um teste por falha no nível do client, mais o estado de erro na tela. |
| Paginação nova ou alterada | Última página, página vazia, erro no meio e refresh durante o carregamento da próxima funcionam? | Teste do notifier/cubit com fake paginado cobrindo os quatro casos. |
| Retry, fila offline ou reenvio | Executar duas vezes produz o mesmo efeito que uma? | Property de idempotência (ver `padroes-de-teste.md`). |
| Log novo (`print`, `debugPrint`, `log`, logger) perto de request, usuário ou token | Dado pessoal, token ou corpo de request vai para o log? | Teste com logger fake conferindo que o valor sensível não aparece — ou remova o log. |

## Navegação

| Gatilho no diff | Pergunta | Check |
|---|---|---|
| Rota nova ou alterada no router | Abrir a rota direto por deep link, sem passar pelas telas anteriores, funciona? Argumento ausente ou inválido derruba a tela? | Teste de fluxo iniciando o app já na rota, com e sem o parâmetro. |
| `redirect`/guard novo ou alterado | Deslogado, logado e "sessão expirando agora" vão cada um para o lugar certo? Existe combinação que redireciona em círculo? | Teste por estado de sessão conferindo a rota final. |
| `pop`, `go`, `pushReplacement` ou fluxo de várias etapas alterado | Voltar (botão do sistema) no meio do fluxo deixa o estado consistente? Voltar depois de concluir reabre o formulário já enviado? | Teste de fluxo com `tester.pageBack()` nos pontos de decisão. |

## Tela e entrada

| Gatilho no diff | Pergunta | Check |
|---|---|---|
| `ListView`/`GridView`/lista nova | Zero itens, um item e muitos itens: os três têm tela certa? Lista longa usa builder? | Widget test nos três tamanhos; estado vazio com mensagem própria. |
| Texto novo visível ao usuário | Cabe em 320 de largura com fonte em 2×? Está em todos os ARB? | Widget test com tela pequena e `withClampedTextScaling`; `flutter gen-l10n` sem chave faltando. |
| `TextField`/`Form` novo ou validador alterado | Vazio, só espaços, colado com quebra de linha, no limite e acima do limite? Enviar pelo teclado faz o mesmo que o botão? | Teste tabelado no validador + widget test do submit pelos dois caminhos. |
| Widget que depende de dado assíncrono | Os quatro estados (carregando, erro, vazio, sucesso) existem na tela, e o erro tem saída (retry)? | Um widget test por estado. |
| Cor, tema ou asset condicionado a brilho | Modo escuro continua legível? | Golden do componente nos dois temas, se o projeto usa golden. |

## Valores

| Gatilho no diff | Pergunta | Check |
|---|---|---|
| Aritmética com dinheiro, percentual ou arredondamento | Está em centavos (`int`)? O total pode ficar negativo? A soma das parcelas fecha com o total? | Property de invariante sobre entradas geradas. |
| `DateTime` criado, comparado ou formatado | É UTC ou local, e quem lê espera o mesmo? Funciona na virada de dia, mês, ano e horário de verão? | Teste com `withClock` nas viradas; nunca `DateTime.now()` direto. |
| Ordenação, filtro ou busca | Empate, lista vazia, acento e maiúscula se comportam como o critério diz? | Teste tabelado com os casos de borda. |
| Parser, formatador ou normalizador de texto | Ida e volta devolve o original? Aplicar duas vezes muda o resultado? | Property de round-trip e de idempotência. |

## Configuração e plataforma

| Gatilho no diff | Pergunta | Check |
|---|---|---|
| Registro novo no `GetIt` (ou equivalente) | Está registrado antes do primeiro uso em todos os pontos de entrada? Teste que usa o container limpa no `tearDown`? | Teste de fluxo subindo o app do zero; `GetIt.I.reset()` no `tearDown`. |
| Feature flag ou remote config lido | Qual é o comportamento quando o valor não chegou (primeira abertura, offline)? | Teste com a fonte de config vazia conferindo o default. |
| `Platform.isX`, `kIsWeb`, `defaultTargetPlatform` | O outro ramo foi exercitado? | Teste por plataforma via abstração injetada ou `debugDefaultTargetPlatformOverride`. |
| Dependência nova no `pubspec.yaml`, permissão nova | Não há check automático que baste. | Sinalize ao usuário — lista "olho humano" do SKILL.md. |

## Itens do projeto

A lista acima é o ponto de partida genérico. O valor de verdade vem dos itens que o próprio projeto
acumula: cada bug que chegou ao usuário e tem gatilho visível no diff vira uma linha, com a referência do
incidente. Guarde num arquivo do projeto (sugestão: `docs/checklist-confiabilidade.md`) e leia junto com
este.

Formato de um item:

```markdown
### Carrinho salvo antes da v2.3 não tem `couponCode`
- **Gatilho:** diff toca `CartModel`, `cart_storage.dart` ou a chave `cart_v*`
- **Pergunta:** um carrinho gravado sem o campo novo ainda abre?
- **Check:** `test/cart/cart_storage_legacy_test.dart` com a fixture `cart_v2_2.json`
- **Origem:** crash na abertura após a 2.3.0 (issue #214)
```

Critérios para um item entrar:

- **Gatilho legível no diff.** "Cuidado com performance" não é item; "diff adiciona `ListView` com
  `children:` em vez de `builder`" é.
- **Padrão, não caso isolado.** Um bug vira teste de regressão. Só vira item do checklist quando o mesmo
  tipo de erro apareceu duas vezes, ou quando um único caso custou caro o bastante para justificar.
- **Aprovado por quem é dono do código.** Proponha o item; não acrescente por conta própria.

E critérios para sair: item cujo gatilho não dispara há muito tempo, que virou lint ou passo do gauntlet
(a máquina já garante), ou cuja área deixou de existir. Checklist que só cresce vira ruído, e ruído faz o
agente pular a lista inteira.
