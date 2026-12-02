# Visão do projeto: isometric-cs

> **Leia este arquivo antes de qualquer modificação.** Ele descreve o que o projeto é, as decisões que o sustentam e o que não pode ser quebrado. Se uma mudança contrariar algo daqui, pare e confirme com o usuário antes; se a mudança for aprovada, atualize este arquivo junto.

## 1. O que é

Um jogo mobile de tiro tático **5x5 com bomba**, em **câmera isométrica**, inspirado no gênero de "plantar e desarmar a bomba". O jogador controla um agente de uma equipe de 5; os outros 9 são bots. Ataque tenta plantar a bomba em um dos dois bomb sites (A ou B); defesa tenta impedir ou desarmar.

- Plataforma principal: celular (toque: joystick virtual + botões). Teclado/mouse funcionam para teste.
- Offline, single-player contra bots. Sem multiplayer nem servidor por enquanto.
- Mapa, nomes, arte e regras são **originais**: o projeto é do gênero, não uma recriação de um jogo existente (não usar nomes, mapas, personagens, arte ou sons de jogos reais).

## 2. Arquitetura em uma frase

**App Flutter que hospeda uma cena Three.js numa WebView**, seguindo a receita de [`docs/guia-flutter-threejs-webview.md`](guia-flutter-threejs-webview.md):

- **JS = mecanismo do round.** `assets/webview/game.js` é dono de tudo dentro de um round: mapa, movimento, colisão, tiro, vida, bots (A*, visão, reação), bomba, cronômetros, HUD do round e controles de toque. O loop quente nunca cruza a ponte.
- **Modelos 3D dos agentes** ficam em `assets/webview/agent_models.js` (script clássico carregado antes do `game.js`, expõe `AgentModels`): **Faísca, Arpão, Aurora, Névoa e Ferrolho** (low-poly com sombreamento em 3 tons, contorno e animação de caminhada/respiração). Cada equipe tem um de cada; o agente do jogador vem em `startRound.playerAgent` (`faisca`, `arpao`, `aurora`, `nevoa`, `ferrolho`; padrão `faisca`, e no navegador também `?agente=`), e os bots ficam com os outros quatro, que giram a cada round. A cor da equipe aparece num anel no chão. A animação é só visual: o `game.js` mede a velocidade pelo deslocamento do agente, sem mexer na simulação.
- **Arte do mapa** fica em `assets/webview/map_art.js` (script clássico, expõe `MapArt.build(THREE, scene, world, opts)` → `{ update(dt, t) }`; sem ele o `game.js` cai num visual simples). Tema original: **porto industrial**. É só visual: lê `world.rows` e pinta o chão (asfalto, concreto, chapa, terra, zebrado dos sites, setas para A/B, sombra junto às paredes, poças de luz), monta prédios com cor e terraços, cobertura instanciada, enfeites nos telhados e, fora do mapa, cais, água, guindastes e navio; anima gaivotas, ventoinhas, vapor, poeira e luzes. Enfeite 3D nunca fica sobre chão andável (só em tile sólido ou fora do mapa), e coisa alta fica ao norte/oeste para não esconder agentes da câmera.
- **Sons** ficam em `assets/webview/sounds.js` (script clássico, expõe `GameSounds` com data URLs em base64: `fetch` de asset local falha em `file://`). Os originais ficam em `assets/sounds/` (fora do `pubspec`); o cabeçalho do `sounds.js` traz o comando `ffmpeg` que gera cada recorte. O `game.js` toca com Web Audio, liberado no primeiro toque/tecla (autoplay), e suspende em `pause` e em segundo plano.
- **Flutter = política da partida.** Placar, troca de lados, prorrogação, menus, pausa, textos localizados e navegação. Entidade `MatchProgress` (`lib/domain/entities/`) + `MatchCubit` (`lib/presentation/match/view_model/`).

### Ponte (contrato)

Único ponto de saída Flutter → JS: `lib/presentation/match/match_web_gateway.dart`. A tabela do contrato está no doc-comment desse arquivo e é a fonte da verdade.

| Sentido | Mensagem | Payload |
|---|---|---|
| Flutter → JS | `startRound` | `{roundId, playerSide}` |
| Flutter → JS | `pause` / `resume` | — |
| Flutter → JS | `setLabels` | `{chave: texto}` do HUD |
| JS → Flutter | `ready` | — |
| JS → Flutter | `roundEnded` | `{roundId, winner, reason}` |
| JS → Flutter | `error` | `{message}` |

`winner`: `attack` / `defense`. `reason`: `elimination`, `time`, `bomb`, `defuse`. Mudou um lado, atualize o outro **e** os testes dos dois runtimes.

## 3. Regras do jogo (estado atual)

