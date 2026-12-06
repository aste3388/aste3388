#!/usr/bin/env python3
"""랭킹패스 — 대표님 전용 '블로그 단일 모드' 로컬/라이브 검증 (Playwright, 모바일 390×844).

확인 항목
 1) 마스터 콘솔에 '아성투에버 (장마키 블로그)' 행 + [화면 ↗] 진입
 2) 진입 시 네이버 블로그 단일 배지(플레이스·릴스 탭 없음) · 60개 키워드 2열 보드 · 잘림 0건
 3) 실측 순위 반영(업소용냉동꽃게 1위, 주류도매 9위 …) · 순위권 밖 '–'
 4) + 등록 / - 삭제 / 키워드 클릭 추이 팝업 동작
 5) 기존 거래처(송림복장어 수원인계점) 화면: 3채널 탭·20개 키워드·체험단·매출 영역 그대로

실행: LD_LIBRARY_PATH=/workspace/.libs/root/usr/lib/x86_64-linux-gnu python3 rankingpass/tools/verify_blog.py [--live]
"""
import asyncio, functools, http.server, json, os, socketserver, sys, threading
from playwright.async_api import async_playwright

CHROME = '/workspace/.pw/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell'
PORT = 8812
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
LOCAL = 'http://127.0.0.1:%d/index.html' % PORT
LIVE = 'https://aste3388.github.io/aste3388/rankingpass/'
LIVE_FLAG = '--live' in sys.argv
BASE = LIVE if LIVE_FLAG else LOCAL
OUT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..', '.build',
                                   'shots-live-blog' if LIVE_FLAG else 'shots-blog'))
os.makedirs(OUT, exist_ok=True)
MASTER = 'aste3388@gmail.com'
results = []

def check(name, ok, extra=''):
    results.append({'check': name, 'ok': bool(ok), 'extra': str(extra)})
    print(('  OK   ' if ok else '  FAIL ') + name + ((' | ' + str(extra)) if extra else ''))

