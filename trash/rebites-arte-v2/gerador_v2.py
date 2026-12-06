# Rebites v2 — proporções realistas (como Arpão/Ferrolho): cabeça menor, ombros
# largos, braços fortes, botas de trabalho. Facetas de luz/sombra e traço #0B0D10.
K = '#0B0D10'
SK, SKD, SKL, SKS = '#B57A52', '#93603F', '#CC946A', '#7E4F33'
BEARD, BEARD_D = '#3A2418', '#28170F'
SH, SHD, SHL = '#2E4A63', '#223849', '#3E6080'
VE, VED, VEL = '#F26A21', '#C4521A', '#FF8A47'
RF, RFD = '#DDE2E7', '#9AA3AD'
PA, PAD, PAL = '#6A5B45', '#524634', '#7E6E55'
BO, BOD, BOL, BOC = '#6B4A2E', '#4E3420', '#8A6440', '#3A2716'
HE, HED, HEL = '#F2B233', '#C98E22', '#FFD36B'
MU, MUD = '#D63A2A', '#A82A1E'
ME, MED, MEL = '#8792A0', '#4A525E', '#B3BCC7'
CE, CED, CEL = '#9C968A', '#77716A', '#C2BDB2'
out = []
def d(pts):
    return 'M' + ' L'.join(f'{x:g},{y:g}' for x, y in pts) + ' Z'
def P(pts, fill, sw=3):
    out.append(f'<path d="{d(pts)}" fill="{fill}" stroke="{K}" stroke-width="{sw}" stroke-linejoin="round"/>')
def F(pts, fill, extra=''):
    out.append(f'<path d="{d(pts)}" fill="{fill}"{extra}/>')
def Q(path, fill, sw=3):
    out.append(f'<path d="{path}" fill="{fill}" stroke="{K}" stroke-width="{sw}" stroke-linejoin="round"/>')
def QF(path, fill):
    out.append(f'<path d="{path}" fill="{fill}"/>')
def L(path, color, w, extra=''):
    out.append(f'<path d="{path}" fill="none" stroke="{color}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"{extra}/>')
def raw(x):
    out.append(x)

# ── Chão: sombra, rachaduras e poeira ──
raw('<ellipse cx="300" cy="846" rx="170" ry="18" fill="#000" opacity=".45"/>')
raw('<g class="rb-cracks">')
CRACKS = ['M254,846 L214,858 L180,850 L140,866 L104,858 L72,872', 'M214,858 L206,884 L218,906', 'M180,850 L162,832 L130,830',
          'M140,866 L134,892 L110,904', 'M254,846 L264,872 L250,896 L260,922', 'M254,846 L306,860 L352,852 L400,868 L446,860 L492,876 L530,868',
          'M352,852 L360,880 L344,902', 'M446,860 L460,840 L490,836', 'M400,868 L410,896 L432,910', 'M306,860 L300,888', 'M104,858 L96,836', 'M492,876 L500,902']
for c in CRACKS:
    L(c, K, 7)
    L(c, HE, 2.6)
for x, y, w in [(160, 842, 15), (226, 870, 11), (290, 876, 13), (132, 878, 10), (374, 874, 11), (210, 836, 9)]:
    P([(x - w / 2, y), (x + w / 2, y - 3), (x + w / 2 + 3, y + 6), (x - w / 2 + 2, y + 8)], '#6E675D', 2)
