# Arte do Rebites para a seleção (mesmo estilo: traço #0B0D10, cores chapadas + luz/sombra).
K = '#0B0D10'
SHIRT, SHIRT_D, SHIRT_L = '#3D5A73', '#2B4256', '#557A96'
VEST, VEST_D, VEST_L = '#F26A21', '#C4521A', '#FF8A47'
STRIPE = '#E8F0F4'
PANTS, PANTS_D, PANTS_L = '#5B5040', '#463E32', '#72664F'
SKIN, SKIN_D, SKIN_L = '#C68B62', '#A5704C', '#D9A27A'
BEARD, BEARD_D = '#4A2F1F', '#352015'
HELM, HELM_D, HELM_L = '#F2B233', '#C98E22', '#FFD36B'
MUFF, MUFF_D = '#D63A2A', '#A82A1E'
METAL, METAL_D, METAL_L = '#8792A0', '#4A525E', '#B3BCC7'
BELT, BELT_D = '#4A3426', '#33241A'
GLOVE, GLOVE_D = '#7A5A3A', '#5E4429'
CEM, CEM_D, CEM_L = '#9C968A', '#77716A', '#C2BDB2'
LENS, LENS_H = '#7FD8F0', '#E8FBFF'
out = []
def P(pts, fill, sw=4, extra=''):
    d = 'M' + ' L'.join(f'{x},{y}' for x, y in pts) + ' Z'
    out.append(f'<path d="{d}" fill="{fill}" stroke="{K}" stroke-width="{sw}" stroke-linejoin="round"{extra}/>')
def F(pts, fill, extra=''):
    d = 'M' + ' L'.join(f'{x},{y}' for x, y in pts) + ' Z'
    out.append(f'<path d="{d}" fill="{fill}"{extra}/>')