def serve():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(('127.0.0.1', PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


async def main():
    httpd = None if LIVE_FLAG else serve()
    async with async_playwright() as pw:
        b = await pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, locale='ko-KR',
                                  timezone_id='Asia/Seoul',
                                  user_agent='Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36')
        pg = await ctx.new_page()
        errors = []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)

        await pg.goto(BASE, wait_until='networkidle', timeout=45000)
        await pg.evaluate("localStorage.clear()")
        await pg.reload(wait_until='networkidle')

        # 마스터 로그인 (Google 계정 선택 → 대표님 마스터)
        await pg.wait_for_timeout(800)
        for _ in range(3):                       # 필독 공지 팝업 등 오버레이 정리
            if await pg.locator('#modalRoot .overlay').count():
                await pg.keyboard.press('Escape')
                await pg.wait_for_timeout(250)
            else:
                break
        await pg.locator('.gbtn').first.click(force=True)
        await pg.wait_for_timeout(500)
        await pg.locator('#modalRoot .gacct[data-email="%s"]' % MASTER).first.click()
        await pg.wait_for_timeout(1500)
        body = await pg.inner_text('body')
        check('마스터 콘솔 진입', '대표님 총괄 관리자 콘솔' in body, BASE)
        await pg.screenshot(path=os.path.join(OUT, '01_master.png'), full_page=True)

        # 대표님 전용 매장 행
        row = pg.locator('.srow--internal')
        check('대표님 전용 매장 행 표시', await row.count() == 1)
        if await row.count():
            txt = await row.first.inner_text()
            check('매장명 표기', '아성투에버 (장마키 블로그)' in txt, txt.replace('\n', ' / ')[:80])
            await row.first.scroll_into_view_if_needed()
            await row.first.screenshot(path=os.path.join(OUT, '02_master_row.png'))
            await row.first.locator('button[data-act="view-store"]').click()
            await pg.wait_for_timeout(900)

        # 블로그 전용 화면
        board = pg.locator('#rankBoard')
        btxt = await board.inner_text()
        check('네이버 블로그 단일 배지', '네이버 블로그' in btxt and await pg.locator('.rank__only').count() == 1)
        check('플레이스·릴스 탭 없음', await pg.locator('#rankBoard .rank__tab').count() == 0,
              await pg.locator('#rankBoard .rank__tab').count())
        cells = pg.locator('#rankBoard .kw')
        n = await cells.count()
        check('키워드 60개 표시', n == 60, n)
        check('결제 박스 숨김', await pg.locator('#payBox').is_hidden())
        check('매출 달력·체험단 숨김',
              await pg.locator('#calendarCard').is_hidden() and await pg.locator('#expSection').is_hidden())
        # 2열 30행
        cols = await pg.evaluate("""() => {
          const g=document.querySelector('.rank-grid--blog');
          if(!g) return null;
          const st=getComputedStyle(g);
          const tops=[...g.children].map(c=>Math.round(c.getBoundingClientRect().top));
          const rows=[...new Set(tops)].length;
          return {cols: st.gridTemplateColumns.split(' ').length, rows, items:g.children.length};
        }""")
        check('2열 30행 배치', bool(cols) and cols['cols'] == 2 and cols['rows'] == 30 and cols['items'] == 60, cols)
        # 잘림 0건
        trunc = await pg.evaluate("""() => {
          const bad=[];
          document.querySelectorAll('#rankBoard .kw__name').forEach(el=>{
            if (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1) bad.push(el.textContent.trim());
          });
          return bad;
        }""")
        check('키워드 텍스트 잘림 0건', len(trunc) == 0, trunc[:6])
        # 실측 순위 반영
        ranks = await pg.evaluate("""() => {
          const o={};
          document.querySelectorAll('#rankBoard .kw').forEach(el=>{
            o[el.dataset.kw]=el.querySelector('.kw__rank').textContent.trim();
          });
          return o;
        }""")
        check('업소용냉동꽃게 1위', ranks.get('업소용냉동꽃게', '').startswith('1'), ranks.get('업소용냉동꽃게'))
        check('주류도매 9위', ranks.get('주류도매', '').startswith('9'), ranks.get('주류도매'))
        check('주류업체 6위', ranks.get('주류업체', '').startswith('6'), ranks.get('주류업체'))
        check('할복오징어 14위', ranks.get('할복오징어', '').startswith('14'), ranks.get('할복오징어'))
        check('순위권 밖 – 표기', ranks.get('수박주스', '') == '–', ranks.get('수박주스'))
        inrank = sum(1 for v in ranks.values() if v and v[0].isdigit())
        check('순위권 내 11개', inrank == 11, inrank)
        await pg.screenshot(path=os.path.join(OUT, '03_blog_board.png'), full_page=True)

        # 추이 팝업
        await pg.locator('#rankBoard .kw', has_text='주류도매').first.click()
        await pg.wait_for_timeout(500)
        pop = await pg.inner_text('#modalRoot')
        check('키워드 클릭 → 추이 팝업', '순위 추이' in pop and '주류도매' in pop, pop.replace('\n', ' ')[:60])
        await pg.screenshot(path=os.path.join(OUT, '04_trend.png'))
        await pg.keyboard.press('Escape')
        await pg.wait_for_timeout(300)

        # 60개가 가득 찬 상태에서는 등록이 막히는지
        await pg.fill('#kwNew', '테스트키워드')
        await pg.locator('#rankBoard [data-act="kw-add"]').click()
        await pg.wait_for_timeout(500)
        check('60개 초과 등록 차단', await pg.locator('#rankBoard .kw').count() == 60,
              await pg.locator('#rankBoard .kw').count())
        # - 삭제 모드 토글
        await pg.locator('#rankBoard [data-act="kw-edit"]').click()
        await pg.wait_for_timeout(400)
        check('- 삭제 모드 토글', await pg.locator('#rankBoard .kw__del').count() == 60,
              await pg.locator('#rankBoard .kw__del').count())
        await pg.screenshot(path=os.path.join(OUT, '05_edit.png'))
        # 삭제 → 확인 팝업
        await pg.locator('#rankBoard .kw[data-kw="수박주스"] .kw__del').click(force=True)
        await pg.wait_for_timeout(400)
        check('삭제 확인 팝업', await pg.locator('#modalRoot [data-act="kw-del-yes"]').count() == 1)
        await pg.locator('#modalRoot [data-act="kw-del-yes"]').click()
        await pg.wait_for_timeout(500)
        n3 = await pg.locator('#rankBoard .kw').count()
        check('키워드 삭제 동작 (59개)', n3 == 59, n3)
        # 다시 등록
        await pg.locator('#rankBoard [data-act="kw-edit"]').click()
        await pg.wait_for_timeout(300)
        await pg.fill('#kwNew', '테스트키워드')
        await pg.locator('#rankBoard [data-act="kw-add"]').click()
        await pg.wait_for_timeout(500)
        check('+ 등록 동작 (테스트키워드 복구 60개)', await pg.locator('#rankBoard .kw').count() == 60,
              await pg.locator('#rankBoard .kw').count())
        added = await pg.evaluate("() => [...document.querySelectorAll('#rankBoard .kw')].some(e=>e.dataset.kw==='테스트키워드')")
        check('등록 키워드 보드 반영', added)
        # 원상 복구(테스트키워드 삭제)
        await pg.locator('#rankBoard [data-act="kw-edit"]').click()
        await pg.wait_for_timeout(300)
        await pg.locator('#rankBoard .kw[data-kw="테스트키워드"] .kw__del').click(force=True)
        await pg.wait_for_timeout(300)
        await pg.locator('#modalRoot [data-act="kw-del-yes"]').click()
        await pg.wait_for_timeout(400)
        await pg.locator('#rankBoard [data-act="kw-edit"]').click()
        await pg.wait_for_timeout(300)
        check('테스트키워드 삭제 후 59개', await pg.locator('#rankBoard .kw').count() == 59,
              await pg.locator('#rankBoard .kw').count())
        # 지웠던 수박주스를 다시 채워 원상 복구(60개)
        await pg.fill('#kwNew', '수박주스')
        await pg.locator('#rankBoard [data-act="kw-add"]').click()
        await pg.wait_for_timeout(400)
        check('원상 복구 60개', await pg.locator('#rankBoard .kw').count() == 60,
              await pg.locator('#rankBoard .kw').count())

        # 기존 거래처 화면 회귀 확인
        await pg.locator('#btnBackConsole').click()
        await pg.wait_for_timeout(800)
        row2 = pg.locator('.srow', has_text='송림복장어').first
        check('거래처 매장 행 유지', await row2.count() > 0)
        await row2.locator('button[data-act="view-store"]').click()
        await pg.wait_for_timeout(900)
        stxt = await pg.locator('#rankBoard').inner_text()
        tabs = await pg.locator('#rankBoard .rank__tab').count()
        check('거래처 3채널 탭 유지', tabs == 3, tabs)
        check('거래처 20개 키워드 유지', await pg.locator('#rankBoard .kw').count() == 20,
              await pg.locator('#rankBoard .kw').count())
        check('거래처 결제/달력/체험단 표시',
              await pg.locator('#payBox').is_visible() and await pg.locator('#calendarCard').is_visible()
              and await pg.locator('#expSection').is_visible())
        await pg.screenshot(path=os.path.join(OUT, '06_store_srk.png'), full_page=True)

        check('자바스크립트 오류 없음', len([e for e in errors if 'favicon' not in e]) == 0, errors[:3])
        await b.close()

    ok = all(r['ok'] for r in results)
    json.dump({'base': BASE, 'ok': ok, 'results': results},
              open(os.path.join(OUT, 'result.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(('ALL PASS' if ok else 'SOME FAILED') + ' → ' + OUT)
    return 0 if ok else 1

sys.exit(asyncio.run(main()))