raw('</g>')
raw('<g class="rb-dust">')
for x, y, r in [(186, 834, 20), (150, 826, 14), (272, 838, 16), (226, 820, 12), (128, 840, 12)]:
    raw(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#D9D3C6" opacity=".45"/>')
raw('</g>')

# ── Botas ──
def boot(cx):
    P([(cx - 24, 756), (cx + 24, 756), (cx + 27, 804), (cx - 27, 804)], BO)
    F([(cx + 9, 756), (cx + 24, 756), (cx + 27, 804), (cx + 12, 804)], BOD)
    F([(cx - 24, 756), (cx - 17, 756), (cx - 20, 804), (cx - 27, 804)], BOL)
    P([(cx - 26, 750), (cx + 26, 750), (cx + 26, 763), (cx - 26, 763)], BOC, 2.5)
    P([(cx - 8, 752), (cx + 8, 752), (cx + 7, 800), (cx - 7, 800)], '#7A5636', 2)
    for k in range(4):
        y = 766 + k * 9
        L(f'M{cx - 9},{y} L{cx + 9},{y + 5} M{cx + 9},{y} L{cx - 9},{y + 5}', '#E8D7B0', 2)
        for sx in (-10, 10):
            raw(f'<circle cx="{cx + sx}" cy="{y + 2.5}" r="1.8" fill="{MEL}" stroke="{K}" stroke-width=".8"/>')
    Q(f'M{cx - 29},800 L{cx + 29},800 Q{cx + 40},811 {cx + 37},830 L{cx - 37},830 Q{cx - 40},811 {cx - 29},800 Z', BO)
    QF(f'M{cx - 16},806 Q{cx},800 {cx + 16},806 L{cx + 20},828 L{cx - 20},828 Z', BOL)
    QF(f'M{cx + 16},806 Q{cx + 34},810 {cx + 34},828 L{cx + 20},828 Z', BOD)
    L(f'M{cx - 27},817 Q{cx},811 {cx + 27},817', BOC, 2)
    P([(cx - 41, 829), (cx + 41, 829), (cx + 43, 846), (cx - 43, 846)], '#24272C')
    for k in range(-3, 4):
        L(f'M{cx + k * 11},837 L{cx + k * 11 + 4},844', '#3E434B', 2.2)
    F([(cx - 41, 829), (cx + 41, 829), (cx + 41, 832.5), (cx - 41, 832.5)], '#C9A36A')

def kneepad(cx, cy):
    P([(cx - 20, cy - 22), (cx + 20, cy - 24), (cx + 24, cy + 2), (cx + 18, cy + 24), (cx - 18, cy + 24), (cx - 24, cy)], MED)
    F([(cx + 6, cy - 23), (cx + 20, cy - 24), (cx + 24, cy + 2), (cx + 18, cy + 24), (cx + 6, cy + 24)], '#3A4049')
    L(f'M{cx - 14},{cy - 10} L{cx + 12},{cy - 12}', MEL, 2.2)
    L(f'M{cx - 26},{cy - 4} L{cx - 20},{cy - 4} M{cx + 20},{cy - 4} L{cx + 27},{cy - 4}', K, 3)

# Perna esquerda da tela (a que pisa) num grupo.
raw('<g class="rb-stomp">')
P([(256, 488), (302, 488), (298, 560), (286, 640), (278, 760), (230, 760), (234, 640), (242, 560)], PA)
F([(284, 488), (302, 488), (298, 560), (286, 640), (278, 760), (262, 760), (268, 640), (280, 560)], PAD)
F([(256, 488), (264, 488), (250, 560), (240, 640), (236, 760), (230, 760), (234, 640), (242, 560)], PAL)
P([(236, 556), (256, 554), (258, 600), (238, 602)], PAD, 2)  # bolso cargo
L('M238,566 L256,564', PA, 1.6)
L('M282,500 L276,560 M262,700 Q268,720 264,744', PAD, 1.6)  # dobras
kneepad(260, 640)
boot(254)
raw('</g>')
P([(298, 488), (346, 488), (356, 560), (366, 640), (372, 760), (326, 760), (318, 640), (306, 560)], PA)
F([(328, 488), (346, 488), (356, 560), (366, 640), (372, 760), (356, 760), (348, 640), (338, 560)], PAD)
P([(352, 556), (370, 558), (368, 604), (350, 602)], PAD, 2)
L('M352,566 L370,568', PA, 1.6)
L('M322,500 L326,560 M340,700 Q334,720 338,744', PAD, 1.6)
kneepad(342, 640)
boot(348)

# ── Tronco: camisa, colete, faixas refletivas ──
P([(282, 286), (318, 286), (354, 296), (388, 310), (380, 362), (366, 424), (354, 484), (246, 484), (234, 424), (220, 362), (212, 310), (246, 296)], SH)
F([(320, 290), (354, 296), (388, 310), (380, 362), (366, 424), (354, 484), (330, 484), (346, 424), (356, 362), (348, 308)], SHD)
# colarinho e botões
P([(280, 284), (300, 300), (320, 284), (326, 296), (300, 314), (274, 296)], SHL, 2.5)
# Colete (dois painéis, abertura em V)
P([(240, 304), (286, 300), (296, 330), (298, 476), (248, 476), (236, 420), (230, 352)], VE)
P([(314, 300), (360, 304), (370, 352), (364, 420), (352, 476), (302, 476), (304, 330)], VE)
F([(334, 302), (360, 304), (370, 352), (364, 420), (352, 476), (334, 476), (344, 420), (348, 352)], VED)
F([(240, 304), (252, 303), (244, 352), (248, 420), (258, 476), (248, 476), (236, 420), (230, 352)], VEL)
for x in (296, 302, 308):
    pass
L('M300,316 L300,476', SHD, 2)
for y in (334, 366, 398, 430):
    raw(f'<circle cx="300" cy="{y}" r="2.4" fill="{SHL}" stroke="{K}" stroke-width="1"/>')
# faixas refletivas: duas horizontais e as alças sobre os ombros
for y in (404, 440):
    P([(233, y), (297, y), (297, y + 12), (235, y + 12)], RF, 2)
    P([(303, y), (367, y), (365, y + 12), (303, y + 12)], RF, 2)
    F([(333, y + 1), (366, y + 1), (364.5, y + 11), (333, y + 11)], RFD)
P([(256, 303), (268, 302), (270, 404), (258, 404)], RF, 2)
P([(332, 302), (344, 303), (342, 404), (330, 404)], RF, 2)
F([(337, 303), (344, 303), (342, 403), (335, 403)], RFD)
# crachá e caneta no bolso do colete
P([(310, 336), (336, 334), (338, 362), (312, 364)], VED, 2)
L('M318,336 L318,320 M326,336 L328,322', K, 5)
L('M318,336 L318,320', '#2A6BD6', 2.6)
L('M326,336 L328,322', HE, 2.6)
P([(262, 346), (282, 345), (283, 370), (263, 371)], '#F4F4F0', 1.8)
F([(265, 350), (280, 349.5), (280, 357), (265, 357.5)], '#2A6BD6')
L('M266,363 L279,362 M266,367 L276,366.5', '#6E7886', 1.2)

# ── Cinto de ferramentas ──
P([(244, 474), (356, 474), (358, 498), (242, 498)], '#4A3426')
F([(244, 490), (356, 490), (358, 498), (242, 498)], '#33241A')
P([(288, 470), (312, 470), (314, 502), (286, 502)], ME, 2.5)
P([(294, 478), (306, 478), (307, 494), (293, 494)], MED, 1.5)
# bolsa com martelo (esquerda da tela) e trena (direita)
P([(226, 486), (256, 486), (254, 536), (230, 536)], '#5A3F2C')
F([(244, 487), (256, 486), (254, 536), (246, 536)], '#3F2C1F')
L('M238,480 L236,552', K, 7)
L('M238,480 L236,552', '#8A5A3C', 3.5)
P([(222, 474), (254, 472), (254, 484), (222, 486)], MED, 2.5)
L('M226,477 L250,476', MEL, 1.6)
raw(f'<rect x="346" y="490" width="24" height="22" rx="5" fill="{HE}" stroke="{K}" stroke-width="2.5"/>')
raw(f'<circle cx="358" cy="501" r="5" fill="{HED}" stroke="{K}" stroke-width="1.6"/>')
L('M370,506 L378,506', MEL, 2.2)

# ── Braço direito do personagem (esquerda da tela): erguido com a granada ──
# Ombro/manga arregaçada e bíceps
Q('M246,300 Q216,300 206,326 L210,352 Q228,344 244,348 Z', SH)
Q('M208,350 Q226,342 244,348 L242,358 Q226,354 210,362 Z', SHL, 2.2)
Q('M210,360 Q194,384 196,412 L230,414 Q242,390 242,358 Q226,354 210,360 Z', SK)
QF('M230,362 Q242,380 230,414 L222,414 Q232,388 226,362 Z', SKD)
QF('M204,372 Q198,392 202,408 L208,408 Q204,392 210,374 Z', SKL)
L('M210,384 Q220,392 228,386', SKS, 1.8)
raw('<g class="rb-cement">')
# Antebraço grosso subindo
Q('M200,418 Q190,400 186,372 L176,340 Q186,330 202,334 L214,370 Q224,398 230,414 Q216,424 200,418 Z', SK)
QF('M202,334 L214,370 Q224,398 230,414 L222,416 Q214,394 206,368 L196,336 Z', SKD)
QF('M180,344 L188,372 Q192,394 198,410 L194,410 Q186,392 182,372 L176,346 Z', SKL)
L('M190,356 Q196,374 202,388 M200,346 Q206,360 208,372', SKS, 1.5)
# munhequeira
Q('M174,338 L204,330 L207,341 L177,349 Z', K, 1.5)
QF('M176,340 L203,333 L205,339 L178,346 Z', VE)
# Mão por baixo da granada: palma, quatro dedos subindo pela frente da bola, polegar
raw(f'<circle cx="190" cy="282" r="27" fill="{CE}" stroke="{K}" stroke-width="3"/>')
QF('M172,270 Q178,258 192,256 Q180,262 176,274 Z', CEL)
QF('M206,266 Q216,280 210,300 Q204,306 196,308 Q210,294 206,266 Z', CED)
L('M164,282 Q190,294 216,282', K, 2.4)
L('M178,268 L186,262 M200,272 L208,276', CED, 1.4)
raw(f'<rect x="179" y="248" width="22" height="9" rx="2" fill="{HE}" stroke="{K}" stroke-width="2.4"/>')
raw(f'<circle cx="203" cy="250" r="5" fill="none" stroke="{MEL}" stroke-width="2"/>')
for x, y in [(178, 292), (198, 270), (204, 294), (186, 302)]:
    raw(f'<circle cx="{x}" cy="{y}" r="2.4" fill="{CED}"/>')
Q('M170,334 Q164,318 170,306 L208,302 Q214,316 206,332 Z', SK)
QF('M198,304 L208,302 Q214,316 206,332 L198,332 Q204,318 198,304 Z', SKD)
for k, fx in enumerate([166, 176.5, 187, 197.5]):
    fy = 306 - (1 if k in (1, 2) else 0) * 3
    Q(f'M{fx},{fy + 4} L{fx},{fy - 12} Q{fx + 5},{fy - 19} {fx + 10},{fy - 12} L{fx + 10},{fy + 4} Z', SK, 2)
    L(f'M{fx + 1.5},{fy - 3} L{fx + 7.5},{fy - 3}', SKS, 1.2)
    raw(f'<rect x="{fx + 2.8}" y="{fy - 15}" width="4.4" height="3.6" rx="1.2" fill="#E8C3A4" stroke="{SKS}" stroke-width=".7"/>')
L('M172,316 Q190,320 204,316', SKS, 1.4)  # nós dos dedos
Q('M208,318 Q220,312 222,298 Q218,290 212,296 Q210,306 202,312 Z', SK, 2)  # polegar
raw('</g>')

# ── Braço esquerdo do personagem (direita da tela): caído, punho fechado ──
Q('M354,300 Q384,300 394,326 L390,352 Q372,344 356,348 Z', SH)
QF('M372,302 Q388,306 394,326 L390,352 L380,348 Q384,326 372,302 Z', SHD)
Q('M392,350 Q374,342 356,348 L358,358 Q374,354 390,362 Z', SHL, 2.2)
Q('M390,360 Q408,384 404,414 L370,416 Q358,390 358,358 Q374,354 390,360 Z', SK)
QF('M392,362 Q408,386 404,414 L394,414 Q400,390 386,364 Z', SKD)
L('M372,386 Q382,394 392,388', SKS, 1.8)
Q('M372,414 L404,412 Q412,440 410,470 L404,490 L382,492 Q374,466 372,440 Z', SK)
QF('M396,412 L404,412 Q412,440 410,470 L404,490 L398,490 Q404,466 402,440 Z', SKD)
QF('M376,420 Q378,446 384,470 L380,470 Q374,446 374,420 Z', SKL)
L('M386,424 Q390,446 392,466', SKS, 1.5)
Q('M380,486 L408,482 L410,493 L382,497 Z', K, 1.5)
QF('M382,488 L406,484.5 L407.5,491 L383.5,494.5 Z', VE)
# Punho fechado (grande): costas da mão com tendões, quatro dedos dobrados
# virados para o corpo (falanges, nós e unhas) e o polegar cruzando por cima.
Q('M380,494 Q372,516 380,536 Q392,544 410,540 Q420,522 414,494 Z', SK)
QF('M404,495 L414,494 Q420,522 410,540 L402,541 Q410,520 404,495 Z', SKD)
QF('M384,498 Q378,516 384,532 L388,532 Q384,516 389,498 Z', SKL)
L('M392,500 L390,520 M400,499 L400,520', SKS, 1.3)
for k in range(4):
    y = 506 + k * 8
    Q(f'M384,{y} Q368,{y - 1} 366,{y + 4} Q368,{y + 9} 376,{y + 8.5} L388,{y + 8.5} Z', SK, 1.8)
    QF(f'M369,{y + 5} Q370,{y + 8} 376,{y + 7.5} L386,{y + 7.5} L386,{y + 6} L372,{y + 6} Z', SKD)
    L(f'M376,{y + 0.8} L375,{y + 7.6}', SKS, 1.1)
    raw(f'<circle cx="384" cy="{y + 4}" r="1.4" fill="{SKS}"/>')
    raw(f'<rect x="367" y="{y + 1.8}" width="4" height="4" rx="1.2" fill="#E8C3A4" stroke="{SKS}" stroke-width=".6"/>')
Q('M392,502 Q408,500 414,512 Q414,522 404,520 Q398,512 386,510 Z', SK, 2)  # polegar
raw(f'<rect x="406" y="512" width="5" height="5" rx="1.4" fill="#E8C3A4" stroke="{SKS}" stroke-width=".6"/>')

# ── Pescoço e cabeça ──
P([(286, 260), (314, 260), (318, 292), (300, 300), (282, 292)], SK)
F([(304, 262), (314, 260), (318, 292), (306, 297)], SKD)
L('M292,284 L300,292 L308,284', SKS, 1.4)
# rosto anguloso, mandíbula forte
P([(268, 186), (332, 186), (338, 214), (336, 244), (322, 266), (300, 276), (278, 266), (264, 244), (262, 214)], SK)
F([(316, 188), (332, 186), (338, 214), (336, 244), (322, 266), (306, 274), (320, 246), (326, 214)], SKD)
F([(270, 228), (282, 230), (282, 246), (272, 244)], SKL)
# barba curta, bigode e boca
P([(264, 236), (276, 246), (290, 244), (300, 248), (310, 244), (324, 246), (336, 236), (334, 250), (322, 268), (300, 280), (278, 268), (266, 250)], BEARD, 2.5)
F([(316, 246), (324, 246), (336, 236), (334, 250), (322, 268), (306, 277), (318, 256)], BEARD_D)
Q('M286,252 Q300,246 314,252 Q300,256 286,252 Z', BEARD_D, 1.6)
Q('M290,258 Q300,262 310,258 Q300,266 290,258 Z', '#8A4A3A', 1.4)
L('M284,268 Q300,272 316,268', BEARD_D, 1.4)
# nariz
L('M300,222 L296,240 L302,242', SKS, 2)
QF('M302,226 L306,240 L302,242 Z', SKD)
# sobrancelhas grossas (acima dos óculos)
L('M276,198 L294,196', BEARD, 3.6)
L('M306,196 L324,198', BEARD, 3.6)
# óculos de EPI: armação escura, lente clara com os olhos aparecendo
P([(258, 200), (342, 200), (344, 222), (314, 226), (300, 220), (286, 226), (256, 222)], '#2A2D33', 2.5)
raw('<g class="rb-goggles">')
F([(262, 203), (338, 203), (340, 219), (314, 223), (300, 217), (286, 223), (260, 219)], '#9FE3F2', ' opacity=".55"')
raw('</g>')
for ex in (285, 315):
    raw(f'<ellipse cx="{ex}" cy="212" rx="6" ry="3.6" fill="#F4F1EA"/>')
    raw(f'<circle cx="{ex + 1}" cy="212" r="2.6" fill="#2A1A10"/>')
F([(264, 205), (282, 205), (276, 212), (264, 212)], '#FFFFFF', ' opacity=".55"')
L('M262,203 L338,203', '#FFFFFF', 1, ' opacity=".5"')
# protetor auricular: arco por cima do capacete e as conchas vermelhas
L('M254,214 Q250,150 300,146 Q350,150 346,214', K, 8)
L('M254,214 Q250,150 300,146 Q350,150 346,214', '#3A3F47', 4)
for cx, side in ((252, -1), (348, 1)):
    raw(f'<rect x="{cx - 12}" y="196" width="24" height="38" rx="9" fill="{MU}" stroke="{K}" stroke-width="3"/>')
    raw(f'<rect x="{cx - 2 + side * 3}" y="202" width="6" height="26" rx="3" fill="{MUD}"/>')
# capacete: casco, crista central, aba e emblema
Q('M258,190 Q254,150 300,138 Q346,150 342,190 Z', HE)
QF('M312,140 Q346,150 342,190 L326,190 Q328,156 312,140 Z', HED)
QF('M262,186 Q262,158 284,144 Q270,160 272,186 Z', HEL)
Q('M294,138 L306,138 L308,190 L292,190 Z', HED, 2.2)
P([(242, 184), (358, 184), (364, 196), (236, 196)], HE)
F([(320, 184), (358, 184), (364, 196), (320, 196)], HED)
raw(f'<rect x="268" y="160" width="20" height="13" rx="3" fill="{VE}" stroke="{K}" stroke-width="2"/>')
L('M272,166 L284,166', '#FFFFFF', 1.4, ' opacity=".8"')

body = '\n'.join(out)
label = ('Rebites, campeão especialista: engenheiro civil de barba curta, ombros largos e braços fortes de manga arregaçada, '
         'capacete de obra amarelo com protetor auricular vermelho, óculos de EPI, colete laranja com faixas refletivas, '
         'cinto de ferramentas e botas de trabalho robustas pisando forte e rachando o chão; segura uma granada de cimento')
svg = f'<svg class="art" viewBox="40 60 540 800" role="img" aria-label="{label}">\n{body}\n</svg>'
open('rebites_art.svg', 'w').write(svg)
open('preview.svg', 'w').write(svg.replace('<svg class="art"', '<svg xmlns="http://www.w3.org/2000/svg" width="540" height="800"', 1).replace('class="art" ', ''))
