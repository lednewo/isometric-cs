// Seleção de agentes e de mapa (selecao.html): monta a tela e avisa o Flutter por AppBridge.
const ICON = {
  assassino:'<path d="M12 2l3 9-3 3-3-3z"/><path d="M8 15h8M12 15v7"/>',
  suporte:'<path d="M12 2l10 10-10 10L2 12z"/><path d="M12 8v8M8 12h8"/>',
  especialista:'<circle cx="8" cy="14" r="5"/><circle cx="15" cy="10" r="6"/><path d="M4 20h16"/>',
  operador:'<rect x="3" y="3" width="18" height="18"/><circle cx="12" cy="12" r="4"/><path d="M12 3v5M12 16v5M3 12h5M16 12h5"/>',
  bolt:'<path d="M13 2L4 14h7l-2 8 10-12h-7l1-8z"/>',
  flash:'<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  arc:'<path d="M3 19c3-12 13-12 17-4"/><path d="M20 10v5h-5"/><rect x="9" y="17" width="6" height="4"/>',
  ult:'<path d="M12 2l9 5v10l-9 5-9-5V7z"/><path d="M13 6l-5 7h4l-1 5 5-7h-4l1-5z"/>',
  pulse:'<path d="M4 12a8 8 0 0 1 8-8M7 12a5 5 0 0 1 5-5M12 12l9 9"/><circle cx="12" cy="12" r="1.5"/>',
  heal:'<rect x="4" y="15" width="16" height="5"/><path d="M12 3v9M7.5 7.5h9"/>',
  dose:'<path d="M14 3l7 7M17.5 6.5L8 16l-3 1 1-3 9.5-9.5M5 19l-2 2"/>',
  revive:'<circle cx="12" cy="12" r="9"/><path d="M12 16V8M8 11l4-4 4 4"/>',
  smoke:'<circle cx="8" cy="14" r="5"/><circle cx="15" cy="10" r="6"/>',
  wall:'<path d="M3 20V8M8 20V5M13 20V8M18 20V5M2 20h20"/>',
  ice:'<ellipse cx="12" cy="16" rx="9" ry="4"/><path d="M12 3v8M8 6l4 3 4-3"/>',
  front:'<path d="M2 12h20M17 7l5 5-5 5"/><path d="M10 4v16"/>',
  pit:'<ellipse cx="12" cy="15" rx="9" ry="5"/><path d="M12 15c0-2 3-2 3 0s-4 3-5 0 3-4 6-1"/>',
  cannon:'<path d="M4 21l5-8 5 8M9 13v-2"/><rect x="5" y="6" width="10" height="6"/><path d="M15 8l6-3v7l-6-1"/>',
  wall2:'<rect x="3" y="6" width="18" height="12"/><path d="M3 12h18M9 6v6M15 12v6"/>',
  mine:'<circle cx="12" cy="15" r="6"/><circle cx="12" cy="15" r="2"/><path d="M12 9V4M8 10L5 7M16 10l3-3"/>',
  hook:'<path d="M12 2v11a4 4 0 0 1-8 0v-1"/><path d="M8 6l4-4 4 4"/>',
  reel:'<path d="M3 12h11"/><path d="M7 8l-4 4 4 4"/><path d="M16 7a5 5 0 0 1 0 10"/><path d="M20 12h1"/>',
  net:'<path d="M4 4l16 16M20 4L4 20M4 12h16M12 4v16"/><rect x="4" y="4" width="16" height="16"/>',
  tide:'<path d="M2 14c3-3 5 3 8 0s5 3 8 0 3-2 4-2"/><path d="M2 19c3-3 5 3 8 0s5 3 8 0 3-2 4-2"/><path d="M12 3v6M9 6l3 3 3-3"/>',
  drop:'<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/><path d="M4 4l2 2M20 4l-2 2"/>',
  dive:'<path d="M12 3v10M8 9l4 4 4-4"/><path d="M2 18c3-3 5 3 8 0s5 3 8 0 3-2 4-2"/>',
  clone:'<circle cx="8" cy="7" r="3"/><path d="M3 20v-3a5 5 0 0 1 10 0v3"/><circle cx="16" cy="7" r="3" stroke-dasharray="2 2"/><path d="M14 13a5 5 0 0 1 7 4v3" stroke-dasharray="2 2"/>',
  storm:'<path d="M6 14a4 4 0 0 1 1-8 6 6 0 0 1 11 2 3 3 0 0 1 0 6z"/><path d="M12 15l-2 4h4l-2 4"/>',
  turret:'<rect x="5" y="12" width="14" height="8"/><path d="M12 12V8h8M8 20v2M16 20v2"/>',
  wire:'<path d="M2 16l4-8 4 8 4-8 4 8 4-8"/>',
  eye:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  seal:'<rect x="5" y="10" width="14" height="11"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>'
};
const svgI = (k, c) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>`;

const AGENTS = [
 {id:'faisca', num:'01', name:'FAÍSCA', cls:'ASSASSINO', ico:'assassino', art:true,
  bio:'Ex-técnica de linhas de alta tensão que aprendeu a guardar a descarga no próprio corpo. Entra primeiro, rápida e sem aviso.',
  ab:[['bolt','INVESTIDA','ASSINATURA · 20 s','Dash de 8 m na direção mirada, soltando choques. Deixa no caminho círculos de curto-circuito que causam dano em quem pisar.'],
      ['arc','IMPEDÂNCIA','200','Cria um clone idêntico que anda reto para onde você olhava, por 10 s. Ele tem 1 de vida: se for morto, cega por 3 s quem estiver vendo.'],
      ['flash','RELÂMPAGO','300','Lança uma pequena orbe elétrica, mais lenta que um tiro. Toque de novo para explodir: quem estiver olhando para ela fica cego por 3 s.'],
      ['ult','CURTO CIRCUITO','ULT · 5 ABATES','10 s com +30% de velocidade. Toque de novo na ultimate para trocar a arma por um raio na mão: 83 de dano por segundo enquanto segura o tiro.']]},
 {id:'aurora', num:'02', name:'AURORA', cls:'SUPORTE', ico:'suporte', art:true,
  bio:'Médica e batedora do time. Descobre onde estão os inimigos antes da entrada e mantém os aliados de pé.',
  ab:[['pulse','PULSO REVELADOR','ASSINATURA · 20 s','Pulso em cone que atravessa paredes e marca os inimigos atingidos por 3 s.'],
      ['heal','CAMPO DE CURA','200 · 2 USOS','Círculo no seu pé que anda junto com você por 5 s. Cada aliado dentro recebe 40 de vida (você não se cura). Dois usos, sem espera.'],
      ['dose','DOSE RÁPIDA','300','Cura 50 de vida em você na hora.'],
      ['revive','BENEVOLÊNCIA','ULT · 5 ABATES','Revive o aliado caído mais perto, onde ele morreu, com a vida cheia, sem colete, com a arma que tinha e as habilidades que não usou.']]},
 {id:'nevoa', num:'03', name:'NÉVOA', cls:'ESPECIALISTA', ico:'especialista', art:true,
  bio:'Bruxa do gelo que exala fumaça congelante. Fecha corredores, cega quem avança e transforma o chão do bomb numa armadilha.',
  ab:[['smoke','CORTINA GÉLIDA','ASSINATURA · 3 CARGAS','Prepare e toque (ou clique) onde quiser no mapa: cria um orbe de vórtice gelado por 20 s que fecha a visão dos dois lados. Tiros atravessam. As 3 cargas não voltam no round.'],
      ['front','FRENTE FRIA','200','Rajada de vento gelado que avança 30 m no formato da sua visão. Quem é pego atira mais devagar e perde 20 de vida por 5 s (com 20 ou menos, não perde).'],
      ['pit','GEADA','300','Bola de neve que, ao bater em algo ou alguém, abre um círculo gelado: 20 de dano por segundo e lentidão.'],
      ['storm','NEVASCA','ULT · 5 ABATES','Como o Poço Peçonhento da Viper, em azul-gelo: tempestade que se espalha pelo chão a partir de você. Ninguém vê através dela; dentro, os outros enxergam só bem perto, mas você vê a zona inteira (e nada fora). Inimigos dentro perdem 50 de vida na hora e 10 por segundo (nunca morrem disso), ficam sem minimap (o seu também fica preto enquanto você estiver dentro) e recuperam a vida 2,5 s depois de sair. Dura enquanto você estiver dentro; fora, 15 s. Toque de novo para dissipar.']]},
 {id:'ferrolho', num:'04', name:'FERROLHO', cls:'OPERADOR', ico:'operador', art:true,
  bio:'Metade homem, metade máquina, movido pelo núcleo de energia no peito. Planta o Trabuco, fecha a passagem e transforma o bomb numa fortaleza.',
  ab:[['cannon','TRABUCO','ASSINATURA','Canhão que atira sozinho num arco de 180°, em rajadas de 3 tiros com 1 s de pausa entre elas. Tem 100 de vida; se for destruído, volta 25 s depois. Você ouve os tiros dele de qualquer lugar do mapa.'],
      ['wall2','CALAFETAR','200','O mecanismo cai no chão e ergue uma parede de até 5 blocos (menor em lugar apertado) por 20 s, com 600 de vida. Inimigos podem destruir a tiros.'],
      ['mine','MINA TECTÔNICA','300','Mina invisível que salta no inimigo que chega perto e explode, atingindo também quem estiver ao lado. Você ouve a explosão de qualquer lugar.'],
      ['seal','PACIFICADOR','ULT · 5 ABATES','Mecanismo no chão que conta 10 s (todos veem) e paralisa os inimigos num raio grande por 10 s, sem arma na mão. Tem 100 de vida: pode ser destruído antes.']]},
 {id:'arpao', num:'05', name:'ARPÃO', cls:'ASSASSINO', ico:'assassino', art:true,
  bio:'Guerreiro do mar criado entre pescadores. Dobra a maré a seu favor: empurra, confunde e afoga os inimigos antes que cheguem ao bomb.',
  ab:[['tide','RESSACA','ASSINATURA · 20 s','Solta um emissor no chão, virado para onde você olha. Por 10 s ele manda 2 ondas de sonar por segundo nessa direção (12 m): cada onda empurra com força quem tenta passar e deixa confuso por 3 s.'],
      ['drop','HIDROCANHÃO','200','Dispara uma frente de água no formato da sua visão, que avança 30 m (paredes bloqueiam): 70 de dano em quem ela pega, estourando onde bate.'],
      ['dive','MERGULHO','300','Prepare e toque onde quer sair (até 5 m; o círculo mostra o alcance). Afunda numa poça e sai do outro lado, atravessando paredes, barreiras de outros agentes e caixas.'],
      ['clone','CLONE DE ÁGUA','ULT · 5 ABATES','Cria um clone de água e passa a controlá-lo por 10 s. O clone brilha (o inimigo sabe que é ele) e uma coluna de água marca onde você ativou. Se o clone morrer, só ele morre e o Arpão volta para lá.']]}
];

const $ = id => document.getElementById(id);
const stage = $('stage');
let current = AGENTS[0], locked = false, left = 30, tick;

const auroraMini = '<svg viewBox="0 0 64 64" aria-hidden="true"><polygon points="12,22 16,8 32,3 48,8 52,22 54,54 42,56 22,56 10,54" fill="#B4471D" stroke="#0B0D10" stroke-width="3" stroke-linejoin="round"/><polygon points="20,22 44,22 48,38 42,52 22,52 16,38" fill="#EBC6A8" stroke="#0B0D10" stroke-width="2.5" stroke-linejoin="round"/><polygon points="16,24 18,10 32,5 46,10 48,26 42,16 32,13 24,20 20,34" fill="#B4471D" stroke="#0B0D10" stroke-width="2.5" stroke-linejoin="round"/><path d="M17 14 Q32 2 47 14" fill="none" stroke="#6B7A42" stroke-width="4"/><path d="M24 33h6M34 33h6" stroke="#0B0D10" stroke-width="2.5"/><polygon points="18,56 46,56 50,62 14,62" fill="#5E6B3B" stroke="#0B0D10" stroke-width="2.5"/></svg>';
const nevoaMini = '<svg viewBox="0 0 64 64" aria-hidden="true"><polygon points="36,2 50,14 58,32 56,56 8,56 6,32 14,14" fill="#2E3646" stroke="#0B0D10" stroke-width="3" stroke-linejoin="round"/><polygon points="20,24 44,24 48,40 42,54 22,54 16,40" fill="#D9DCE3" stroke="#0B0D10" stroke-width="2.5" stroke-linejoin="round"/><path d="M18 24h28M22 24l3-9 3 9M29 24l3-13 3 13M36 24l3-9 3 9" fill="#BFEFF2" stroke="#0B0D10" stroke-width="2" stroke-linejoin="round"/><path d="M24 34h6M34 34h6" stroke="#9FF7F1" stroke-width="3"/></svg>';
const ferrolhoMini = '<svg viewBox="0 0 64 64" aria-hidden="true"><polygon points="14,14 32,8 32,56 20,54 12,44 10,26" fill="#C08A66" stroke="#0B0D10" stroke-width="3" stroke-linejoin="round"/><polygon points="32,8 50,14 54,26 52,44 44,54 32,56" fill="#6A7482" stroke="#0B0D10" stroke-width="3" stroke-linejoin="round"/><path d="M14 16l18-6v8l-16 2z" fill="#2A2220"/><path d="M18 26l11-2" stroke="#0B0D10" stroke-width="3"/><circle cx="42" cy="30" r="6" fill="#1E2229" stroke="#0B0D10" stroke-width="2"/><circle cx="42" cy="30" r="3" fill="#3FD0C9"/><path d="M34 44h14M34 48h12" stroke="#0B0D10" stroke-width="2"/><path d="M32 8l-2 10 3 10-3 10 3 10-1 8" fill="none" stroke="#F26A21" stroke-width="2"/></svg>';
const arpaoMini = '<svg viewBox="0 0 64 64" aria-hidden="true"><polygon points="14,22 16,10 26,4 38,4 48,10 50,24 44,18 32,16 22,20" fill="#1E1A18" stroke="#0B0D10" stroke-width="3" stroke-linejoin="round"/><polygon points="18,20 46,20 50,36 44,52 20,52 14,36" fill="#A8724F" stroke="#0B0D10" stroke-width="2.5" stroke-linejoin="round"/><polygon points="14,38 24,44 32,46 40,44 50,38 44,54 32,60 20,54" fill="#1E1A18" stroke="#0B0D10" stroke-width="2.5" stroke-linejoin="round"/><path d="M20 30l8 0M36 30l8 0" stroke="#9FF7F1" stroke-width="3"/><path d="M8 4v56M3 10l5-8 5 8" stroke="#6A7482" stroke-width="3" fill="none"/></svg>';
const MINI = () => ({faisca: faiscaMini, aurora: auroraMini, nevoa: nevoaMini, ferrolho: ferrolhoMini, arpao: arpaoMini});
const faiscaMini = '<svg viewBox="0 0 64 64" aria-hidden="true"><polygon points="32,4 48,10 56,26 56,44 46,56 18,56 8,44 8,26 16,10" fill="#313843" stroke="#0B0D10" stroke-width="3" stroke-linejoin="round"/><polygon points="20,22 44,22 48,38 42,52 22,52 16,38" fill="#B9825F" stroke="#0B0D10" stroke-width="2.5" stroke-linejoin="round"/><polygon points="17,18 45,16 50,26 38,24 28,30 18,30" fill="#D9DEE4" stroke="#0B0D10" stroke-width="2.5" stroke-linejoin="round"/><rect x="16" y="31" width="33" height="7" fill="#1E2229" stroke="#0B0D10" stroke-width="2.5"/><rect x="19" y="33" width="27" height="3" fill="#3FD0C9"/><polygon points="20,42 44,42 40,54 24,54" fill="#1E2229" stroke="#0B0D10" stroke-width="2.5" stroke-linejoin="round"/></svg>';


const CX = 800, CY = 348;
const R = (a, b) => a + Math.random() * (b - a);
const FXCOL = {faisca:{flash:'#DFFFFD', accent:'#3FD0C9'}, aurora:{flash:'#C9FFF4', accent:'#7FEDE6'}, nevoa:{flash:'#EAFDFE', accent:'#CFF6F8'}, ferrolho:{flash:'#FFE2CF', accent:'#F26A21'}, arpao:{flash:'#DFF6FF', accent:'#FF9558'}};
function add(html){ const fx = $('fx'); fx.insertAdjacentHTML('beforeend', html); }
function clearFx(ms){ setTimeout(() => { $('fx').innerHTML = ''; }, ms); }
function shake(){ stage.classList.remove('shake'); void stage.offsetWidth; stage.classList.add('shake'); }
function zig(x0, y0, ang, len){
  let pts = [[x0, y0]], x = x0, y = y0, steps = 6;
  for (let i = 1; i <= steps; i++){ x = x0 + Math.cos(ang) * len * i / steps + R(-16,16); y = y0 + Math.sin(ang) * len * i / steps + R(-16,16); pts.push([x|0, y|0]); }
  return pts.map(p => p.join(',')).join(' ');
}
const FX = {
  faisca(big){
    let h = '';
    const n = big ? 46 : 14;
    for (let i = 0; i < n; i++){
      const a = R(0, Math.PI*2), d = R(120, big ? 520 : 260), w = R(10, 26);
      const col = ['#3FD0C9','#9FF7F1','#FFFFFF','#F26A21'][i % 4];
      h += `<span class="sp" style="width:${w}px;background:${col};box-shadow:0 0 8px ${col};--x0:${CX}px;--y0:${CY}px;--x1:${(CX+Math.cos(a)*d)|0}px;--y1:${(CY+Math.sin(a)*d)|0}px;--r:${(a*180/Math.PI)|0}deg;--t:${R(.5,1.1).toFixed(2)}s"></span>`;
    }
    let b = '<svg class="fxsvg" viewBox="0 0 1280 720"><g fill="none" stroke-linecap="round" stroke-linejoin="round">';
    for (let i = 0; i < (big ? 9 : 4); i++){
      const a = R(0, Math.PI*2), pts = zig(CX, CY, a, R(200, big ? 480 : 260));
      b += `<polyline class="fxbolt" points="${pts}" stroke="#3FD0C9" stroke-width="7" opacity=".6" style="filter:blur(3px)"/><polyline class="fxbolt" points="${pts}" stroke="#E6FFFD" stroke-width="2.5"/>`;
    }
    add(h + b + '</g></svg>');
    if (big) shake();
    clearFx(1400);
  },
  aurora(big){
    let h = '';
    for (let i = 0; i < (big ? 3 : 1); i++)
      h += `<svg class="hexring" viewBox="0 0 200 200" style="--t:${big?1.4:1}s;animation-delay:${i*0.22}s;opacity:0"><polygon points="100,10 178,55 178,145 100,190 22,145 22,55" fill="none" stroke="#7FEDE6" stroke-width="5"/><polygon points="100,30 160,65 160,135 100,170 40,135 40,65" fill="#3FD0C9" fill-opacity=".08" stroke="#9FF7F1" stroke-width="2" stroke-dasharray="10 8"/></svg>`;
    if (big) h += '<div class="pillar"></div>';
    for (let i = 0; i < (big ? 22 : 7); i++)
      h += `<span class="plus" style="left:${R(640,960)|0}px;top:${R(420,640)|0}px;--dx:${R(-40,40)|0}px;--t:${R(1.2,2).toFixed(2)}s;animation-delay:${R(0,.5).toFixed(2)}s;opacity:0">+</span>`;
    add(h); clearFx(2800);
  },
  nevoa(big){
    let h = '';
    if (big){
      h += '<div class="vign"></div>';
      let c = '<svg class="fxsvg" viewBox="0 0 1280 720"><g fill="none" stroke="#E6FFFD" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">';
      const starts = [[0,0,.6],[1280,0,2.5],[0,720,-.6],[1280,720,3.8],[640,0,1.57],[0,360,0],[1280,360,3.14]];
      starts.forEach(([x,y,a]) => { for (let k = 0; k < 2; k++){ const pts = zig(x, y, a + R(-.35,.35), R(160, 320)); c += `<polyline class="crack" points="${pts}" style="--len:600;stroke-dasharray:600"/>`; } });
      h += c + '</g></svg>';
    }
    for (let i = 0; i < (big ? 16 : 5); i++){
      const sz = R(120, 240)|0;
      h += `<span class="cloud" style="width:${sz}px;height:${sz}px;left:${(R(600,1000)-sz/2)|0}px;top:${(R(520,700)-sz/2)|0}px;--dx:${R(-160,160)|0}px;--dy:${R(-320,-120)|0}px;--t:${R(1.6,2.6).toFixed(2)}s;animation-delay:${R(0,.4).toFixed(2)}s;opacity:0"></span>`;
    }
    if (big) for (let i = 0; i < 14; i++){
      const a = R(0, Math.PI*2), d = R(160, 420);
      h += `<span class="shard" style="left:${CX}px;top:${CY}px;--dx:${(Math.cos(a)*d)|0}px;--dy:${(Math.sin(a)*d)|0}px;--t:${R(.8,1.4).toFixed(2)}s"></span>`;
    }
    add(h); clearFx(3000);
  },
  ferrolho(big){
    const box = {l:620, t:70, r:980, b:630};
    let h = `<span class="brk tl" style="left:${box.l}px;top:${box.t}px;--fx0:-560px;--fy0:-120px"></span>
      <span class="brk tr" style="left:${box.r-60}px;top:${box.t}px;--fx0:300px;--fy0:-120px"></span>
      <span class="brk bl" style="left:${box.l}px;top:${box.b-60}px;--fx0:-560px;--fy0:120px"></span>
      <span class="brk br" style="left:${box.r-60}px;top:${box.b-60}px;--fx0:300px;--fy0:120px"></span>`;
    if (big){
      h += '<div class="gridfx"></div><div class="laser"></div>';
      h += '<svg class="reticle" viewBox="0 0 200 200"><g fill="none" stroke="#F26A21" stroke-width="4"><circle cx="100" cy="100" r="70"/><circle cx="100" cy="100" r="40" stroke-dasharray="8 8"/><path d="M100 10v40M100 150v40M10 100h40M150 100h40"/></g><circle cx="100" cy="100" r="5" fill="#F26A21"/></svg>';
      setTimeout(shake, 450);
    }
    add(h); clearFx(1900);
  }
};
function slam(){
  stage.classList.remove('slam'); void stage.offsetWidth; stage.classList.add('slam');
  clearTimeout(window._slamT); window._slamT = setTimeout(() => stage.classList.remove('slam'), 1400);
}
FX.arpao = function(big){
  // Batida do cabo do tridente no chão: respingo, ondas e (ao travar) uma onda varrendo a tela.
  const bx = 681, by = 629, d0 = big ? 0.41 : 0.55;
  let h = '';
  const n = big ? 34 : 14;
  for (let i = 0; i < n; i++) {
    const a = R(-Math.PI, 0), d = R(50, big ? 260 : 140), sz = R(5, 12) | 0;
    h += `<span class="drop" style="width:${sz}px;height:${sz}px;left:${bx}px;top:${by}px;--dx:${(Math.cos(a)*d)|0}px;--dy:${(Math.sin(a)*d)|0}px;--t:${R(.6,1.1).toFixed(2)}s;opacity:0;animation-delay:${d0}s"></span>`;
  }
  for (let i = 0; i < (big ? 3 : 2); i++)
    h += `<span class="ripple" style="left:${bx}px;top:${by}px;width:120px;height:40px;opacity:0;animation-delay:${(d0 + i * 0.16).toFixed(2)}s"></span>`;
  if (big) h += `<div class="wave" style="animation-delay:${d0}s"></div>`;
  add(h);
  setTimeout(slam, big ? 0 : 130);
  if (big) setTimeout(shake, d0 * 1000);
  clearFx(2200);
};
function playFx(big){
  const c = FXCOL[current.id];
  stage.style.setProperty('--flash', c.flash); stage.style.setProperty('--accent', c.accent);
  FX[current.id](big);
}

function buildRoster(){
  $('roster').innerHTML = AGENTS.map(a => `<button class="ag" data-id="${a.id}" aria-pressed="${a===current}"><em>${a.num}</em>${a.art ? MINI()[a.id] : svgI(a.ico,'#5D6673')}<b>${a.name}</b></button>`).join('');
  $('roster').querySelectorAll('.ag').forEach(b => b.onclick = () => select(AGENTS.find(a => a.id === b.dataset.id)));
}
function showAbility(i){
  const a = current.ab[i];
  $('abs').querySelectorAll('.ab').forEach((b,j) => b.setAttribute('aria-pressed', j===i));
  $('desc').querySelector('h3').textContent = a[1];
  $('desc').querySelector('p').textContent = a[3];
}
function render(){
  $('cls').innerHTML = svgI(current.ico,'#F26A21') + `AGENTE ${current.num} · ${current.cls}`;
  $('name').innerHTML = [...current.name].map((c,i) => `<span style="animation-delay:${i*55}ms">${c}</span>`).join('');
  $('bio').textContent = current.bio;
  $('ghost').textContent = current.name;
  $('abs').innerHTML = current.ab.map((a,i) => `<button class="ab${i===3?' ult':''}" aria-pressed="false">${svgI(a[0], i===3?'#F26A21':(i===0?'#3FD0C9':'#EEF1F4'))}<span>${a[1]}</span><small>${a[2]}</small></button>`).join('');
  $('abs').querySelectorAll('.ab').forEach((b,i) => { b.onclick = () => showAbility(i); b.onmouseenter = () => showAbility(i); });
  showAbility(0);
  $('phIcon').innerHTML = ICON[current.ico];
  stage.dataset.agent = current.id;
  clearTimeout(window._sal); stage.classList.remove('salute');
  if (current.id === 'ferrolho') window._sal = setTimeout(() => stage.classList.add('salute'), 380);
  stage.classList.toggle('noart', !current.art);
  stage.classList.remove('enter'); void stage.offsetWidth; stage.classList.add('enter');
  $('fx').innerHTML = ''; setTimeout(() => playFx(false), 120);
}
function select(a){
  if (locked || a === current) return;
  current = a; buildRoster(); render();
}
function lockIn(){
  if (locked || gameMode === 'agents') return;
  locked = true; clearInterval(tick);
  stage.classList.add('locked');
  $('fx').innerHTML = ''; playFx(true);
  $('lock').disabled = true; $('lock').textContent = 'AGENTE TRAVADO';
  $('stamp').textContent = 'TRAVADO';
  $('roster').querySelectorAll('.ag').forEach(b => b.disabled = true);
  showTeam();
  // Treino: sem mapa. Partida: mostra o time e depois a escolha do mapa.
  if (gameMode === 'training') notifyApp({ type: 'agentLocked', agent: current.id }, 2300);
  else setTimeout(showMaps, 2300);
}
// Os 3 mapas de domain/maps.js (MAPS). As miniaturas vêm de
// scripts/gerar_miniaturas_mapas.js (assets/webview/images/maps/map_<id>.png).
const MAPS = [
  { id: 'porto', name: 'Porto', text: 'Dois bomb sites, A e B, com rotas laterais de terra e de chapa.' },
  { id: 'canal', name: 'Canal', text: 'Um portal leva o ataque de um lado para o outro do canal.' },
  { id: 'refinaria', name: 'Refinaria', text: 'Três bomb sites: A, B e C. A defesa se divide mais.' },
];
let chosenMap = null;
function showMaps(){
  chosenMap = null;
  $('mapList').innerHTML = MAPS.map((m, i) =>
    `<li><button class="mp" data-map="${m.id}" aria-pressed="false" style="animation-delay:${0.1 + i * 0.08}s">` +
    `<span class="img"><img src="images/maps/map_${m.id}.png" alt="Mapa ${m.name} visto de cima"></span>` +
    `<b>${m.name}</b><i>${m.text}</i><em>ESCOLHIDO</em></button></li>`
  ).join('');
  $('mapList').querySelectorAll('.mp').forEach((b) => { b.onclick = () => pickMap(b.dataset.map); });
  $('mapGo').disabled = true; $('mapGo').textContent = 'ESCOLHA UM MAPA';
  stage.classList.add('maps-on');
}
function pickMap(id){
  if (!MAPS.some((m) => m.id === id) || $('mapGo').textContent === 'CARREGANDO…') return;
  chosenMap = id;
  $('mapList').querySelectorAll('.mp').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.map === id)));
  $('mapGo').disabled = false; $('mapGo').textContent = 'JOGAR';
}
function confirmMap(){
  if (!chosenMap) return;
  $('mapGo').disabled = true; $('mapGo').textContent = 'CARREGANDO…';
  notifyApp({ type: 'agentLocked', agent: current.id, map: chosenMap }, 250);
}
// Você + os 4 agentes que sobraram, que ficam com os bots.
let gameMode = 'offline-bots';
// Estande de Treino: outro cabeçalho e sem escalação de bots.
// Galeria AGENTES (menu): só para ver os agentes e as habilidades; sem
// cronômetro, sem travar e sem avisar o app de nada além do `ready`.
window.setMode = function (mode) {
  gameMode = mode === 'training' || mode === 'agents' ? mode : 'offline-bots';
  $('modeLabel').textContent = { training: 'ESTANDE DE TREINO', agents: 'CONHEÇA OS AGENTES' }[gameMode] || 'OFFLINE BOTS · 5 × 5';
  $('topLabel').textContent = gameMode === 'agents' ? 'AGENTES' : 'SELEÇÃO DE AGENTE';
  stage.classList.toggle('gallery', gameMode === 'agents');
  if (gameMode === 'agents') clearInterval(tick);
};
function showTeam(){
  if (gameMode === 'training') return;
  const minis = MINI();
  const team = [current, ...AGENTS.filter(a => a !== current)];
  $('teamList').innerHTML = team.map((a, i) =>
    `<li class="${i === 0 ? 'me' : ''}" style="animation-delay:${0.35 + i * 0.09}s">${minis[a.id] || ''}<b>${i === 0 ? 'VOCÊ' : 'BOT'}</b></li>`
  ).join('');
}
// Canal do Flutter (webview_flutter); fora do app não faz nada.
function notifyApp(msg, delay){
  if (!window.AppBridge) return;
  setTimeout(() => window.AppBridge.postMessage(JSON.stringify(msg)), delay || 0);
}
function reset(){
  locked = false; left = 30; stage.classList.remove('locked'); stage.classList.remove('maps-on');
  $('lock').disabled = false; $('lock').textContent = 'TRAVAR AGENTE';
  buildRoster(); render(); startTimer();
}
function startTimer(){
  clearInterval(tick); $('timer').classList.remove('low');
  const draw = () => { $('time').textContent = '0:' + String(left).padStart(2,'0'); $('bar').style.width = (left/30*100) + '%'; $('timer').classList.toggle('low', left <= 10); };
  draw();
  tick = setInterval(() => { left--; draw(); if (left <= 0) lockIn(); }, 1000);
}
function motes(){
  let h = '';
  for (let i = 0; i < 16; i++) {
    const x = 640 + Math.random()*320, y = 360 + Math.random()*280;
    h += `<span class="mote" style="left:${x}px;top:${y}px;animation-duration:${3+Math.random()*3}s;animation-delay:${Math.random()*4}s"></span>`;
  }
  $('motes').innerHTML = h;
}
function fit(){
  const s = Math.min(innerWidth/1280, innerHeight/720);
  // Celular deitado (mais largo que 16:9): o palco estica na largura em vez
  // de deixar faixas pretas; o que é ancorado à direita vai para a borda.
  const w = Math.max(1280, Math.floor(innerWidth / s));
  stage.style.width = w + 'px';
  const t = `translate(${(innerWidth-w*s)/2}px,${(innerHeight-720*s)/2}px) scale(${s})`;
  stage.style.setProperty('--fit', t); stage.style.transform = t;
  // Palco bem reduzido (celular): textos maiores para continuarem legíveis.
  stage.classList.toggle('small', s < 0.75);
}
$('lock').onclick = lockIn; $('again').onclick = reset; $('mapGo').onclick = confirmMap;
addEventListener('resize', fit);
if (window.AppBridge) stage.classList.add('inapp');
fit(); motes(); buildRoster(); render(); startTimer();
notifyApp({ type: 'ready' });
