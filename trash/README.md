# trash — ideias para reciclar

Ideias que foram construídas, testadas e **saíram do jogo** porque não
deram certo do jeito que estavam. Elas não foram descartadas: ficam aqui
para serem melhoradas e, quando fizer sentido, voltarem para o jogo.

Nada desta pasta é carregado pelo app, pela WebView ou pelos testes
(`node --test test/webview/*.js` só lê `test/webview/`).

## Como cada ideia fica guardada

Uma pasta por ideia, com:

- `README.md` — o que era, por que saiu, o que funcionou, o que precisa
  melhorar e **como trazer de volta**;
- `*.patch` — o commit inteiro da ideia (`git show <commit> --binary`), que dá
  para reaplicar com `git apply` ou trazer com `git cherry-pick <commit>`;
- cópias dos arquivos principais, para ler sem aplicar o patch;
- `imagens/` — esboços e capturas de tela.

## Ideias

| Ideia | Saiu em | Resumo |
| --- | --- | --- |
| [Mapa Praia](mapa-praia/README.md) | 05/12/2026 | Rio com balsas no lado da defesa, riacho com pontes no lado do ataque, coqueiros e gaivotas. |
| [Arte do Rebites v1](rebites-arte-v1/README.md) | 06/12/2026 | Primeira arte da seleção: proporção de caricatura (cabeça grande), mãos simples. |
| [Rebites masculino (v2)](rebites-arte-v2/README.md) | 06/12/2026 | Rebites como engenheiro: barba curta, braços fortes, abafador vermelho. Virou a engenheira de cabelo cacheado. |
| [Rebites engenheira (v3)](rebites-arte-v3/README.md) | 06/12/2026 | Engenheira de cabelo longo e cacheado, regata e colete aberto. Virou o monstro de concreto. |
