# Visão do projeto: isometric-cs

> **Leia este arquivo antes de qualquer modificação.** Ele descreve o que o projeto é, as decisões que o sustentam e o que não pode ser quebrado. Se uma mudança contrariar algo daqui, pare e confirme com o usuário antes; se a mudança for aprovada, atualize este arquivo junto.

## 1. O que é

Um jogo mobile de tiro tático **5x5 com bomba**, em **câmera isométrica**, inspirado no gênero de "plantar e desarmar a bomba". O jogador controla um agente de uma equipe de 5; os outros 9 são bots. Ataque tenta plantar a bomba em um dos dois bomb sites (A ou B); defesa tenta impedir ou desarmar.

- Plataforma principal: celular **deitado** (toque: joystick virtual + botões). O app inteiro fica travado em paisagem (`AppInitializer`). Teclado/mouse funcionam para teste.
- **Interface para celular deitado** (~640–930 × 360–430 px): o HUD do round (`index.html`) tem uma regra para tela baixa (`max-height: 430px`: minimapa 118 px, topo mais enxuto, loja e placar compactos para caber sem rolar, feed com 3 linhas); loja e placar rolam se precisar, e compram/fecham no toque (`click`), não ao começar a arrastar. O placar da partida (Flutter) fica no topo, no meio (o canto esquerdo é do minimapa) e o botão de pausa no canto direito; no treino, o Sair fica no topo, no meio. A seleção (`selecao.html`) estica o palco de 1280×720 na largura (sem faixas pretas) e aumenta os textos quando a escala fica abaixo de 0,75 (`#stage.small`). O menu fica lado a lado e enxuto em telas baixas, com o JOGAR sem rolar; os overlays entre rounds põem os botões lado a lado. Testes de widget em 800×360 e 640×360 pegam estouro de layout.
- Offline, single-player contra bots. Sem multiplayer nem servidor por enquanto.
- Mapa, nomes, arte e regras são **originais**: o projeto é do gênero, não uma recriação de um jogo existente (não usar nomes, mapas, personagens, arte ou sons de jogos reais).

## 2. Arquitetura em uma frase

**App Flutter que hospeda uma cena Three.js numa WebView**, seguindo a receita de [`docs/guia-flutter-threejs-webview.md`](guia-flutter-threejs-webview.md):

