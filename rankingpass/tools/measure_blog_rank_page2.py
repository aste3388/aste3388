#!/usr/bin/env python3
"""랭킹패스 — 31~50위 구간 확인 패스.

네이버 PC 통합검색 '블로그' 탭은 `&page=2` 로 열고 스크롤하면 1페이지(30건) 뒤에
2페이지(31~60건)가 이어 붙는다. 그래서 앞 30건을 버리고 뒤쪽 목록에서만 순위를 찾는다.
(1차 측정에서 1~30위 안에 없던 키워드만 대상)

실행:
  LD_LIBRARY_PATH=... python3 rankingpass/tools/measure_blog_rank_page2.py \
    --in /workspace/.build/rankprobe/rank.json --out /workspace/.build/rankprobe/rank.json
"""
import argparse, asyncio, json, os, random, urllib.parse
from playwright.async_api import async_playwright

CHROME = '/workspace/.pw/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell'
UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36')
PAGE = 30

JS = r"""() => {
  const out = [], seen = new Set();
  [...document.querySelectorAll('a[href]')].forEach((a) => {
    const m = (a.getAttribute('href') || '').match(/blog\.naver\.com\/([A-Za-z0-9_.\-]+)\/(\d{6,})/);
    if (!m) return;
    const id = m[1].toLowerCase();
    if (['postview', 'search', 'postlist', 'myblog', 'section'].includes(id)) return;
    const k = id + '/' + m[2];
    if (seen.has(k)) return;
    seen.add(k);
    out.push({ k: k, t: (a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 90) });
  });
  return out;
}"""


async def one(page, blog, kw):
    url = ('https://search.naver.com/search.naver?ssc=tab.blog.all&where=blog&query='
           + urllib.parse.quote(kw) + '&page=2')
    await page.goto(url, wait_until='domcontentloaded', timeout=45000)
    await page.wait_for_timeout(2000)
    items = []
    prev = -1
    stale = 0
    for _ in range(14):
        items = await page.evaluate(JS)
        if len(items) >= 60:
            break
        stale = stale + 1 if len(items) == prev else 0
        prev = len(items)
        if stale >= 5:
            break
        await page.mouse.wheel(0, 1700)
        await page.wait_for_timeout(700)
    items = await page.evaluate(JS)
    if len(items) <= PAGE:
        return {'kw': kw, 'page2': 0, 'rank': None, 'note': '31위 이후 결과 없음'}
    rest = items[PAGE:]
    hit = next((i for i, x in enumerate(rest) if x['k'].split('/')[0] == blog.lower()), None)
    if hit is None:
        return {'kw': kw, 'page2': len(rest), 'rank': None, 'note': '31~%d위 안에 없음' % (PAGE + len(rest))}
    return {'kw': kw, 'page2': len(rest), 'rank': PAGE + hit + 1,
            'post': {'id': blog, 'logNo': rest[hit]['k'].split('/')[1], 'title': rest[hit]['t']}}


async def main(a):
    data = json.load(open(a.inp, encoding='utf-8'))
    res = data['results']
    todo = [k for k, v in res.items() if not v.get('rank') and not v.get('p2done')]
    if a.max_keywords:
        todo = todo[:a.max_keywords]
    if not todo:
        print('nothing to do'); return
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        ctx = await b.new_context(locale='ko-KR', timezone_id='Asia/Seoul',
                                  viewport={'width': 1280, 'height': 1200}, user_agent=UA)
        page = await ctx.new_page()
        for i, kw in enumerate(todo):
            try:
                r = await one(page, a.blog, kw)
            except Exception as e:  # noqa: BLE001
                r = {'kw': kw, 'rank': None, 'note': 'error: ' + str(e)[:120]}
            res[kw].update({'p2done': True, 'p2': r})
            if r.get('rank'):
                res[kw]['rank'] = r['rank']
                res[kw]['foundAt'] = r['rank']
                res[kw]['post'] = r['post']
            print(f"[{i+1}/{len(todo)}] {kw} -> {r.get('rank') or '밖'} ({r.get('note','')})", flush=True)
            json.dump(data, open(a.out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
            await asyncio.sleep(random.uniform(1.2, 1.8))
        await b.close()


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--in', dest='inp', default='/workspace/.build/rankprobe/rank.json')
    ap.add_argument('--out', default='/workspace/.build/rankprobe/rank.json')
    ap.add_argument('--blog', default='aste3388')
    ap.add_argument('--max-keywords', type=int, default=0)
    asyncio.run(main(ap.parse_args()))
