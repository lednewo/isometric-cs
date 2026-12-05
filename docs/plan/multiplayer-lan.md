# Plano: partida em rede local (mesmo Wi-Fi, sem internet)

Pedido do usuário (2026-12-04): jogar com amigos no mesmo Wi-Fi, mesmo sem
internet, como os jogos de LAN de celular. Regra já decidida: **se uma pessoa
cai, o time fica com uma pessoa a menos** (ninguém entra no lugar, nem bot).

Isso contraria `docs/visao-do-projeto.md` §1 ("Offline, single-player … Sem
multiplayer nem servidor") e §7 ("Fora do escopo: multiplayer online"). A
rede local entra no escopo; multiplayer pela internet continua fora. Atualize
a visão junto de cada fase.

## Como funciona (resumo)

- Um celular **cria a sala** (o *host*) e roda a partida de verdade: a
  simulação JS que já existe, na WebView dele.
- Os outros (*clientes*) **acham a sala** na rede, conectam no IP do host e
  mandam só **comandos** (andar, mirar, atirar, botões). Recebem de volta um
  **retrato** do round e só desenham. Não simulam nada.
- O roteador liga os aparelhos entre si mesmo sem internet. Se o Wi-Fi isolar
  os clientes (comum em escola e empresa), um celular abre um **hotspot** e os
  outros entram nele.
- Vagas sem humano ficam com **bots**, como hoje: dá para jogar 2, 3… até 10.

## Princípios

- **O host manda.** Só a simulação do host vale; o cliente nunca decide dano,
  abate, compra nem fim de round. Sem determinismo nem *lockstep*: o
  `Math.random` da simulação continua como está.
- **A simulação continua testável em `node --test`** (princípio 1 da visão).
  Entradas por agente, saída de agente, retrato e aplicação do retrato são
  funções puras em `assets/webview/domain/` (ou num `net/` sem `THREE`).
- **A rede é do Flutter.** A WebView não abre servidor nem fala UDP; o JS
  continua conversando só com o Flutter, pela ponte. Saída Flutter → JS
  continua em `match_web_gateway.dart`, com o contrato no doc-comment.
- **A visão é por time.** O time já divide a visão (`vision.js`): o host monta
  **um retrato por time** (o que o time enxerga e ouve) e acrescenta só o que
  é pessoal (HUD do agente, loja, máscara de dentro da Cortina/Nevasca). O
  cliente não recebe inimigo que o time dele não vê.
- **Contrato tolerante, com versão.** Toda mensagem de rede leva `v` (versão
  do protocolo); versão diferente é recusada no handshake com mensagem clara
  ("atualize o app"). Campo desconhecido é ignorado.
- **Sem conta, sem internet, sem servidor externo.** Nada sai da rede local.

## Regras novas da partida em rede

1. **Alguém cai (cliente).** Fecha o app, perde o Wi-Fi ou fica mais de
   `netTimeout` (8 s) sem mandar nada, incluindo o app em segundo plano:
   - no round em andamento, o agente **sai do mapa** como numa morte sem
     matador. Larga a arma principal (ou a pistola) e a bomba, se estiver com
     ela, e as habilidades acabam (`endAbilitiesOf`). Não conta abate,
     assistência nem morte. O feed mostra "FULANO saiu" (evento novo
     `hudEvent {kind: left}`);
   - nos rounds seguintes a vaga fica **vazia**: o time joga com 4 (ou
     menos). Nenhum bot entra no lugar;
   - a Benevolência não revive quem saiu;
   - no placar, a linha dele fica apagada com "SAIU" e os números param;
   - o dinheiro dele some; o time **não** recebe compensação.
2. **O time ficou sem ninguém** (todos saíram e não havia bots nas vagas):
   o round atual vai para o outro time e a partida termina por **W.O.**
3. **O host cai ou sai:** a partida acaba para todos, com o aviso "o anfitrião
   saiu", e todos voltam ao menu. Não há troca de host na v1.
4. **Pausa:** em rede não existe pausa. O botão de pausa abre o mesmo menu
   (sair da partida) com o jogo rodando atrás. Sair = cair (regra 1).
5. **Seleção de agentes:** cada time continua com **um de cada agente**. Dois
   humanos do mesmo time não podem travar o mesmo; os bots ficam com o que
   sobrar. Os times adversários podem repetir (já é assim hoje).
6. **Estande de Treino** continua só offline.

## Arquitetura

```
CLIENTE                                      HOST
JS (joysticks, botões)                       JS: stepRound com inputs por agente
  └─ netInput ~30/s ─► Flutter ─WebSocket─►  Flutter ─► remoteInput ─► JS
JS (cena, só desenha) ◄─ applySnapshot ◄─    Flutter ◄─ netSnapshot por time ◄─ JS
     Flutter ◄──────── WebSocket ─────────── (~20–30/s, só para o time certo)
```

- **Transporte:** WebSocket com `dart:io` (`HttpServer.bind` +
  `WebSocketTransformer` no host, `WebSocket.connect` no cliente). Sem pacote
  novo. TCP basta na LAN (5–30 ms); UDP fica para depois, se medir problema.
- **Descoberta:** o host anuncia a sala. Duas opções:
  - **(recomendada)** pacote `bonsoir` (NSD no Android, Bonjour no iOS). No
    iOS 14+ é o único caminho sem pedir à Apple o *entitlement* de multicast;
  - UDP broadcast com `RawDatagramSocket` (sem pacote), só Android, com
    *multicast lock* por canal nativo.

  Nos dois casos fica a reserva **"entrar por IP"** (o host mostra o IP e um
  código de 4 dígitos da sala).
- **Camadas (Clean Architecture do projeto):**
  - `lib/domain/entities/`: `LanRoom`, `LanPeer`, `LanLobbyState`,
    `NetMessage` (tipos do protocolo);
  - `lib/domain/interfaces/`: `ILanHostRepository`, `ILanClientRepository`,
    `ILanDiscovery`;
  - `lib/data/datasources/lan/`: servidor, cliente, descoberta e codificação
    (JSON na v1);
  - `lib/presentation/lan/`: telas de criar/entrar sala e lobby (Cubits);
  - `MatchCubit` ganha os papéis `host` e `follower`: o host decide placar,
    troca de lados e fim de partida e repassa `matchState`; o follower só
    aplica.

## Mudanças na simulação (JS)

- **Entradas por agente.** `stepRound(world, round, dt, inputs, rng)` com
  `inputs = {agentId: input}`; hoje é um `input` só para quem tem `isPlayer`.
  Agente humano sem entrada neste passo repete a última por até 0,25 s e
  depois fica parado (pacote atrasado não vira "andar para sempre").
- **`isPlayer` vira duas coisas:** `a.human` (controlado por gente, sem `bot`)
  e `round.localId` (quem é você nesta tela). Há 18 usos de `isPlayer` fora do
  `domain/` (cena, HUD, minimapa, visão de dentro): todos passam a olhar
  `round.localId`. O modo offline vira o caso "1 humano, `localId` = ele".
- **Ids fixos por vaga.** `round.agents[id]` é usado como índice (som,
  traçado, assistência em `round.js:240`, papéis da defesa em
  `round.js:128` com `a.id - 5`). Por isso, quem sai **não é removido**: o
  registro fica com `present: false` (nunca nasce, não conta vivo, não
  aparece, não é revivido). `createRound` recebe a escalação
  (`slots: [{squad, slot, kind, human, peerId, present}]`) em vez de deduzir
  do `playerSide`.
- **`removeAgent(round, id)`** aplica a regra 1. `checkRoundEnd` passa a
  tratar o time sem ninguém presente (regra 2).
- **Retrato** (`buildSnapshot(round, team, viewerId)`) e **réplica**
  (`applySnapshot(round, snap)`), puros e testados em ida e volta:
  posições, ângulos, vida/colete visíveis, arma na mão, objetos de
  habilidade, zonas, bomba, armas no chão e os **eventos** do passo (tiro,
  passo, som, abate) filtrados pelo que o time vê/ouve. A cena do cliente
  desenha a partir do `round` réplica, reaproveitando `syncScene` e os
  publicadores de HUD.
- **Suavização no cliente:** interpola entre os dois últimos retratos com
  ~100 ms de atraso. A mira do próprio agente é aplicada na hora, só no
  visual, para não parecer travada. Previsão de movimento só se o teste em
  aparelho pedir.

## Contrato novo da ponte (resumo; a tabela oficial vai no gateway)

| Sentido      | Nome            | Payload                                   |
|--------------|-----------------|-------------------------------------------|
| Flutter → JS | `startNetRound` | `{roundId, role: host/client, localId, slots, map, matchRound}` |
| Flutter → JS | `remoteInput`   | (host) `{agentId, input}`                 |
| Flutter → JS | `applySnapshot` | (cliente) `{snap}`                        |
| Flutter → JS | `agentLeft`     | (host) `{agentId}`                        |
| JS → Flutter | `netInput`      | (cliente) entrada local, ~30/s, só quando muda ou a cada 100 ms |
| JS → Flutter | `netSnapshot`   | (host) `{team, viewerId?, snap}`, ~20–30/s |
| JS → Flutter | `hudEvent`      | novo `kind: left` `{name, team}`          |

Os botões do HUD (`input`, `buy`) continuam iguais no cliente; o Flutter do
cliente encaminha para o host em vez de mandar à própria cena.

## Fases (cada uma termina com analyze + `flutter test` + `node --test` verdes)

0. **Medição (spike).** Antes de construir, medir num aparelho real:
   tamanho do retrato com 10 agentes e 3 habilidades ativas, e o custo de
   passar ~60 mensagens/s pela ponte da WebView no host (9 clientes × 2
   times). Testar se Android e iOS se acham e conectam (`ws://` em LAN,
   cleartext). Resultado: números anotados aqui e a escolha da descoberta.
   Se a ponte do host não aguentar, o plano B é um retrato por time
   (2 mensagens), com o Flutter copiando para cada cliente.
1. **Simulação com vários humanos (sem rede).** Entradas por agente,
   `human`/`localId`, escalação por vagas com `present`, `removeAgent`, W.O.
   Testes `node --test`: dois humanos no mesmo time, saída no meio do round
   (larga arma e bomba, não conta abate), round seguinte com 4, time vazio
   perde, Benevolência ignora quem saiu. O offline continua idêntico (testes
   atuais verdes).
2. **Retrato e réplica (sem rede).** `buildSnapshot`/`applySnapshot` com
   teste de ida e volta e teste de que o inimigo fora da visão do time
   **não** vai no retrato. A cena desenha um `round` réplica: no navegador,
   `?loopback=1` roda host e cliente na mesma página para ver lado a lado.
2b. **Encaixe na cena.** Os 18 usos de `isPlayer` fora do domínio passam a
   olhar `localId`; o cliente não chama `stepRound`.
3. **Rede no Flutter.** Servidor e cliente WebSocket, handshake
   (`v`, nome, código da sala), heartbeat a cada 1 s, `netTimeout`,
   reconexão **recusada** na v1. Testes com sockets reais em loopback
   (`127.0.0.1`) no `flutter test`: conecta, troca mensagens, versão errada
   é recusada, queda vira evento `peerLeft`.
4. **Descoberta.** Anúncio da sala, lista de salas e entrada por IP e código.
   Permissões: Android `ACCESS_WIFI_STATE` e `CHANGE_WIFI_MULTICAST_STATE`
   (e o *multicast lock*, se for UDP); iOS `NSLocalNetworkUsageDescription`
   e `NSBonjourServices` no `Info.plist`.
5. **Menu e lobby.** Menu: novo modo **REDE LOCAL** → criar sala / entrar.
   Lobby: lista de jogadores, time de cada um (o host distribui; cada um
   pode pedir troca), mapa (o host escolhe), PRONTO. Seleção de agentes
   compartilhada: cronômetro do host, agente travado some para os colegas
   de time. Rotas novas no GoRouter (`/lan`, `/lan/lobby`). Textos pt/en.
   Testes de widget em 800×360 e 640×360.
6. **Partida em rede.** `MatchCubit` host/follower, `startNetRound`,
   encaminhamento de entradas e retratos, regras 1–4 (saída, W.O., host saiu,
   pausa sem pausar). Placar com "SAIU".
7. **Polimento.** Ajuste da interpolação depois do teste em aparelho,
   indicador de conexão (ping) no HUD, aviso de Wi-Fi isolado ("não achou
   sala? tente o hotspot"), visão e guia atualizados.

## Riscos

- **Wi-Fi com isolamento de clientes:** a sala não aparece nem por IP.
  A saída é o hotspot; avisar na tela.
- **Ponte da WebView no host** é o gargalo provável (JSON por
  `JavaScriptChannel`). A fase 0 mede; o retrato por time reduz.
- **Host aquece e gasta bateria**: simula para todos e ainda desenha.
- **iOS:** descoberta só com Bonjour (ou por IP). Testar cedo.
- **App em segundo plano no Android** para a WebView e o socket. Conta como
  queda depois de `netTimeout` (regra 1); avisar ao sair do app.
- **Escopo grande:** as fases 1–2 já valem sozinhas (deixam a simulação
  pronta para N humanos sem mexer no offline). Dá para parar ali.

## Perguntas em aberto (decidir antes da fase indicada)

- **Reconexão** (fase 3): quem caiu pode voltar no round seguinte para a
  mesma vaga? A v1 diz que não; pedir se quiser.
- **Compensação** (fase 6): o time com menos gente ganha crédito extra? A v1
  diz que não.
- **iOS na v1** (fase 0): só Android primeiro, ou os dois?
- **Times** (fase 5): o host monta os times ou cada um escolhe livremente?