- **JS = mecanismo do round.** `assets/webview/game.js` é dono de tudo dentro de um round: mapa, movimento, colisão, tiro, vida, bots (A*, visão, reação), bomba, cronômetros, HUD do round e controles de toque. O loop quente nunca cruza a ponte.
- **Modelos 3D dos agentes** ficam em `assets/webview/agent_models.js` (script clássico carregado antes do `game.js`, expõe `AgentModels`): **Faísca, Arpão, Aurora, Névoa e Ferrolho** (low-poly com sombreamento em 3 tons, contorno e animação de caminhada/respiração). Cada equipe tem um de cada; o agente do jogador vem em `startRound.playerAgent` (`faisca`, `arpao`, `aurora`, `nevoa`, `ferrolho`; padrão `faisca`, e no navegador também `?agente=`), e os bots ficam com os outros quatro. A escalação é fixa na partida: cada bot tem o mesmo nome e agente em todos os rounds, mesmo depois da troca de lados (nomes por esquadrão em `SQUAD_NAMES`). No Flutter, os ids ficam em `AgentKind` (`lib/domain/entities/`). A cor da equipe aparece num anel no chão. A animação é só visual: o `game.js` mede a velocidade pelo deslocamento do agente, sem mexer na simulação.
- **Seleção de agentes** fica em `assets/webview/selecao.html` (página própria, aberta pelo Flutter numa WebView). Ela só escolhe: avisa o Flutter por `AppBridge` com `ready` e `agentLocked {agent, map?}` — na partida, depois de travar o agente e ver o time, o jogador escolhe o mapa (Porto, Canal ou Refinaria) e só então vem o `agentLocked`, com `map`; no Estande de Treino não há escolha de mapa; quem decide a navegação é a `AgentSelectView`. A fonte Chakra Petch (SIL OFL) está embutida em `assets/webview/` e é usada também pelo menu Flutter (`pubspec.yaml`). Os textos da seleção (nomes, bios, habilidades) ainda são só em português.
- **Arte dos mapas** fica em `assets/webview/map_art.js` (script clássico, expõe `MapArt.build(THREE, scene, world, opts)` → `{ update(dt, t), portalFlash, ambience }`; sem ele o `game.js` cai num visual simples). **Cada mapa tem o seu tema** (`THEMES`, escolhido por `world.map.id`; o Estande de Treino usa o do Porto): pintura do chão por tipo de tile, cor e textura dos prédios e telhados, aparência de caixas/barris/contêineres, enfeites de telhado, cenário fora do mapa, pássaros, poeira e a ambiência (`ambience`: céu, luz hemisférica, sol e cor da névoa de guerra), que o `game.js` aplica em `applyAmbience` a cada troca de mapa.
  - **Porto** — porto industrial: concreto, asfalto, chapa e terra; prédios de painéis; cais, água azul, guindastes, navio, pátio de contêineres, boias e gaivotas; luz de fim de tarde.
  - **Canal** — bairro antigo de canal: paralelepípedo com musgo, asfalto molhado, chapa verde, margem de grama; casas de tijolo com janela e telhado de ardósia, chaminés com fumaça, jardineiras; caixas e barris de madeira; fora do mapa, água verde, margens de pedra, pontes em arco, barcos estreitos, casarões e árvores do outro lado, postes, patos e pombos; luz fria da manhã.
  - **Refinaria** — refinaria no deserto: concreto claro manchado de óleo, chapa enferrujada, areia; galpões de chapa ondulada, tanques, tubos e chaminés com chama nos telhados; caixas de aço zebradas e tambores de óleo; fora do mapa, areia, tanques de armazenamento, esfera de gás, torres de destilação, tocha de gás com chama, tubovias, fumaça escura e urubus; luz alaranjada de sol baixo.

  **Prédios** (todos os temas): fachada e telhado desenhados em 128 px por tile, em cinza claro, tingidos pela cor do prédio (uma cor por lote, não por tile). Cada tema tem 3 fachadas sorteadas por tile (`FACADE_PICK`: lisa, com janela, com porta/respiro — Porto: painéis pré-moldados, janela em fita, porta de enrolar; Canal: tijolo, janela de guilhotina com jardineira, porta com bandeira em arco, cano e hera; Refinaria: chapa ondulada com emenda rebitada e ferrugem, veneziana com placa de aviso, porta de correr) e um telhado que emenda sem costura (manta asfáltica, ardósia, telha de aço). A fachada repete na vertical (um andar = 1,15 m) em vez de esticar nos prédios altos; por isso há um lote instanciado por (fachada, altura). Um parapeito fino (`coping` do tema) contorna o telhado onde o vizinho é chão ou prédio mais baixo, dentro do tile.

  É só visual: tudo lê `world.rows`. A pintura do chão segue o som do passo (`=` parece metal, `~` terra/grama/areia, `.`/`,` piso duro), e a cobertura (`x`/`o`/`n`) muda de forma e cor mas mantém o volume do tile. Enfeite 3D nunca fica sobre chão andável (só em tile sólido ou fora do mapa), e coisa alta fica ao norte/oeste para não esconder agentes da câmera (ao sul/leste, só coisa baixa).
- **Sons** ficam em `assets/webview/sounds.js` (script clássico, expõe `GameSounds` com data URLs em base64: `fetch` de asset local falha em `file://`). Os originais ficam em `assets/sounds/` (fora do `pubspec`); o cabeçalho do `sounds.js` traz o comando `ffmpeg` que gera cada recorte. O `game.js` toca com Web Audio, liberado no primeiro toque/tecla (autoplay), e suspende em `pause` e em segundo plano.
- **Flutter = política da partida.** Placar, troca de lados, prorrogação, menus, pausa, textos localizados e navegação. Entidade `MatchProgress` (`lib/domain/entities/`) + `MatchCubit` (`lib/presentation/match/view_model/`).

### Ponte (contrato)

Único ponto de saída Flutter → JS: `lib/presentation/match/match_web_gateway.dart`. A tabela do contrato está no doc-comment desse arquivo e é a fonte da verdade.

