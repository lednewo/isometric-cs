# Regras de teste — colar no CLAUDE.md do projeto

Este bloco carrega em toda sessão, então fica curto de propósito. A skill `flutter-testing` tem o
detalhe; aqui ficam só as proibições que precisam estar sempre em contexto.

---

## Testes

**Antes de implementar:** escreva os critérios de aceite (incluindo caminhos de erro) e confirme comigo.
Depois escreva o teste falhando. Só então a implementação.

**Antes de dizer "pronto":** rode `./scripts/check.sh` e mostre a saída. Sem isso, a feature não está
pronta — está escrita. Editou depois do verde? Rode de novo: a verificação vale para o estado em que rodou.

**E antes disso, no núcleo de negócio:** quebre uma linha da implementação de propósito, confirme que o
teste fica vermelho, desfaça. Teste que continua verde com a implementação quebrada não protege nada.

**Quando um teste falhar**, investigue nesta ordem: a implementação está errada → o critério de aceite
era ambíguo → o teste está errado. Se concluir que o teste é que está errado, pare e me explique por que
a expectativa original era inválida antes de alterar qualquer asserção.

**Três tentativas, depois eu.** Se a mesma checagem continuar vermelha após três correções, pare e me
traga: o que falha, o que cada tentativa mudou e a sua hipótese. Não tente uma quarta.

**Proibido para fazer a suíte passar:**
- alterar a asserção para casar com o output atual
- `skip: true`, `// ignore:`, `expect(true, isTrue)`, remover teste em silêncio, retry até passar
- `flutter test --update-goldens` (regravar golden é decisão minha — mostre o diff)
- baixar o threshold de cobertura, afrouxar `analysis_options.yaml` ou mexer em `scripts/check.sh` e no CI
  na mesma mudança que eles avaliam
- `await Future.delayed(...)` dentro de teste (use `fakeAsync` ou `tester.pump(Duration(...))`)

**Teste flaky:** ache a causa raiz. Se não achar, apague o teste e me diga o que ele cobria — não pule,
não coloque espera, não rode de novo até passar.

**Ao escrever teste:**
- `mocktail`, nunca `mockito` (codegen quebra)
- fake em memória em vez de mock, quando o que importa é estado
- `verify(...).called(1)` nunca como única asserção
- cubra os quatro estados: sucesso, erro, vazio, carregando
- cubra as bordas: lista vazia, null, timeout, offline, JSON malformado, widget desmontado durante await
- critério de aceite que atravessa telas ganha um teste de fluxo: app real, fake só na borda de I/O
- regra com "sempre"/"nunca" (JSON ida e volta, total não negativo) ganha property test
- nada de I/O real, `DateTime.now()` ou `Random()` sem injeção

**Ao entregar:** liste cada critério de aceite com o teste que o prova, o que não foi verificado e o que
eu preciso testar à mão.

**Bug que escapou ou erro repetido:** teste de regressão antes do fix, e me proponha a regra que impede a
volta (item de checklist, linha aqui ou lint).

**Me avise explicitamente** — não trate como coberto pela suíte — ao mexer em: `pubspec.yaml`
(dependência nova), permissões do Android/iOS, auth/cripto/storage de token, migrations de banco local,
endpoint novo, ou nas próprias regras de verificação (gauntlet, CI, hooks, este bloco).