def L(d, color, w, extra=''):
    out.append(f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"{extra}/>')
def raw(s): out.append(s)

raw('<defs><filter id="rbglow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>')
# sombra e rachaduras no chão (a pisada do martelete)
raw('<ellipse cx="300" cy="846" rx="200" ry="20" fill="#000" opacity=".45"/>')
raw('<g class="rb-cracks">')
# Rachaduras grandes saindo da bota que pisa (esquerda da tela) e menores da outra.
CRACKS = [
    'M240,846 L200,858 L168,850 L128,866 L92,860 L64,874',
    'M200,858 L192,884 L204,906',
    'M168,850 L150,832 L118,830',
    'M128,866 L122,892 L98,904',
    'M240,846 L252,872 L238,896 L248,924',
    'M240,846 L292,860 L338,852 L388,868 L432,860 L478,876 L520,870',
    'M338,852 L346,880 L330,902',
    'M432,860 L446,840 L476,836',
    'M388,868 L398,896 L420,910',
    'M292,860 L286,888',
    'M92,860 L84,838',
    'M478,876 L486,902',
]
for d in CRACKS:
    L(d, K, 8)
    L(d, HELM, 3)
# Lascas de chão levantadas em volta da pisada.
for x, y, w in [(150, 842, 16), (214, 870, 12), (276, 876, 14), (122, 878, 10), (360, 874, 12), (198, 836, 10)]:
    P([(x - w / 2, y), (x + w / 2, y - 3), (x + w / 2 + 3, y + 6), (x - w / 2 + 2, y + 8)], '#6E675D', 2.5)
raw('</g>')
# poeira da pisada
raw('<g class="rb-dust">')
for x, y, r in [(176, 836, 20), (140, 828, 14), (262, 840, 16), (214, 822, 12), (120, 842, 12)]:
    raw(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#D9D3C6" opacity=".45"/>')
raw('</g>')

# ── Pernas e botas de trabalho (couro, biqueira e solado grosso) ──
def boot(cx, flip):
    """Bota vista de frente: cano com cadarço, dobra no topo, biqueira larga e solado."""
    # Cano
    P([(cx - 26, 752), (cx + 26, 752), (cx + 30, 804), (cx - 30, 804)], '#6B4A2E')
    F([(cx + 10, 752), (cx + 26, 752), (cx + 30, 804), (cx + 14, 804)], '#4E3420')
    F([(cx - 26, 752), (cx - 18, 752), (cx - 22, 804), (cx - 30, 804)], '#8A6440')
    # Dobra (colarinho acolchoado)
    P([(cx - 28, 746), (cx + 28, 746), (cx + 28, 760), (cx - 28, 760)], '#3A2716', 3.5)
    # Lingueta e cadarço cruzado
    P([(cx - 9, 748), (cx + 9, 748), (cx + 8, 800), (cx - 8, 800)], '#7A5636', 2.5)
    for k in range(4):
        y = 764 + k * 10
        L(f'M{cx - 10},{y} L{cx + 10},{y + 6} M{cx + 10},{y} L{cx - 10},{y + 6}', '#E8D7B0', 2.2)
        raw(f'<circle cx="{cx - 11}" cy="{y + 3}" r="2" fill="{METAL_L}" stroke="{K}" stroke-width="1"/>')
        raw(f'<circle cx="{cx + 11}" cy="{y + 3}" r="2" fill="{METAL_L}" stroke="{K}" stroke-width="1"/>')
    # Pé: biqueira larga e arredondada (aço por baixo do couro)
    out.append(f'<path d="M{cx - 32},{800} L{cx + 32},{800} Q{cx + 44},{812} {cx + 40},{832} L{cx - 40},{832} Q{cx - 44},{812} {cx - 32},{800} Z" fill="#6B4A2E" stroke="{K}" stroke-width="4" stroke-linejoin="round"/>')
    out.append(f'<path d="M{cx - 18},{806} Q{cx},{800} {cx + 18},{806} L{cx + 22},{830} L{cx - 22},{830} Z" fill="#8A6440"/>')
    L(f'M{cx - 30},{818} Q{cx},{812} {cx + 30},{818}', '#3A2716', 2.5)
    # Solado grosso com cravos
    P([(cx - 44, 830), (cx + 44, 830), (cx + 46, 848), (cx - 46, 848)], '#24272C')
    for k in range(-4, 5):
        L(f'M{cx + k * 10},{838} L{cx + k * 10 + 4},{846}', '#3E434B', 2.5)
    F([(cx - 44, 830), (cx + 44, 830), (cx + 44, 834), (cx - 44, 834)], '#C9A36A')  # costura do solado

raw('<g class="rb-stomp">')
legL = [(258, 476), (300, 476), (292, 600), (276, 640), (268, 756), (214, 756), (226, 640), (236, 560)]
P(legL, PANTS)
F([(282, 476), (300, 476), (292, 600), (276, 640), (268, 756), (252, 756), (256, 640), (272, 600)], PANTS_D)
F([(258, 476), (266, 476), (244, 560), (232, 640), (220, 756), (214, 756), (226, 640), (236, 560)], PANTS_L)
P([(220, 606), (264, 610), (260, 654), (224, 658), (214, 632)], METAL_D)
L('M226,622 L254,624', METAL_L, 3)
boot(241, -1)
raw('</g>')
legR = [(300, 476), (344, 476), (354, 560), (364, 640), (374, 756), (322, 756), (322, 640), (308, 560)]
P(legR, PANTS)
F([(326, 476), (344, 476), (354, 560), (364, 640), (374, 756), (358, 756), (348, 640), (334, 560)], PANTS_D)
P([(318, 606), (362, 602), (368, 634), (360, 660), (322, 656)], METAL_D)
L('M326,620 L354,618', METAL_L, 3)
boot(348, 1)

# ── Tronco: camisa azul + colete laranja com faixas refletivas ──
torso = [(244, 304), (356, 304), (382, 336), (372, 420), (352, 484), (248, 484), (228, 420), (218, 336)]
P(torso, SHIRT)
vest = [(250, 312), (350, 312), (374, 340), (366, 420), (350, 470), (250, 470), (234, 420), (226, 340)]
P(vest, VEST)
F([(324, 312), (350, 312), (374, 340), (366, 420), (350, 470), (330, 470), (348, 420), (352, 344)], VEST_D)
F([(250, 312), (264, 312), (248, 344), (246, 420), (262, 470), (250, 470), (234, 420), (226, 340)], VEST_L)
# abertura do colete (camisa aparecendo) e zíper
P([(286, 312), (314, 312), (306, 470), (294, 470)], SHIRT, 3)
L('M300,316 L300,466', METAL_D, 2.5)
# faixas refletivas
for y in (398, 430):
    F([(232, y), (290, y), (290, y + 12), (234, y + 12)], STRIPE, ' class="rb-reflect"')
    F([(310, y), (368, y), (366, y + 12), (310, y + 12)], STRIPE, ' class="rb-reflect"')
    L(f'M232,{y} L290,{y} M232,{y+12} L290,{y+12} M310,{y} L368,{y} M310,{y+12} L366,{y+12}', K, 2.5)
F([(258, 314), (270, 314), (270, 398), (258, 398)], STRIPE, ' class="rb-reflect"')
F([(330, 314), (342, 314), (342, 398), (330, 398)], STRIPE, ' class="rb-reflect"')
L('M258,314 L258,398 M270,314 L270,398 M330,314 L330,398 M342,314 L342,398', K, 2.5)
# bolso com caneta e lápis
P([(312, 350), (344, 348), (346, 380), (314, 382)], VEST_D, 3)
L('M322,352 L322,334 M332,352 L334,338', K, 6); L('M322,352 L322,334', '#2A6BD6', 3); L('M332,352 L334,338', HELM, 3)
# gola
P([(266, 292), (334, 292), (342, 316), (258, 316)], SHIRT_D)

# ── Cinto de ferramentas ──
P([(246, 456), (354, 456), (356, 486), (244, 486)], BELT)
F([(246, 476), (354, 476), (356, 486), (244, 486)], BELT_D)
P([(288, 452), (312, 452), (314, 490), (286, 490)], METAL)
# bolsa e martelo à esquerda (da tela)
P([(232, 470), (270, 470), (266, 524), (236, 524)], BELT)
L('M246,476 L244,546', K, 8); L('M246,476 L244,546', '#8A5A3C', 4)
P([(228, 466), (262, 464), (262, 476), (228, 478)], METAL_D, 3.5)
# trena amarela à direita
raw(f'<rect x="256" y="488" width="26" height="24" rx="5" fill="{HELM}" stroke="{K}" stroke-width="3"/>')
raw(f'<circle cx="269" cy="500" r="5.5" fill="{HELM_D}" stroke="{K}" stroke-width="2"/>')
L('M282,506 L290,506', METAL_L, 2.5)

# ── Braço esquerdo (da tela): erguido, segurando a granada de cimento ──
def Q(d, fill, sw=4):
    out.append(f'<path d="{d}" fill="{fill}" stroke="{K}" stroke-width="{sw}" stroke-linejoin="round"/>')
def QF(d, fill):
    out.append(f'<path d="{d}" fill="{fill}"/>')
# Ombro/bíceps grande dentro da manga arregaçada
Q('M250,318 Q208,306 190,340 Q176,374 194,406 L238,412 Q248,370 250,318 Z', SKIN)
QF('M232,330 Q244,360 238,412 L226,410 Q232,370 222,334 Z', SKIN_D)
QF('M206,346 Q198,372 204,396 L212,398 Q206,372 214,348 Z', SKIN_L)
L('M214,364 Q224,374 232,366', SKIN_D, 2.5)  # risco do bíceps
# Manga arregaçada (dobra do tecido)
Q('M252,312 Q222,304 200,326 L206,352 Q226,336 254,344 Z', SHIRT)
Q('M204,348 Q226,334 254,342 L252,354 Q228,348 208,360 Z', SHIRT_L, 3)
# Antebraço, mão e granada juntos: o grupo gira no cotovelo (a mão não solta do pulso).
raw('<g class="rb-cement">')
# Antebraço grosso subindo até a mão
Q('M234,412 Q206,420 192,404 L166,338 Q170,322 192,324 L222,388 Q232,398 234,412 Z', SKIN)
QF('M222,388 L192,324 L200,326 L230,394 Z', SKIN_D)
L('M184,350 Q190,368 200,380', SKIN_D, 2.2)  # músculo do antebraço
L('M196,340 Q204,354 206,370', SKIN_L, 2)
raw(f'<rect x="164" y="326" width="36" height="12" rx="3" fill="{K}" transform="rotate(-24 182 332)"/>')  # munhequeira
raw(f'<rect x="166" y="328" width="32" height="8" rx="2" fill="{VEST}" transform="rotate(-24 182 332)"/>')
# Granada de cimento na mão
raw(f'<circle cx="178" cy="276" r="30" fill="{CEM}" stroke="{K}" stroke-width="4"/>')
F([(160, 262), (176, 252), (170, 270)], CEM_L)
L('M150,276 Q178,288 206,276', K, 3)
raw(f'<rect x="166" y="240" width="24" height="10" rx="2" fill="{HELM}" stroke="{K}" stroke-width="3"/>')
for x, y in [(166, 290), (188, 268), (194, 292), (172, 304)]:
    raw(f'<circle cx="{x}" cy="{y}" r="3" fill="{CEM_D}"/>')
# Mão de luva segurando por baixo: palma, quatro dedos abraçando a bola e o polegar.
Q('M160,322 Q152,306 158,294 L198,292 Q206,306 200,322 Z', GLOVE)
QF('M188,294 L198,292 Q206,306 200,322 L190,322 Q196,306 188,294 Z', GLOVE_D)
for k, (fx, fy) in enumerate([(150, 296), (160, 290), (172, 288), (184, 289)]):
    Q(f'M{fx},{fy + 8} Q{fx - 4},{fy - 6} {fx + 4},{fy - 12} Q{fx + 12},{fy - 10} {fx + 11},{fy + 4} Z', GLOVE, 2.5)
    L(f'M{fx + 2},{fy - 4} Q{fx + 6},{fy - 7} {fx + 9},{fy - 4}', GLOVE_D, 1.6)  # junta
Q('M200,300 Q214,292 214,278 Q210,270 204,276 Q202,288 194,294 Z', GLOVE, 2.5)  # polegar
L('M166,312 L194,310', GLOVE_D, 2)  # costura da luva
raw('</g>')

# ── Braço direito: mão fechada no quadril ──
Q('M350,318 Q392,306 410,340 Q424,374 406,406 L364,412 Q354,370 350,318 Z', SKIN)
QF('M384,326 Q404,348 404,404 L392,406 Q398,368 380,330 Z', SKIN_D)
L('M376,364 Q386,374 394,364', SKIN_D, 2.5)
Q('M348,312 Q378,304 400,326 L394,352 Q374,336 346,344 Z', SHIRT)
Q('M396,348 Q374,334 346,342 L348,354 Q372,348 392,360 Z', SHIRT_L, 3)
# Antebraço descendo em diagonal até o quadril
Q('M366,410 Q396,418 410,404 L392,452 Q380,466 362,458 L364,440 Q372,424 366,410 Z', SKIN)
QF('M396,410 L410,404 L392,452 L384,452 Z', SKIN_D)
L('M386,420 Q382,436 376,448', SKIN_D, 2.2)
# Mão de luva apoiada no quadril: costas da mão com tendões e fecho, quatro
# dedos dobrados por cima do cinto (nós e falanges), polegar para frente.
Q('M354,446 Q344,462 350,482 Q360,492 380,490 Q394,484 394,466 Q394,452 386,444 Z', GLOVE)
QF('M380,446 L386,444 Q394,452 394,466 Q394,484 380,490 L376,488 Q388,476 386,462 Q386,452 380,446 Z', GLOVE_D)
QF('M356,450 Q350,462 354,476 L360,476 Q356,462 362,450 Z', '#8E6B48')
L('M364,452 L360,470 M372,451 L370,472 M380,452 L380,470', GLOVE_D, 1.8)  # tendões
raw(f'<rect x="362" y="456" width="22" height="7" rx="2" fill="#3A2716" stroke="{K}" stroke-width="1.5" transform="rotate(-6 373 459)"/>')  # fecho
# Dedos dobrados (do indicador ao mínimo), cada um com duas falanges e o nó.
for k in range(4):
    y = 462 + k * 7.4
    x = 350 + k * 1.2
    Q(f'M{x + 6},{y} Q{x - 10},{y - 1} {x - 13},{y + 3.6} Q{x - 12},{y + 8} {x - 4},{y + 8} L{x + 7},{y + 8} Z', GLOVE, 2.2)
    QF(f'M{x - 10},{y + 4} Q{x - 9},{y + 7} {x - 4},{y + 7} L{x + 4},{y + 7} L{x + 4},{y + 5.5} L{x - 6},{y + 5.5} Z', GLOVE_D)
    L(f'M{x - 4},{y + 0.8} L{x - 4},{y + 7}', GLOVE_D, 1.3)
    raw(f'<circle cx="{x + 2}" cy="{y + 3.2}" r="1.3" fill="{GLOVE_D}"/>')
# Polegar para frente, por cima do cinto
Q('M386,470 Q398,472 402,482 Q402,490 394,490 Q388,484 380,482 Z', GLOVE, 2.5)
L('M392,478 Q396,481 397,486', GLOVE_D, 1.4)
# Punho da luva e munhequeira
raw(f'<rect x="352" y="438" width="38" height="11" rx="3" fill="{K}" transform="rotate(-8 371 443)"/>')
raw(f'<rect x="354" y="440" width="34" height="7" rx="2" fill="{VEST}" transform="rotate(-8 371 443)"/>')

# ── Cabeça ──
P([(286, 268), (314, 268), (316, 298), (284, 298)], SKIN)
F([(302, 268), (314, 268), (316, 298), (304, 298)], SKIN_D)
face = [(262, 178), (338, 178), (348, 222), (338, 266), (300, 286), (262, 266), (252, 222)]
P(face, SKIN)
F([(320, 178), (338, 178), (348, 222), (338, 266), (300, 286), (318, 264), (330, 222)], SKIN_D)
# barba
P([(254, 226), (346, 226), (340, 266), (300, 292), (260, 266)], BEARD)
F([(318, 226), (346, 226), (340, 266), (300, 292), (316, 266)], BEARD_D)
P([(284, 254), (316, 254), (312, 266), (288, 266)], SKIN_D, 3)
L('M288,260 Q300,266 312,258', K, 3)
L('M300,228 L296,244 L304,246', SKIN_D, 3.5)
# protetor auricular (concha vermelha + arco preto por cima do capacete)
L('M246,214 Q244,108 300,104 Q356,108 354,214', K, 10)
L('M246,214 Q244,108 300,104 Q356,108 354,214', '#2A2D33', 5)
for cx in (242, 358):
    raw(f'<rect x="{cx - 14}" y="196" width="28" height="44" rx="10" fill="{MUFF}" stroke="{K}" stroke-width="4"/>')
    raw(f'<rect x="{cx - 8}" y="204" width="8" height="28" rx="4" fill="{MUFF_D}"/>')
# óculos de EPI (lente única azulada)
P([(250, 190), (350, 190), (354, 222), (300, 228), (246, 222)], '#2A2D33')
raw('<g class="rb-goggles">')
P([(258, 194), (342, 194), (344, 216), (300, 222), (256, 216)], LENS, 3)
F([(264, 198), (290, 198), (276, 210), (264, 210)], LENS_H)
raw('</g>')
# capacete: casco, crista e aba
P([(244, 182), (246, 136), (268, 106), (300, 96), (332, 106), (354, 136), (356, 182)], HELM)
F([(318, 100), (332, 106), (354, 136), (356, 182), (334, 182), (334, 136)], HELM_D)
F([(246, 136), (268, 106), (280, 102), (262, 140), (262, 182), (244, 182)], HELM_L)
P([(290, 96), (310, 96), (312, 180), (288, 180)], HELM_D, 3.5)
P([(226, 176), (374, 176), (380, 192), (220, 192)], HELM)
F([(320, 176), (374, 176), (380, 192), (320, 192)], HELM_D)
# emblema
raw(f'<rect x="258" y="138" width="24" height="16" rx="3" fill="{VEST}" stroke="{K}" stroke-width="3"/>')

body = '\n'.join(out)
label = ('Rebites, campeão especialista: engenheiro civil de barba com capacete de obra amarelo, protetor auricular vermelho, '
         'óculos de EPI azulados, braços musculosos com mangas arregaçadas, colete laranja com faixas refletivas, cinto de '
         'ferramentas e botas de trabalho robustas pisando forte e rachando o chão; segura uma granada de cimento')
svg = f'<svg class="art" viewBox="40 60 540 800" role="img" aria-label="{label}">\n{body}\n</svg>'
open('rebites_art.svg', 'w').write(svg)
open('preview.svg', 'w').write(svg.replace('<svg class="art"', '<svg xmlns="http://www.w3.org/2000/svg" width="540" height="800" style="background:#14181F"', 1).replace('class="art" ', ''))