| Sentido | Mensagem | Payload |
|---|---|---|
| Flutter → JS | `startRound` | `{roundId, playerSide, matchRound?, playerAgent?, map?}` |
| Flutter → JS | `startTraining` | `{playerAgent?}` (Estande de Treino) |
| Flutter → JS | `pause` / `resume` | — |
| Flutter → JS | `setLabels` | `{chave: texto}` do HUD |
| Flutter → JS | `setInsets` | `{top, right, bottom, left, bar}` (px lógicos) |
| JS → Flutter | `ready` | — |
| JS → Flutter | `roundEnded` | `{roundId, winner, reason}` |
| JS → Flutter | `error` | `{message}` |

`setInsets`: áreas seguras do Flutter (`MediaQuery.paddingOf`, notch e barras), mandadas depois do `ready` e quando mudam; o JS vira variáveis CSS (`--inset-*`) e usa o maior entre elas e `env(safe-area-inset-*)`, porque nem toda WebView Android informa o recorte da câmera. `bar` = altura que o Flutter ocupa no topo, no meio (placar da partida `MatchScoreBar.height`, botão Sair do treino); o cronômetro/objetivo do JS descem por ela. `winner`: `attack` / `defense`. `reason`: `elimination`, `time`, `bomb`, `defuse`. Mudou um lado, atualize o outro **e** os testes dos dois runtimes.

## 3. Regras do jogo (estado atual)

**Partida (Flutter, `MatchProgress`):**
- 6 rounds por metade; depois do round 6 as equipes trocam de função.
- Vence quem fizer 7 rounds. A partir de 6x6, é preciso abrir 2 de vantagem.
- Na prorrogação as funções alternam a cada round.
- O jogador escolhe no menu o modo (por enquanto só **OFFLINE BOTS**) e se começa atacando ou defendendo; depois escolhe o agente na seleção.

