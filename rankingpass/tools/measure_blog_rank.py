#!/usr/bin/env python3
"""랭킹패스 — 네이버 블로그(통합검색 '블로그' 탭) 실순위 측정.

· 대상 : blog.naver.com/<BLOG_ID> (기본 aste3388 — 장마키 | 장사 마스터키)
· 방식 : 비로그인 상태로 네이버 PC 통합검색 '블로그' 탭(정확도순)을 Playwright로 열어
        광고가 없는 유기 결과만 DOM 순서대로 읽고, 해당 블로그의 글이 처음 나오는 위치를 순위로 기록.
· 원칙 : 추정값을 만들지 않는다. 1~LIMIT위 안에 없으면 rank=null 로 두고 '순위권 밖'.
· 매너 : 키워드 사이 1.2~1.8초 간격, 한 번에 한 요청(동시 요청 없음).

실행:
  LD_LIBRARY_PATH=/workspace/.libs/root/usr/lib/x86_64-linux-gnu \
    python3 rankingpass/tools/measure_blog_rank.py --out /workspace/.build/rankprobe/rank.json \
    --blog aste3388 --limit 50 --max-keywords 15
  (--max-keywords 로 끊어 실행해도 --out 파일에 이어서 누적됩니다. 이미 측정된 키워드는 건너뜁니다.)
"""
import argparse
import asyncio
import json
import os
import random
import sys
import urllib.parse

from playwright.async_api import async_playwright

CHROME = '/workspace/.pw/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell'
UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36')

# 확정 60개 키워드 (대표님 지시 목록 · 그룹 표기 유지)
GROUPS = [
    ('주류 도매', ['주류도매', '주류도매상', '주류업체', '주류배송']),
    ('수박주스·과일주스', ['수박주스', '수박주스1L', '수박주스원액', '업소용수박주스', '카페수박주스',
                        '냉동수박주스', '수박주스베이스', '망고주스1L', '파인애플주스1L', '토마토주스1L',
                        '라임주스1L', '용과주스1L']),
    ('과일 다이스', ['냉동아보카도', '아보카도다이스', '아보카도다이스1kg', '업소용아보카도',
                  '망고다이스', '냉동망고다이스', '아이스망고다이스', '업소용냉동망고']),
    ('업소용 생선까스', ['생선까스', '업소용생선까스', '냉동생선까스', '대용량생선까스',
                    '급식생선까스', '생선까스도매', '생선까스2.5kg']),
    ('초고마진 수산물', ['메로구이도매', '업소용메로', '오만둥이', '오만둥이10kg', '절단쭈꾸미',
                     '업소용쭈꾸미', '쭈꾸미도매', '낙지다리', '낙지다리도매', '바지락살',
                     '바지락살10kg', '가오리날개']),
    ('꽃게·아구·오징어', ['냉동꽃게10kg', '업소용냉동꽃게', '냉동꽃게도매', '통꽃게4kg', '절단꽃게도매',
                      '황게도매', '냉동아구', '업소용아구', '아구도매', '손질아구', '아구찜용아구',
                      '순살아구', '업소용오징어', '냉동오징어', '할복오징어', '솔방울오징어', '원양오징어']),
]
KEYWORDS = [k for _, ks in GROUPS for k in ks]
GROUP_OF = {k: g for g, ks in GROUPS for k in ks}

PATTERN_JS = r"""() => {
  const out = []; const seen = new Set();
  [...document.querySelectorAll('a[href]')].forEach((a) => {
    const m = (a.getAttribute('href') || '').match(/blog\.naver\.com\/([A-Za-z0-9_.\-]+)\/(\d{6,})/);
    if (!m) return;
    const id = m[1].toLowerCase();
    if (['postview', 'search', 'postlist', 'myblog', 'section'].includes(id)) return;
    const key = id + '/' + m[2];
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ id: id, logNo: m[2], title: (a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 90) });
  });
  return {
    total: out.length,
    order: out.map((x) => x.id + '/' + x.logNo),
    hits: out.map((x) => x.title),
  };
}"""


