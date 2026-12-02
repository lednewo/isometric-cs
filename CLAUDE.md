# isometric-cs

> **Antes de qualquer modificação, leia [`docs/visao-do-projeto.md`](docs/visao-do-projeto.md).** Ele descreve o jogo (Flutter + Three.js em WebView, 5x5 com bomba), a divisão JS/Flutter, as regras e os princípios. Ele prevalece sobre o texto abaixo, que é uma semente herdada do repositório `instructions-ia`.

# instructions-ia (semente herdada)

Repositório central em Bash e Markdown que distribui skills e arquivos-semente de contexto para Claude Code, GitHub Copilot e Codex/Agents; não contém uma aplicação Flutter.

## Stack

- Bash com `set -euo pipefail` nos scripts de sincronização
- Markdown para instruções, skills e documentação; JSON para configuração e lock de origem
- Distribuição por `git clone --depth 1` e `rsync -a --delete`
- Sem framework, manifesto de dependências ou gerenciador de pacotes

## Arquitetura

`.claude/skills/` é a fonte de verdade das 15 skills. `sync-instructions.sh` espelha o catálogo completo para as três plataformas; `sync-brain.sh` espelha apenas `brainstorming`, `flow`, `flow-init`, `writing-plan` e `executing-plan`. Os arquivos-semente são copiados apenas quando ausentes no projeto destino.

## Estrutura

- `.claude/skills/` — fonte editável do catálogo distribuído
- `.github/skills/` — espelho para GitHub Copilot
- `.agents/skills/` — espelho para Codex/OpenAI Agents
- `AGENTS.md`, `CLAUDE.md`, `.github/copilot-instructions.md` — arquivos-semente para projetos destino
- `docs/flow/` — documentação local dos fluxos deste repositório; não participa do sync
- `skills-lock.json` — origem e hash de skills importadas de terceiros
- `scripts/` — scripts utilitários do projeto (change_app_name, change_icons, create_project)
- `sync-instructions.sh` — sincronização completa e autoatualização do próprio script
- `sync-brain.sh` — sincronização das cinco skills de raciocínio, documentação e entrega

## Comandos

- `./scripts/change_app_name.sh --base-name "Nome" --all` — atualiza nome do app nos flavors
- `./scripts/change_icons.sh --all` — gera ícones do app para os flavors
- `./scripts/create_project.sh` — cria novo projeto a partir do repositório base
- `./sync-instructions.sh` — sincroniza o catálogo completo e cria arquivos-semente ausentes
- `./sync-brain.sh` — sincroniza somente as cinco brain skills
- `bash -n sync-instructions.sh sync-brain.sh` — valida a sintaxe dos scripts sem executá-los
- `diff -qr .claude/skills .github/skills` — verifica drift no espelho do Copilot
- `diff -qr .claude/skills .agents/skills` — verifica drift no espelho do Codex/Agents
- `/flow <nome>` — cria ou atualiza um flow em `docs/flow/`
- `/flow-init` — regenera o mapa estrutural e o inventário de flows

## Convenções

- Edite skills somente em `.claude/skills/<skill>/`; nunca altere os espelhos diretamente
- Registre skills externas em `skills-lock.json` com origem e hash calculado
- Trate `name` e `description` do frontmatter como API de ativação; inclua gatilhos explícitos
- Escreva o conteúdo autoral em português, salvo material externo mantido no idioma de origem
- Ao atualizar documentação de flow, preserve rastreabilidade (`source_commit`, `source_state`, `verified_at` e `status`)

## Gotchas

- `rsync --delete` remove dos espelhos qualquer arquivo ausente na fonte
- `sync-instructions.sh` substitui a si mesmo pela versão clonada, sem checksum ou etapa de revisão
- Os arquivos-semente propagam para novos consumidores; mudanças neles não são documentação local descartável
- O clone usa SSH (`git@github.com:ANL-Software/flutter-instructions-ia.git`) e depende de credenciais configuradas
- O `README.md` é a referência humana do catálogo; mantenha seus exemplos alinhados aos scripts e diretórios reais

## Não fazer

- Não edite `.github/skills/` nem `.agents/skills/`
- Não rode os scripts de sync esperando preservar alterações locais nos diretórios espelhados
- Não trate este repositório como app Flutter nem aplique sua arquitetura de payload à estrutura do hub
- Não crie arquivos Markdown manualmente em `docs/flow/`; use `/flow` ou `/flow-init`
- Não invente prompts ou rules ausentes, como `.github/prompts/` ou `architecture.instructions.md`

## 📖 Documentação de Flows

Para qualquer feature ou fluxo, verifique a pasta `./docs/flow/`: leia os títulos dos arquivos `.md` disponíveis e, se algum for relevante para a tarefa atual, leia-o antes de implementar ou debugar. Use `/flow <nome>` para criar ou atualizar flows individuais.

## 🧪 Teste funcional

Após implementar, não execute o projeto para validar o resultado (rodar o app, emulador/simulador, dispositivo físico, servidor local, screenshots ou interação simulada). Teste funcional/visual é responsabilidade do usuário.

- Limite a verificação a análise estática, build/compile e testes automatizados
- Ao concluir, liste objetivamente o que o usuário deve testar manualmente
- Não pergunte se deve executar o projeto — só faça isso se o usuário pedir explicitamente