**Round (JS, `CONFIG` em `game.js`):**
- Fase de compra (loja aberta) 20 s no primeiro round da partida e 15 s nos outros. Nela o ataque fica parado no spawn e a defesa já se posiciona, presa atrás de um **campo de força** azul (`DEFENSE_BARRIER`: fecha o long do A, o short do A, a janela do meio e o acesso ao B) que só bloqueia o movimento, com efeito visual quando alguém encosta; ninguém atira. Bots da defesa: 2 no A, 2 no B e 1 no meio (zona fixa); com a bomba plantada, o mais perto desarma e os outros protegem em volta.
- Tempo do round: 100 s, bomba 40 s depois de plantada, plantar 3 s, desarmar 5 s.
- Ataque vence: elimina a defesa, ou a bomba explode. Defesa vence: elimina o ataque antes da bomba ser plantada, desarma, ou o tempo acaba sem bomba.
- Bomba plantada + ataque todo morto → o round continua (defesa ainda precisa desarmar).
- A bomba começa **no chão**, num tile livre do spawn do ataque; qualquer atacante pega passando por cima. Com o jogador no ataque, os bots esperam `bombGrabDelay` (4 s) antes de buscar. Quem está com a bomba pode **soltá-la** (botão SOLTAR BOMBA ou tecla G) para entregar a outro; quem soltou não pega de volta por `bombDropBlock` (1,5 s).
- 100 de vida. **Loja** na fase de compra (JS, HUD do round; ícone LOJA ou tecla B): as 11 armas do arsenal (`WEAPONS`, com dano, cadência, alcance, pente e preço; Sparrow grátis) e 2 coletes (`ARMORS`: leve 500 → 50, pesado 1000 → 100; o colete absorve o dano antes da vida). Tocar de novo no item comprado no round vende; trocar de arma devolve a anterior. Quem sobrevive leva arma e colete restante para o próximo round; quem morre volta para a Sparrow sem colete. Os bots compram pelo dinheiro que têm (`BOT_BUYS`). A arte da loja fica em `assets/webview/shop_art.js` (`SHOP_ART`). Os bonecos seguram a arma comprada em 3D (`AgentModels.equip`, em `agent_models.js`): pistolas com uma mão; submetralhadoras, fuzis, escopetas e rifles de precisão com as duas. O traçado do tiro sai da boca do cano (`userData.muzzle`). Ajustes já feitos: Sparrow e Wasp trocaram os status (a Wasp, mais cara, é a mais forte) e a Falcon tem 50 de dano. O resto do balanceamento ainda vai ser ajustado. **Munição limitada**: cada arma tem `mag` (tambor, balas na arma) e `reserve` (pente reserva); a recarga tira do reserva e, sem reserva, a arma para de atirar. Quem sobrevive recomeça o round com a arma cheia; no Estande de Treino o reserva não acaba. **IMP** (`CONFIG.moveInaccuracy`, 0 a 1, hoje 0,8): andando, o desvio do tiro ganha IMP × `moveSpreadMax` × `moveSpread` da arma (multiplicador por arma, hoje 1 em todas). Os valores das armas são ajustados na planilha de balanceamento e passados para `WEAPONS`.
- **Economia** (JS, junto do placar de abates): cada jogador começa a partida com 1000 créditos; no fim do round +1200 para quem venceu e +800 para quem perdeu; +200 por abate e +50 por assistência na hora. Os créditos somam de um round para o outro dentro de cada metade (sem teto). Na troca de lado (round 7) a economia recomeça: 1000 créditos e Sparrow sem colete (o placar de abates continua). No desempate (round 13 em diante) o dinheiro é infinito para todos (`CONFIG.halfRounds` deve bater com `MatchProgress.roundsPerHalf`; o JS decide pelo `startRound.matchRound`). Valores em `CONFIG` (`startCredits`, `winCredits`, `lossCredits`, `killCredits`, `assistCredits`). O HUD mostra os créditos do jogador (e o ganho do round anterior no tempo de preparação); o placar mostra os créditos só do seu time.
- **Habilidades** (JS, `KITS`/`ABILITY_FX` no `game.js`): cada agente tem 4. **Q** = assinatura (grátis, 1 uso por round, recarrega em 30 s depois de usada); **E** (200) e **C** (300) compradas na loja, 1 carga cada (a carga não usada passa para o próximo round, mesmo se morrer, e zera na troca de lado); **X** = ultimate, carrega com 5 abates e zera depois de usar (passa entre rounds). Tocar no botão da habilidade só a **prepara** (tocar de novo cancela); o próximo tiro (arrastar o joystick de mira até atirar, ou clicar) usa a habilidade na direção da mira, sem gastar munição, e a arma só volta a atirar depois de soltar o gatilho. Teclado: Q/E/C/X preparam (plantar/desarmar passou para F).
  - Faísca: Curto-Circuito (dash 5 m com rastro que dá dano), Salto de Arco (salto 6 m por cima das caixas), Clarão Estático (cega 1,5 s quem olha), Sobrecarga (10 s: +40% de dano e empurra).
  - Aurora: Pulso Revelador (cone 14 m através de paredes, marca 3 s), Campo de Cura (5 s), Dose Rápida (+50 de vida), Segundo Fôlego (revive um aliado onde morreu, com 50).
  - Névoa: Cortina Gélida (fumaça 12 s que bloqueia visão, dá dano e deixa lento), Frente Fria (linha 16 m que atravessa paredes, cega 2 s), Fosso do Diabo (confuso e lento 5 s), Tempestade (nevoeiro grande 10 s, lento).
  - Ferrolho: Trabuco (canhão automático, 120 de vida), Calafetar (parede de 3 blocos, 400 de vida, 20 s; bloqueia passagem, tiros e habilidades), Mina Tectônica (salta no inimigo e explode, atinge quem está do lado), Lacre (zona 8 s: inimigos sem habilidades, sem plantar/desarmar).
  - Arpão: Ressaca (onda 12 m, empurra 3 m e confunde 2 s), Bomba D'água (70 de dano em área), Mergulho (reaparece 5 m à frente), Clone de Água (10 s; se o clone morrer, volta ao ponto onde ativou).
  - Bots compram e usam um conjunto simples (`botAbilities`); ainda não usam dash, salto, mergulho, fumaça, parede nem clone.
