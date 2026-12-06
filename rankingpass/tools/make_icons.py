#!/usr/bin/env python3
"""랭킹패스 앱 아이콘 · OG 이미지 · 배너 리사이즈 생성 스크립트.

실행: 프로젝트 루트(aste3388-ghp)에서
    python3 rankingpass/tools/make_icons.py
생성물:
    rankingpass/assets/icon-192.png, icon-512.png, apple-touch-icon.png, favicon.png
    rankingpass/assets/og.png
    rankingpass/assets/banner-gejang.jpg, banner-gejang-sm.jpg
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]          # aste3388-ghp
OUT = ROOT / "rankingpass" / "assets"
OUT.mkdir(parents=True, exist_ok=True)

BURGUNDY = (107, 29, 47, 255)
BURGUNDY_DEEP = (74, 18, 31, 255)
GOLD = (201, 164, 73, 255)
GOLD_LIGHT = (227, 200, 120, 255)
S = 4  # supersampling


def emblem(size: int, padding_ratio: float = 0.0) -> Image.Image:
    """버건디 라운드 스퀘어 + 금색 상승 차트 엠블럼."""
    n = size * S
    img = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    pad = int(n * padding_ratio)
    box = n - 2 * pad
    radius = int(box * 0.235)

    # 배경 (위→아래 미세 그라데이션)
    bg = Image.new("RGBA", (box, box), BURGUNDY)
    bd = ImageDraw.Draw(bg)
    for y in range(box):
        t = y / box
        c = tuple(int(BURGUNDY[i] * (1 - t) + BURGUNDY_DEEP[i] * t) for i in range(3)) + (255,)
        bd.line([(0, y), (box, y)], fill=c)
    mask = Image.new("L", (box, box), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, box - 1, box - 1], radius=radius, fill=255)
    img.paste(bg, (pad, pad), mask)

    # 금색 테두리
    d.rounded_rectangle([pad, pad, pad + box - 1, pad + box - 1], radius=radius,
                        outline=GOLD, width=int(box * 0.022))

    # 상승 차트 막대 3개
    bar_w = int(box * 0.135)
    gap = int(box * 0.052)
    base_y = pad + int(box * 0.735)
    heights = [0.20, 0.31, 0.43]
    x = pad + int(box * 0.215)
    colors = [GOLD, GOLD_LIGHT, GOLD]
    for i, h in enumerate(heights):
        top = base_y - int(box * h)
        d.rounded_rectangle([x, top, x + bar_w, base_y], radius=int(bar_w * 0.28), fill=colors[i])
        x += bar_w + gap

    # 상승 화살표
    x0, y0 = pad + int(box * 0.20), pad + int(box * 0.545)
    x1, y1 = pad + int(box * 0.605), pad + int(box * 0.335)
    x2, y2 = pad + int(box * 0.795), pad + int(box * 0.235)
    lw = int(box * 0.052)
    d.line([(x0, y0), (x1, y1), (x2, y2)], fill=GOLD_LIGHT, width=lw, joint="curve")
    # 화살촉
    hs = int(box * 0.135)
    d.polygon([(x2 + int(hs * 0.30), y2 - int(hs * 0.30)),
               (x2 - hs, y2 + int(hs * 0.02)),
               (x2 - int(hs * 0.18), y2 + int(hs * 0.86))], fill=GOLD_LIGHT)

    return img.resize((size, size), Image.LANCZOS)


def main():
    # maskable 아이콘: 안전 영역(80%) 안에 엠블럼
    for size, name, pad_ratio in [(512, "icon-512.png", 0.08), (192, "icon-192.png", 0.08),
                                  (180, "apple-touch-icon.png", 0.0), (64, "favicon.png", 0.0)]:
        emblem(size, pad_ratio).save(OUT / name)

    # OG 이미지 (1200x630)
    og = Image.new("RGB", (1200, 630), (18, 49, 36))
    od = ImageDraw.Draw(og)
    for y in range(630):
        t = y / 630
        od.line([(0, y), (1200, y)],
                fill=(int(18 + 6 * t), int(49 - 12 * t), int(36 - 8 * t)))
    ic = emblem(240, 0.02)
    og.paste(ic, (96, 195), ic)
    od.rectangle([96, 470, 300, 476], fill=GOLD)
    og.save(OUT / "og.png")

    # 배너 리사이즈 (원본 유지, 웹 경량화)
    candidates = [ROOT / "downloads" / "crab_b2b_gejang.png",
                  ROOT.parents[1] / "downloads" / "crab_b2b_gejang.png"]
    src = next((p for p in candidates if p.exists()), None)
    if src:
        im = Image.open(src).convert("RGB")
        w, h = im.size
        # 상단 크랩이 잘 보이도록 세로 크롭 후 16:7
        target_h = int(w * 7 / 16)
        if target_h <= h:
            top = int((h - target_h) * 0.28)
            im = im.crop((0, top, w, top + target_h))
        for width, name, q in [(1400, "banner-gejang.jpg", 84), (760, "banner-gejang-sm.jpg", 82)]:
            im2 = im.resize((width, int(im.height * width / im.width)), Image.LANCZOS)
            im2.save(OUT / name, quality=q, optimize=True, progressive=True)
    print("done", sorted(p.name for p in OUT.iterdir()))


if __name__ == "__main__":
    main()
