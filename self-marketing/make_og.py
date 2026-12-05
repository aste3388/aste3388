# -*- coding: utf-8 -*-
"""장사 마스터키 랜딩 — OG 카드 & 파비콘 생성 (2026-12-05 화이트·딥그린·버건디)"""
from PIL import Image, ImageDraw, ImageFont

WHITE = (255, 255, 255)
SOFT = (247, 248, 247)
INK = (17, 24, 39)
INK2 = (55, 65, 81)
MUTED = (107, 114, 128)
GREEN = (27, 67, 50)
GREEN_L = (33, 78, 52)
GREEN_SOFT = (241, 245, 242)
LINE = (222, 228, 223)
WINE = (140, 29, 64)
WINE_D = (122, 31, 43)

SERIF_B = '/workspace/fonts/NotoSerifKR-700.ttf'
SANS_SB = '/workspace/fonts/Pretendard-SemiBold.otf'
SANS_R = '/workspace/fonts/Pretendard-Regular.otf'
SANS_B = '/workspace/fonts/Pretendard-Bold.otf'


def F(path, size):
    return ImageFont.truetype(path, size)


def tracked(d, xy, s, f, fill, tracking=0):
    x, y = xy
    for ch in s:
        d.text((x, y), ch, font=f, fill=fill)
        x += d.textlength(ch, font=f) + tracking
    return x


# ---------------- OG 1200 x 630 ----------------
W, H = 1200, 630
img = Image.new('RGB', (W, H), WHITE)
d = ImageDraw.Draw(img)

# 부드러운 그린 틴트 + 라인 그리드
for y in range(H):
    t = y / H
    d.line([(0, y), (W, y)], fill=(
        int(WHITE[0] + (SOFT[0] - WHITE[0]) * t),
        int(WHITE[1] + (SOFT[1] - WHITE[1]) * t),
        int(WHITE[2] + (SOFT[2] - WHITE[2]) * t)))
for x in range(0, W, 80):
    d.line([(x, 0), (x, H)], fill=(240, 243, 240))
for y in range(0, H, 80):
    d.line([(0, y), (W, y)], fill=(240, 243, 240))

M = 86

# 우상단 심볼
try:
    sym = Image.open('assets/jangsa-symbol.png').convert('RGBA')
    sh = 116
    sw = round(sym.width * sh / sym.height)
    sym = sym.resize((sw, sh), Image.LANCZOS)
    img.paste(sym, (W - M - sw, 74), sym)
except Exception as e:
    print('symbol skip', e)

# eyebrow
tracked(d, (M, 96), 'SELF MARKETING ACADEMY', F(SANS_SB, 15), WINE, 4.4)
d.line([(M, 132), (M + 48, 132)], fill=WINE, width=2)

# headline
f1 = F(SERIF_B, 66)
d.text((M, 170), '더 이상 대행사에', font=f1, fill=INK)
d.text((M, 250), '맡기지 마세요!', font=f1, fill=INK)

f2 = F(SERIF_B, 32)
d.text((M, 366), '장마키 마스터 패스로 ', font=f2, fill=INK2)
w = d.textlength('장마키 마스터 패스로 ', font=f2)
d.text((M + w, 366), '90% 자동화', font=f2, fill=WINE_D)
d.text((M, 412), '이제부터 마케팅은 자주국방입니다', font=f2, fill=GREEN)

# divider
d.line([(M, 486), (W - M, 486)], fill=LINE, width=1)

# facts
f3 = F(SANS_SB, 19)
xs = [M, M + 330, M + 660]
labels = ['금요일 원데이 90분', '월~목 정규 4일 12시간', '10대 패스 90% 자동화']
for x, lb in zip(xs, labels):
    d.ellipse([x, 528, x + 6, 534], fill=WINE)
    d.text((x + 18, 520), lb, font=f3, fill=INK2)

# footer line
tracked(d, (M, 576), 'JANGSA MASTER KEY', F(SANS_SB, 13), GREEN, 4.0)
d.text((M + 214, 574), '유한회사 아성투에버 · 소기업 소상공인 셀프 마케팅 아카데미',
       font=F(SANS_R, 13), fill=MUTED)

img.save('assets/og.png', optimize=True)
print('og saved', img.size)

# ---------------- favicon 512 ----------------
S = 512
fav = Image.new('RGB', (S, S), WHITE)
sym = Image.open('assets/jangsa-symbol.png').convert('RGBA')
sh = 430
sw = round(sym.width * sh / sym.height)
sym = sym.resize((sw, sh), Image.LANCZOS)
fav.paste(sym, ((S - sw) // 2, (S - sh) // 2), sym)
fav.save('assets/favicon.png', optimize=True)
print('favicon saved')