- A explosão da bomba (raio `bombRadius` = 8,25 m) mata todos dentro do raio, das duas equipes.
- **Visual e som da bomba** (cena, `buildBombModel`/`syncBomb`): estojo com duas cargas presas por fitas, módulo com visor (mostra o tempo que falta; abaixo de 10 s com décimos), teclado, fios coloridos e antena com LED. Plantada, **bipa cada vez mais rápido** (`bombBeepInterval`: de `bombBeepSlow` 1 s com o timer cheio até `bombBeepFast` 0,1 s no fim, curva `bombBeepCurve`); a cada bipe o LED acende, o brilho vermelho no chão pulsa e sai uma onda curta. O bipe é sintetizado (`synthBeep`), ouvido de longe (`AUDIO.beep*`), abafado atrás de parede, e o tom sobe um pouco no fim. Solta no chão: brilho âmbar fraco; desarmada: LED e visor verdes.
- **Placar de abates** (JS, HUD do round): ícone no topo abre K/D/A e pontos de combate da partida (abate +100, assistência +25, morte −20; `killScore`/`assistScore`/`deathScore`). Seu time em cima, o adversário embaixo, cada um ordenado por pontos. Assistência = acertou o alvo na mesma vida sem dar o abate; morte pela bomba não dá abate nem assistência. Os números somam os rounds e zeram quando `startRound.matchRound` é 1.
- **Visão em cone + névoa de guerra.** Cada agente enxerga num cone (jogador mais estreito, `playerFov`; bots `botFov`) até `viewRange`, mais um círculo curto em volta (`nearSense`); paredes, caixas e fumaça (Cortina Gélida) cortam a visão; aliado cego não conta. A equipe compartilha a visão: o inimigo só aparece na tela se algum aliado vivo o enxerga. O chão fora da visão fica escurecido: `visionShape` traça o contorno exato (raios uniformes + raios rentes às quinas de `wallCorners`), o canvas guarda só a máscara com gradiente no fim do alcance, e um shader desfoca a borda na GPU. Com a equipe toda morta, o espectador vê tudo.
- **Som atravessa parede.** Andar gera um passo a cada `stepDistance`; tiros e passos de inimigos fora da visão aparecem como ondas no chão (vermelha para tiro, clara para passo) se estiverem dentro de `shotHearRange`/`stepHearRange` do agente que a câmera segue. Tiro de inimigo não visto não desenha traçante. Passos tocam um som sintetizado na hora (`synthStep`: concreto/asfalto, chapa metálica ou terra, conforme o piso), mais alto quanto mais perto de quem a câmera segue; inimigo alto, aliado discreto, o próprio bem baixo (`AUDIO.step*`). Todo tiro também toca o áudio de disparo: volume pela distância ao agente que a câmera segue, lado esquerdo/direito pela tela e abafado (passa-baixa) com parede no meio. **Andar devagar** (segurar Shift no PC, ou ligar o botão ANDAR no celular): `walkSpeed` (55% da velocidade), sem som de passo e só `walkInaccuracy` (35%) do IMP. **Cada arma tem o seu alcance de som** (`WEAPONS.sound`, em metros; o evento `shot` leva `hear`). **Os bots ouvem** (`botsHear`): passo ou tiro inimigo fora da visão, dentro do alcance, vira `bot.heard`; parado, o bot vira para o som por `botHearMemory` s, e reage mais rápido se o inimigo aparecer perto de onde ele ouviu.
- **Minimapa** (canto de cima à esquerda, `drawMinimap`), como o do Valorant: redondo, mapa visto de cima e girado como a câmera (45°), **você sempre no centro** e o mapa andando por baixo (~35 m à vista). O mapa inteiro é desenhado uma vez (`buildMinimapBase`) e só deslocado a cada quadro. Seta verde com cone de visão = você; setas azuis = aliados vivos; bomba (quadrado vermelho) sempre para o ataque (no chão, com quem carrega ou plantada) e para a defesa só depois de plantada; letras dos sites sempre em pé. Enquanto você faz barulho de passo, um círculo vermelho mostra o alcance em que os inimigos ouvem (`stepHearRange`). Morto, segue quem a câmera estiver seguindo.

