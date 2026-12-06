# Rebites v3 — engenheira civil: cabelo longo e cacheado, silhueta ajustada,
# pose confiante (mão na cintura, quadril de lado) e a granada de cimento.
import math
K = '#0B0D10'
SK, SKD, SKL, SKS = '#C98E66', '#A8704C', '#DDA680', '#8A5638'
HA, HAD, HAL = '#3B2316', '#26150C', '#6A3F26'
LIP, LIPD = '#B4524A', '#8E3B35'
SH, SHD, SHL = '#2E4A63', '#223849', '#3E6080'
VE, VED, VEL = '#F26A21', '#C4521A', '#FF8A47'
RF, RFD = '#DDE2E7', '#9AA3AD'
PA, PAD, PAL = '#6A5B45', '#524634', '#7E6E55'
BO, BOD, BOL, BOC = '#6B4A2E', '#4E3420', '#8A6440', '#3A2716'
HE, HED, HEL = '#F2B233', '#C98E22', '#FFD36B'
ME, MED, MEL = '#8792A0', '#4A525E', '#B3BCC7'
CE, CED, CEL = '#9C968A', '#77716A', '#C2BDB2'
GOLD = '#E8C15A'
out = []
def d(pts): return 'M' + ' L'.join(f'{x:g},{y:g}' for x, y in pts) + ' Z'
def P(pts, fill, sw=3): out.append(f'<path d="{d(pts)}" fill="{fill}" stroke="{K}" stroke-width="{sw}" stroke-linejoin="round"/>')
def F(pts, fill, extra=''): out.append(f'<path d="{d(pts)}" fill="{fill}"{extra}/>')
def Q(path, fill, sw=3): out.append(f'<path d="{path}" fill="{fill}" stroke="{K}" stroke-width="{sw}" stroke-linejoin="round"/>')
def QF(path, fill): out.append(f'<path d="{path}" fill="{fill}"/>')
def L(path, color, w, extra=''): out.append(f'<path d="{path}" fill="none" stroke="{color}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"{extra}/>')
def raw(x): out.append(x)