**Partida (Flutter, `MatchProgress`):**
- 6 rounds por metade; depois do round 6 as equipes trocam de função.
- Vence quem fizer 7 rounds. A partir de 6x6, é preciso abrir 2 de vantagem.
- Na prorrogação as funções alternam a cada round.
- O jogador escolhe no menu se começa atacando ou defendendo.

**Round (JS, `CONFIG` em `game.js`):**
- Freeze time 4 s, round 100 s, bomba 40 s depois de plantada, plantar 3 s, desarmar 5 s.
- Ataque vence: elimina a defesa, ou a bomba explode. Defesa vence: elimina o ataque antes da bomba ser plantada, desarma, ou o tempo acaba sem bomba.
- Bomba plantada + ataque todo morto → o round continua (defesa ainda precisa desarmar).
- Uma arma única (pente 25, recarga 2 s), 100 de vida, sem economia/compra.
- **Visão em cone + névoa de guerra.** Cada agente enxerga num cone (jogador mais estreito, `playerFov`; bots `botFov`) até `viewRange`, mais um círculo curto em volta (`nearSense`); paredes e caixas cortam a visão. A equipe compartilha a visão: o inimigo só aparece na tela se algum aliado vivo o enxerga. O chão fora da visão fica escurecido: `visionShape` traça o contorno exato (raios uniformes + raios rentes às quinas de `wallCorners`), o canvas guarda só a máscara com gradiente no fim do alcance, e um shader desfoca a borda na GPU. Com a equipe toda morta, o espectador vê tudo.
- **Som atravessa parede.** Andar gera um passo a cada `stepDistance`; tiros e passos de inimigos fora da visão aparecem como ondas no chão (vermelha para tiro, clara para passo) se estiverem dentro de `shotHearRange`/`stepHearRange` do agente que a câmera segue. Tiro de inimigo não visto não desenha traçante. Passos tocam um som sintetizado na hora (`synthStep`: concreto/asfalto, chapa metálica ou terra, conforme o piso), mais alto quanto mais perto de quem a câmera segue; inimigo alto, aliado discreto, o próprio bem baixo (`AUDIO.step*`). Todo tiro também toca o áudio de disparo: volume pela distância ao agente que a câmera segue, lado esquerdo/direito pela tela e abafado (passa-baixa) com parede no meio. Por enquanto o som é só percepção do jogador: os bots não ouvem.

**Mapa (grade em `buildMapRows`):** sólidos `#` prédio, `x` caixa, `o` barril, `n` contêiner (`SOLID_TILES`); chão `.` concreto, `,` asfalto, `=` chapa, `~` terra, mais `A`/`B`/`T`/`C` (`FLOOR_TILES`). Todo sólido bloqueia passagem, tiro e visão por inteiro (não há cobertura baixa). Áreas: portaria (spawn da defesa) e cais norte, pátio de contêineres (site A), armazém (site B), garagem (spawn do ataque), beco de terra a oeste, praça central e galpões a leste.

Números ficam em `CONFIG`; ajuste de balanceamento se faz ali, não espalhado pelo código.

## 4. Fluxo de telas

`splash` → `menu` (escolha de lado) → `match` (WebView + placar + overlays de fim de round, intervalo, pausa e fim de partida) → volta ao `menu`.

As rotas `login`, `home` e `purchase` e os serviços de HTTP/compra vêm do template e **não fazem parte do jogo**. Não construa sobre eles sem pedido explícito.

## 5. Princípios que não podem ser quebrados

1. **Simulação testável sem navegador.** A parte de simulação de `game.js` (até a seção "Cena") não toca em `THREE` nem em `document`, para rodar em `node --test`.
2. **Um mapa, uma fonte da verdade.** A grade de tiles (`buildMapRows`) gera malha, colisão, A* e linha de visão. Não crie geometria ou colisão paralela.
3. **Contrato tolerante.** Cada lado valida o payload e ignora o que não conhece; `roundEnded` sai uma vez por round e o Cubit ignora `roundId` antigo.
4. **Sem dependências de rede.** Three.js (r159, build clássica) é embarcado em `assets/webview/`; nada de CDN ou módulos ESM soltos.
5. **Flutter no padrão do projeto.** Clean Architecture com Cubit + GetIt + GoRouter, imports absolutos, navegação só na View. Textos visíveis via l10n (`lib/l10n/arb/`, pt e en), incluindo os do HUD, que chegam ao JS por `setLabels`.
6. **Original.** Nada de nomes, mapas, sons ou arte copiados de jogos existentes.

## 6. Como verificar uma mudança

O usuário faz o teste visual/funcional; não rode o app.

```sh
flutter analyze
flutter test
node --test test/webview/*.js
```

Infos `directives_ordering` pré-existentes em arquivos do template não são regressões.

## 7. Fora do escopo (por enquanto)

Multiplayer online, economia/loja de armas, vários mapas, granadas/utilitários, progressão/contas, anúncios e compras. Se o usuário pedir algo disso, é uma decisão nova: registre aqui depois de implementada.