**Mapas (`MAPS` no `game.js`), escolhidos na seleção (ou sorteados) no começo de cada partida** (round 1 da partida; o mesmo mapa vale até o fim dela, e o nome aparece na faixa do primeiro round). `startRound.map` (`porto`, `canal`, `refinaria`) ou `?mapa=` no navegador forçam um mapa; o Flutter manda o mapa escolhido na seleção (`GameMap`, rota `/match?map=`); sem mapa, o JS sorteia. Miniaturas da seleção: `assets/webview/map_<id>.png`, geradas por `scripts/gerar_miniaturas_mapas.js` (vista isométrica com paredes em pé) (rode de novo ao mudar um mapa). Cada mapa traz a grade, os pontos de defesa por papel (`holds`/`roles`), o campo de força da fase de compra (`barrier`), para onde bot parado olha (`watch`) e as setas do chão (`arrows`).
- **Porto** (`buildMapRows`): 2 sites, com **meio** — a praça central dá acesso ao A (atalho) e ao B (galpões), e à portaria da defesa.
- **Canal** (`buildCanalRows`): 2 sites, **sem meio** — o miolo do mapa é todo sólido; rota oeste só leva ao A, rota leste só ao B. Um **portal** (par de tiles `P`, nas salas das duas rotas) leva o **ataque** de uma rota à outra na hora (`usePortals`, `CONFIG.portalRadius`/`portalCooldown`: para usar de novo, sair de cima e esperar 2 s). A defesa não usa o portal; ela gira pela passarela norte, atrás dos sites. Os bots do ataque planejam rota pelo portal (`findPath` com `portals`).
- **Refinaria** (`buildRefinariaRows`): **3 sites** — A (oeste), B (leste) e C (norte, colado na sala de controle da defesa). O meio (pátio) liga o A, o B e a sala de controle. Defesa: 2 no A, 2 no B, 1 no C. O objetivo da defesa no HUD lista os sites do mapa (`{sites}` → "A / B / C").

Grade: sólidos `#` prédio, `x` caixa, `o` barril, `n` contêiner (`SOLID_TILES`); chão `.` concreto, `,` asfalto, `=` chapa, `~` terra, sites `A`/`B`/`C` (`SITE_TILES`), `T` spawn do ataque, `D` spawn da defesa, `P` portal (`FLOOR_TILES`). Todo sólido bloqueia passagem, tiro e visão por inteiro (não há cobertura baixa). Cada mapa tem o seu tema visual (Porto: porto industrial; Canal: bairro de canal; Refinaria: refinaria no deserto — ver **Arte dos mapas** na seção 2); a arte lê a grade, os sites e as setas de cada mapa e desenha os portais.

Números ficam em `CONFIG`; ajuste de balanceamento se faz ali, não espalhado pelo código.

## 4. Fluxo de telas

`splash` → `menu` (tela principal: modo de jogo e PLAY) → `agent-select` (seleção de agentes; os bots ficam com os que sobram) → `match` (WebView + placar + overlays de fim de round, intervalo, pausa e fim de partida) → volta ao `menu`. Modo **Estande de Treino**: `menu` → `agent-select?mode=training` → `training` (`TrainingView`, mesma cena com `startTraining {playerAgent}`): sala grande (`buildTrainingRows`) com 9 bonecos parados (`TRAINING_DUMMIES`) que mostram o dano em cima e voltam 1,5 s depois de cair; loja a qualquer hora, dinheiro e habilidades infinitos; sem rounds, placar nem bomba. Os textos do HUD vêm de `hudLabels` (`lib/presentation/match/match_hud_labels.dart`), usado pela partida e pelo treino. A seleção é substituída pela partida (`pushReplacement`), então sair da partida volta direto ao menu. Opções futuras do menu principal (configurações, skins, loja, eventos) entram na `MenuView`.

As rotas `login`, `home` e `purchase` e os serviços de HTTP/compra vêm do template e **não fazem parte do jogo**. Não construa sobre eles sem pedido explícito.

## 5. Princípios que não podem ser quebrados

1. **Simulação testável sem navegador.** A parte de simulação de `game.js` (até a seção "Cena") não toca em `THREE` nem em `document`, para rodar em `node --test`.
2. **Uma grade, uma fonte da verdade.** Em cada mapa, a grade de tiles (`MAPS[id].rows()`) gera malha, colisão, A* e linha de visão. Não crie geometria ou colisão paralela.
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

Multiplayer online, granadas/utilitários, progressão/contas, anúncios e compras. Se o usuário pedir algo disso, é uma decisão nova: registre aqui depois de implementada.