PAGE_SIZE = 30  # 네이버 블로그 탭 한 페이지 = 30건


async def load_page(page, kw, start):
    url = ('https://search.naver.com/search.naver?ssc=tab.blog.all&where=blog&query='
           + urllib.parse.quote(kw))
    if start > 1:
        url += '&start=%d' % start
    resp = await page.goto(url, wait_until='domcontentloaded', timeout=45000)
    await page.wait_for_timeout(2200)
    data = None
    last = -1
    for _ in range(6):
        data = await page.evaluate(PATTERN_JS)
        if data['total'] >= PAGE_SIZE or data['total'] == last:
            break
        last = data['total']
        await page.mouse.wheel(0, 1700)
        await page.wait_for_timeout(650)
    return resp, await page.evaluate(PATTERN_JS)


async def measure_one(page, blog_id, kw, limit):
    resp, data = await load_page(page, kw, 1)
    ids = [x.split('/')[0].lower() for x in data['order']]
    rank = None
    post = None
    hit_pos = None
    if blog_id.lower() in ids:
        i = ids.index(blog_id.lower())
        hit_pos = i + 1
        if hit_pos <= limit:
            rank = hit_pos
            post = {'id': blog_id, 'logNo': data['order'][i].split('/')[1],
                    'title': data['hits'][i] if data.get('hits') else ''}
    if rank is None and limit > PAGE_SIZE:
        # 2페이지(31위~)에서 한 번 더 확인
        resp, data2 = await load_page(page, kw, PAGE_SIZE + 1)
        ids2 = [x.split('/')[0].lower() for x in data2['order']]
        if blog_id.lower() in ids2:
            i = ids2.index(blog_id.lower())
            pos = PAGE_SIZE + i + 1
            if hit_pos is None:
                hit_pos = pos
            if pos <= limit:
                rank = pos
                post = {'id': blog_id, 'logNo': data2['order'][i].split('/')[1],
                        'title': data2['hits'][i] if data2.get('hits') else ''}
    return {
        'kw': kw,
        'group': GROUP_OF.get(kw, ''),
        'rank': rank,
        'foundAt': hit_pos,
        'post': post,
        'pooled': data['total'],
        'status': resp.status if resp else None,
        'measuredAt': None,
    }


async def run(args):
    out_path = args.out
    results = {}
    if os.path.exists(out_path):
        try:
            results = json.load(open(out_path, encoding='utf-8')).get('results', {})
        except Exception:
            results = {}

    todo = [k for k in KEYWORDS if k not in results]
    if args.max_keywords:
        todo = todo[:args.max_keywords]
    if not todo:
        print('nothing to do')
        return

    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        ctx = await browser.new_context(locale='ko-KR', timezone_id='Asia/Seoul',
                                        viewport={'width': 1280, 'height': 1200},
                                        user_agent=UA)
        page = await ctx.new_page()
        for i, kw in enumerate(todo):
            try:
                rec = await measure_one(page, args.blog, kw, args.limit)
            except Exception as e:  # noqa: BLE001
                rec = {'kw': kw, 'group': GROUP_OF.get(kw, ''), 'rank': None,
                       'foundAt': None, 'post': None, 'pooled': 0, 'status': 'error', 'error': str(e)[:200]}
            results[kw] = rec
            print(f"[{i+1}/{len(todo)}] {kw} -> {rec['rank'] if rec['rank'] else '밖'} (pool {rec.get('pooled')})", flush=True)
            json.dump({'blog': args.blog, 'limit': args.limit, 'results': results},
                      open(out_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
            await asyncio.sleep(random.uniform(1.2, 1.8))
        await browser.close()


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default='/workspace/.build/rankprobe/rank.json')
    ap.add_argument('--blog', default='aste3388')
    ap.add_argument('--limit', type=int, default=50)
    ap.add_argument('--max-keywords', type=int, default=0)
    a = ap.parse_args()
    asyncio.run(run(a))