def curl(cx, cy, r, sw=2.4, fill=HA):
    """Um cacho: bolinha com contorno e uma espiral clara dentro."""
    raw(f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{r:.1f}" fill="{fill}" stroke="{K}" stroke-width="{sw}"/>')
    pts = []
    for k in range(18):
        a = k * 0.62
        rr = r * 0.72 * (1 - k / 22)
        pts.append(f'{cx + math.cos(a) * rr:.1f},{cy + math.sin(a) * rr:.1f}')
    raw(f'<path d="M{" L".join(pts)}" fill="none" stroke="{HAL}" stroke-width="1.5" stroke-linecap="round" opacity=".85"/>')


def scallop(points, bump, closed=True):
    """Contorno com ondinhas para fora (cabelo cacheado)."""
    n = len(points)
    cx = sum(p[0] for p in points) / n
    cy = sum(p[1] for p in points) / n
    seg = [f'M{points[0][0]:.1f},{points[0][1]:.1f}']
    for i in range(n if closed else n - 1):
        x0, y0 = points[i]
        x1, y1 = points[(i + 1) % n]
        mx, my = (x0 + x1) / 2, (y0 + y1) / 2
        dx, dy = mx - cx, my - cy
        ln = math.hypot(dx, dy) or 1
        seg.append(f'Q{mx + dx / ln * bump:.1f},{my + dy / ln * bump:.1f} {x1:.1f},{y1:.1f}')
    return ' '.join(seg) + (' Z' if closed else '')

def ringlet(pts, w0, w1, seed):
    """Mecha longa em cachos: fita ondulada que afina na ponta, com brilho em C."""
    n = len(pts)
    left, right = [], []
    for i, (x, y) in enumerate(pts):
        t = i / (n - 1)
        w = w0 + (w1 - w0) * t
        x2, y2 = pts[min(i + 1, n - 1)]
        x1, y1 = pts[max(i - 1, 0)]
        tx, ty = x2 - x1, y2 - y1
        ln = math.hypot(tx, ty) or 1
        nx, ny = -ty / ln, tx / ln
        wob = math.sin(i * 1.9 + seed) * w * 0.35
        left.append((x + nx * (w / 2 + wob), y + ny * (w / 2 + wob)))
        right.append((x - nx * (w / 2 - wob), y - ny * (w / 2 - wob)))
    poly = left + right[::-1]
    path = 'M' + ' '.join(f'{x:.1f},{y:.1f}' for x, y in poly[:1])
    for i in range(1, len(poly)):
        px, py = poly[i - 1]
        x, y = poly[i]
        path += f' Q{(px + x) / 2 + (y - py) * 0.25:.1f},{(py + y) / 2 - (x - px) * 0.25:.1f} {x:.1f},{y:.1f}'
    Q(path + ' Z', HA, 2.2)
    for i in range(1, n - 1, 1):
        x, y = pts[i]
        r = (w0 + (w1 - w0) * i / (n - 1)) * 0.32
        a = seed + i * 1.3
        L(f'M{x - r * math.cos(a):.1f},{y - r * math.sin(a):.1f} Q{x + r * 1.2:.1f},{y:.1f} {x + r * math.cos(a):.1f},{y + r * math.sin(a):.1f}', HAL, 1.5)

def lock(x0, y0, x1, y1, r0, r1, n, wob, seed):
    """Mecha cacheada: cachos em fila do topo (x0,y0) até a ponta (x1,y1)."""
    for k in range(n):
        t = k / (n - 1)
        x = x0 + (x1 - x0) * t + math.sin(t * 7 + seed) * wob
        y = y0 + (y1 - y0) * t
        curl(x, y, r0 + (r1 - r0) * t)

# ── Chão: sombra, rachaduras e poeira ──
raw('<ellipse cx="300" cy="846" rx="160" ry="17" fill="#000" opacity=".45"/>')
raw('<g class="rb-cracks">')
CRACKS = ['M256,846 L216,858 L182,850 L142,866 L106,858 L74,872', 'M216,858 L208,884 L220,906', 'M182,850 L164,832 L132,830',
          'M142,866 L136,892 L112,904', 'M256,846 L266,872 L252,896 L262,922', 'M256,846 L308,860 L354,852 L402,868 L448,860 L494,876 L532,868',
          'M354,852 L362,880 L346,902', 'M448,860 L462,840 L492,836', 'M402,868 L412,896 L434,910', 'M308,860 L302,888', 'M106,858 L98,836', 'M494,876 L502,902']
for c in CRACKS:
    L(c, K, 7); L(c, HE, 2.6)
for x, y, w in [(162, 842, 15), (228, 870, 11), (292, 876, 13), (134, 878, 10), (376, 874, 11), (212, 836, 9)]:
    P([(x - w / 2, y), (x + w / 2, y - 3), (x + w / 2 + 3, y + 6), (x - w / 2 + 2, y + 8)], '#6E675D', 2)
raw('</g>')
raw('<g class="rb-dust">')
for x, y, r in [(188, 834, 20), (152, 826, 14), (274, 838, 16), (228, 820, 12), (130, 840, 12)]:
    raw(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#D9D3C6" opacity=".45"/>')
raw('</g>')

# ── Cabelo de trás (volume cacheado até o meio das costas) ──
raw('<g class="rb-hair">')
outline = [(300, 178), (330, 184), (352, 200), (366, 226), (376, 260), (384, 300), (386, 340), (382, 376), (372, 404), (352, 424),
           (326, 430), (300, 428), (274, 430), (248, 424), (228, 404), (218, 376), (214, 340), (216, 300), (224, 260), (234, 226), (248, 200), (270, 184)]
Q(scallop(outline, 9), HAD, 3)
import random
rnd = random.Random(7)
for k in range(46):
    x = rnd.uniform(226, 374)
    y = rnd.uniform(200, 418)
    if (x - 300) ** 2 / 76 ** 2 + (y - 310) ** 2 / 118 ** 2 > 1:
        continue
    r = rnd.uniform(5, 9)
    a = rnd.uniform(0, 6.28)
    L(f'M{x - r * math.cos(a):.1f},{y - r * math.sin(a):.1f} Q{x + r:.1f},{y + r * 0.2:.1f} {x + r * math.cos(a + 2.4):.1f},{y + r * math.sin(a + 2.4):.1f}', HA, 1.8)
raw('</g>')

# ── Botas e pernas (a esquerda da tela pisa) ──
def boot(cx):
    P([(cx - 21, 756), (cx + 21, 756), (cx + 24, 804), (cx - 24, 804)], BO)
    F([(cx + 8, 756), (cx + 21, 756), (cx + 24, 804), (cx + 11, 804)], BOD)
    F([(cx - 21, 756), (cx - 15, 756), (cx - 18, 804), (cx - 24, 804)], BOL)
    P([(cx - 23, 750), (cx + 23, 750), (cx + 23, 762), (cx - 23, 762)], BOC, 2.5)
    P([(cx - 7, 752), (cx + 7, 752), (cx + 6, 800), (cx - 6, 800)], '#7A5636', 2)
    for k in range(4):
        y = 766 + k * 9
        L(f'M{cx - 8},{y} L{cx + 8},{y + 5} M{cx + 8},{y} L{cx - 8},{y + 5}', '#E8D7B0', 1.8)
        for sx in (-9, 9):
            raw(f'<circle cx="{cx + sx}" cy="{y + 2.5}" r="1.6" fill="{MEL}" stroke="{K}" stroke-width=".8"/>')
    Q(f'M{cx - 26},800 L{cx + 26},800 Q{cx + 36},811 {cx + 33},830 L{cx - 33},830 Q{cx - 36},811 {cx - 26},800 Z', BO)
    QF(f'M{cx - 14},806 Q{cx},800 {cx + 14},806 L{cx + 18},828 L{cx - 18},828 Z', BOL)
    QF(f'M{cx + 14},806 Q{cx + 30},810 {cx + 30},828 L{cx + 18},828 Z', BOD)
    L(f'M{cx - 24},817 Q{cx},811 {cx + 24},817', BOC, 2)
    P([(cx - 37, 829), (cx + 37, 829), (cx + 39, 846), (cx - 39, 846)], '#24272C')
    for k in range(-3, 4):
        L(f'M{cx + k * 10},837 L{cx + k * 10 + 4},844', '#3E434B', 2)
    F([(cx - 37, 829), (cx + 37, 829), (cx + 37, 832.5), (cx - 37, 832.5)], '#C9A36A')

def kneepad(cx, cy):
    P([(cx - 17, cy - 20), (cx + 17, cy - 22), (cx + 21, cy + 2), (cx + 16, cy + 22), (cx - 16, cy + 22), (cx - 21, cy)], MED)
    F([(cx + 5, cy - 21), (cx + 17, cy - 22), (cx + 21, cy + 2), (cx + 16, cy + 22), (cx + 5, cy + 22)], '#3A4049')
    L(f'M{cx - 12},{cy - 9} L{cx + 10},{cy - 11}', MEL, 2)

raw('<g class="rb-stomp">')
Q('M252,488 L302,488 L298,560 Q290,600 286,640 L278,760 L234,760 L238,640 Q236,600 242,560 Q244,520 252,488 Z', PA)
QF('M284,490 L302,488 L298,560 Q290,600 286,640 L278,760 L264,760 L270,640 Q276,600 282,560 Z', PAD)
QF('M252,490 L260,490 Q252,520 250,560 Q244,600 244,640 L240,760 L234,760 L238,640 Q236,600 242,560 Q244,520 252,488 Z', PAL)
P([(238, 560), (254, 558), (256, 600), (240, 602)], PAD, 2)
L('M282,500 L278,556 M262,700 Q268,720 264,744', PAD, 1.5)
kneepad(262, 640)
boot(256)
raw('</g>')
Q('M298,488 L350,488 Q356,520 358,560 Q362,600 362,640 L368,760 L324,760 L316,640 Q312,600 304,560 Z', PA)
QF('M330,490 L350,488 Q356,520 358,560 Q362,600 362,640 L368,760 L354,760 L346,640 Q344,600 340,560 Z', PAD)
P([(350, 558), (366, 560), (364, 604), (348, 602)], PAD, 2)
L('M320,500 L324,556 M338,700 Q332,720 336,744', PAD, 1.5)
kneepad(340, 640)
boot(346)

# ── Tronco: regata ajustada, colete aberto e cinto baixo no quadril ──
Q('M288,290 L312,290 Q338,296 366,308 Q364,334 356,362 Q350,392 342,420 Q340,446 352,480 L248,480 Q260,446 258,420 Q250,392 244,362 Q236,334 234,308 Q262,296 288,290 Z', SH)
QF('M318,292 Q340,298 366,308 Q364,334 356,362 Q350,392 342,420 Q340,446 352,480 L332,480 Q324,446 328,420 Q336,392 340,362 Q346,334 336,304 Z', SHD)
QF('M262,360 Q276,372 300,372 Q324,372 338,360 Q326,380 300,382 Q274,380 262,360 Z', SHD)   # sombra sob o busto
L('M268,350 Q284,366 300,366 Q316,366 332,350', SHL, 1.6)
Q('M282,292 Q300,318 318,292 Q314,300 300,306 Q286,300 282,292 Z', SK, 2)                     # decote discreto (gola canoa)
# colete aberto (painéis laterais)
Q('M236,308 L270,302 Q272,340 268,380 Q262,420 272,476 L252,478 Q258,444 256,420 Q246,392 242,362 Q236,334 236,308 Z', VE)
Q('M364,308 L330,302 Q328,340 332,380 Q338,420 328,476 L348,478 Q342,444 344,420 Q354,392 358,362 Q364,334 364,308 Z', VE)
QF('M346,306 L364,308 Q364,334 358,362 Q354,392 344,420 Q342,444 348,478 L338,478 Q336,444 338,420 Q346,392 350,362 Q356,334 352,306 Z', VED)
QF('M236,308 L246,306 Q244,334 248,362 Q252,392 262,420 Q262,444 260,478 L252,478 Q258,444 256,420 Q246,392 242,362 Q236,334 236,308 Z', VEL)
for y in (408, 442):
    P([(244 + (y - 408) * 0.1, y), (268, y), (269, y + 10), (247 + (y - 408) * 0.15, y + 10)], RF, 1.8)
    P([(332, y), (356 - (y - 408) * 0.1, y), (353 - (y - 408) * 0.15, y + 10), (331, y + 10)], RF, 1.8)
P([(252, 305), (262, 304), (262, 408), (250, 408)], RF, 1.8)
P([(338, 304), (348, 305), (350, 408), (338, 408)], RF, 1.8)
F([(342, 305), (348, 305), (350, 407), (344, 407)], RFD)
P([(334, 330), (352, 330), (352, 350), (334, 350)], '#F4F4F0', 1.6)                               # crachá
F([(336, 333), (350, 333), (350, 339), (336, 339)], '#2A6BD6')
# cinto de ferramentas caído no quadril
Q('M246,474 Q300,470 354,474 L356,496 Q300,492 244,498 Z', '#4A3426')
QF('M244,490 Q300,486 356,490 L356,496 Q300,492 244,498 Z', '#33241A')
P([(290, 470), (310, 470), (312, 498), (288, 498)], ME, 2.4)
P([(295, 477), (305, 477), (306, 491), (294, 491)], MED, 1.4)
P([(228, 486), (254, 486), (252, 532), (232, 532)], '#5A3F2C')
L('M240,480 L238,548', K, 6.5); L('M240,480 L238,548', '#8A5A3C', 3.2)
P([(224, 474), (254, 472), (254, 483), (224, 485)], MED, 2.4)
raw(f'<rect x="334" y="488" width="22" height="20" rx="5" fill="{HE}" stroke="{K}" stroke-width="2.4"/>')
raw(f'<circle cx="345" cy="498" r="4.5" fill="{HED}" stroke="{K}" stroke-width="1.5"/>')

# ── Braço direito dela (esquerda da tela): erguido com a granada ──
Q('M238,310 Q214,314 208,340 Q204,370 206,404 L232,406 Q240,372 246,334 Z', SK)
QF('M228,316 Q244,330 240,360 Q236,384 232,406 L224,406 Q232,378 232,348 Z', SKD)
L('M214,356 Q222,364 230,358', SKS, 1.4)
raw('<g class="rb-cement">')
Q('M206,412 Q196,392 192,368 L184,340 Q192,332 206,336 L216,368 Q224,392 230,408 Q218,418 206,412 Z', SK)
QF('M206,336 L216,368 Q224,392 230,408 L224,410 Q216,390 210,366 L200,338 Z', SKD)
L('M196,354 Q200,370 206,384', SKS, 1.2)
raw(f'<circle cx="192" cy="333" r="0" />')
Q('M182,338 L208,332 L210,341 L184,347 Z', K, 1.4)
QF('M184,340 L207,334.5 L208.5,339 L185.5,344.5 Z', VE)
raw(f'<circle cx="196" cy="284" r="25" fill="{CE}" stroke="{K}" stroke-width="3"/>')
QF('M178,272 Q184,260 198,258 Q186,264 182,276 Z', CEL)
QF('M212,268 Q222,282 216,300 Q210,306 202,308 Q216,294 212,268 Z', CED)
L('M172,284 Q196,295 220,284', K, 2.2)
raw(f'<rect x="186" y="251" width="20" height="8" rx="2" fill="{HE}" stroke="{K}" stroke-width="2.2"/>')
raw(f'<circle cx="208" cy="253" r="4.5" fill="none" stroke="{MEL}" stroke-width="1.8"/>')
for x, y in [(184, 292), (204, 272), (208, 294), (192, 302)]:
    raw(f'<circle cx="{x}" cy="{y}" r="2.2" fill="{CED}"/>')
Q('M180,336 Q174,320 178,308 L212,304 Q218,318 210,334 Z', SK)
QF('M202,306 L212,304 Q218,318 210,334 L202,334 Q208,320 202,306 Z', SKD)
for k, fx in enumerate([176, 185, 194, 203]):
    fy = 308 - (3 if k in (1, 2) else 0)
    Q(f'M{fx},{fy + 4} L{fx},{fy - 11} Q{fx + 4.5},{fy - 17} {fx + 9},{fy - 11} L{fx + 9},{fy + 4} Z', SK, 1.8)
    L(f'M{fx + 1.5},{fy - 3} L{fx + 7.5},{fy - 3}', SKS, 1.1)
    raw(f'<rect x="{fx + 2.4}" y="{fy - 14}" width="4.2" height="3.6" rx="1.4" fill="{LIP}" stroke="{LIPD}" stroke-width=".6"/>')  # unha pintada
Q('M212,320 Q224,314 226,300 Q222,292 216,298 Q214,308 206,314 Z', SK, 1.8)
raw(f'<rect x="219" y="294" width="4" height="4" rx="1.3" fill="{LIP}" stroke="{LIPD}" stroke-width=".6"/>')
raw('</g>')

# ── Braço esquerdo dela (direita da tela): mão na cintura, cotovelo para fora ──
Q('M362,310 Q386,314 392,340 Q398,370 400,404 L374,410 Q366,372 356,336 Z', SK)
QF('M380,318 Q394,334 396,364 Q398,388 400,404 L390,406 Q388,378 384,350 Z', SKD)
L('M374,354 Q382,362 390,356', SKS, 1.4)
Q('M374,410 L400,404 Q396,432 380,456 Q368,470 356,474 L350,460 Q366,446 374,410 Z', SK)
QF('M392,406 L400,404 Q396,432 380,456 Q372,466 362,472 Q376,452 386,428 Z', SKD)
Q('M382,402 L402,398 L404,408 L384,412 Z', K, 1.4)
QF('M384,404 L401,400.5 L402.5,406 L385.5,409.5 Z', VE)
# Mão aberta apoiada no quadril: palma, quatro dedos para baixo e polegar para trás
Q('M348,458 Q340,466 340,478 L352,488 Q362,484 366,472 Q362,462 348,458 Z', SK)
for k, (fx, fy) in enumerate([(338, 476), (343, 481), (349, 485), (356, 487)]):
    Q(f'M{fx},{fy} Q{fx - 4},{fy + 10} {fx - 2},{fy + 16} Q{fx + 2},{fy + 19} {fx + 5},{fy + 15} L{fx + 6},{fy + 2} Z', SK, 1.6)
    raw(f'<rect x="{fx - 2.6}" y="{fy + 12.5}" width="3.8" height="4" rx="1.4" fill="{LIP}" stroke="{LIPD}" stroke-width=".6"/>')
L('M350,470 Q356,474 362,472', SKS, 1.1)
Q('M362,462 Q374,458 380,464 Q378,470 368,470 Z', SK, 1.6)  # polegar para trás

# ── Pescoço, rosto e cabelo da frente ──
P([(290, 262), (310, 262), (312, 292), (300, 298), (288, 292)], SK)
F([(303, 263), (310, 262), (312, 292), (305, 296)], SKD)
L('M293,286 Q300,292 307,286', SKS, 1.2)
raw(f'<path d="M282,298 Q300,312 318,298" fill="none" stroke="{GOLD}" stroke-width="1.6"/>')  # colar fino
raw(f'<circle cx="300" cy="309" r="2.6" fill="{GOLD}" stroke="{K}" stroke-width=".8"/>')
Q('M274,194 L326,194 Q334,212 332,236 Q326,256 312,266 Q300,272 288,266 Q274,256 268,236 Q266,212 274,194 Z', SK)
QF('M316,196 L326,194 Q334,212 332,236 Q326,256 312,266 Q306,269 300,270 Q318,252 322,230 Q324,210 316,196 Z', SKD)
QF('M276,236 Q284,246 290,244 Q282,252 278,248 Z', '#E59A86')                                 # blush
QF('M324,236 Q316,246 310,244 Q318,252 322,248 Z', '#C9806C')
# olhos amendoados com cílios, sobrancelhas arqueadas
for ex, sgn in ((287, -1), (313, 1)):
    Q(f'M{ex - 8},218 Q{ex},211 {ex + 8},218 Q{ex},222 {ex - 8},218 Z', '#F6F1EA', 1.4)
    raw(f'<circle cx="{ex}" cy="217" r="3.2" fill="#5A3420"/>')
    raw(f'<circle cx="{ex}" cy="217" r="1.6" fill="#1A0E08"/>')
    raw(f'<circle cx="{ex + 1.2}" cy="215.8" r=".9" fill="#FFFFFF"/>')
    L(f'M{ex - 9},217.5 Q{ex},209.5 {ex + 9},217.5', K, 2.2)
    L(f'M{ex + 9 * sgn},216.5 L{ex + 12 * sgn},213.5', K, 1.6)                                  # cílio de canto
    L(f'M{ex - 9},205 Q{ex},199 {ex + 9},204', HA, 2.8)
L('M300,222 Q298,232 296,236 Q300,239 304,237', SKS, 1.6)
Q('M290,248 Q295,244 300,246 Q305,244 310,248 Q305,251 300,251 Q295,251 290,248 Z', LIP, 1.6)
Q('M291,248.5 Q300,256 309,248.5 Q300,251.5 291,248.5 Z', LIPD, 1.2)
L('M294,246.5 L297,246', '#E58C80', 1.2)
# brincos de argola
for ex in (268, 332):
    raw(f'<circle cx="{ex}" cy="244" r="5" fill="none" stroke="{GOLD}" stroke-width="2"/>')
# Cabelo da frente: volume nas laterais do rosto e duas mechas longas em
# cachos caindo sobre os ombros (por cima da regata, por dentro do colete).
Q(scallop([(268, 192), (284, 186), (300, 186), (316, 186), (332, 192), (330, 202), (316, 198), (300, 200), (284, 198), (270, 202)], 4), HA, 2.2)
Q(scallop([(270, 196), (262, 214), (258, 238), (262, 262), (270, 262), (272, 236), (276, 212)], 4), HA, 2.2)
Q(scallop([(330, 196), (338, 214), (342, 238), (338, 262), (330, 262), (328, 236), (324, 212)], 4), HA, 2.2)
ringlet([(262, 250), (254, 276), (250, 302), (252, 328), (248, 354), (250, 380)], 24, 12, 0.4)
ringlet([(338, 250), (346, 276), (350, 302), (348, 328), (352, 354), (350, 380)], 24, 12, 1.7)
ringlet([(256, 236), (240, 262), (230, 290), (226, 318)], 18, 10, 2.6)
ringlet([(344, 236), (360, 262), (370, 290), (374, 318)], 18, 10, 3.3)
# capacete com os óculos de EPI levantados na frente
Q('M262,196 Q258,156 300,146 Q342,156 338,196 Z', HE)
QF('M312,148 Q342,156 338,196 L324,196 Q326,164 312,148 Z', HED)
QF('M266,192 Q266,166 286,152 Q274,168 276,192 Z', HEL)
Q('M295,146 L305,146 L307,196 L293,196 Z', HED, 2)
P([(250, 190), (350, 190), (356, 201), (244, 201)], HE)
F([(318, 190), (350, 190), (356, 201), (318, 201)], HED)
P([(264, 170), (336, 170), (338, 186), (300, 190), (262, 186)], '#2A2D33', 2.2)               # óculos levantados
raw('<g class="rb-goggles">')
F([(268, 173), (332, 173), (334, 184), (300, 187), (266, 184)], '#9FE3F2', ' opacity=".7"')
raw('</g>')
L('M270,175 L286,175', '#FFFFFF', 1.4, ' opacity=".8"')

body = '\n'.join(out)
label = ('Rebites, campeã especialista: engenheira civil de cabelo longo e cacheado, capacete de obra amarelo com os óculos '
         'de EPI levantados, regata ajustada e colete laranja aberto com faixas refletivas, cinto de ferramentas no quadril e '
         'botas de trabalho; pose confiante com a mão na cintura, segura uma granada de cimento e pisa forte rachando o chão')
svg = f'<svg class="art" viewBox="40 60 540 800" role="img" aria-label="{label}">\n{body}\n</svg>'
open('rebites_art.svg', 'w').write(svg)
open('preview.svg', 'w').write(svg.replace('<svg class="art"', '<svg xmlns="http://www.w3.org/2000/svg" width="540" height="800"', 1).replace('class="art" ', ''))
