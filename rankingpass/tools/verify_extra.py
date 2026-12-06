#!/usr/bin/env python3
"""랭킹패스 추가 검증: 잠금화면 · 배너 즉시 반영 · 공지/결제팝업 하루 1회 · 결제일 변경."""
import os, sys, json, threading, functools, http.server, socketserver
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.abspath(os.path.join(ROOT, '..', '..', '.build', 'shots'))
PORT = 8818
BASE = f'http://127.0.0.1:{PORT}/rankingpass/'
CHROME = '/workspace/.pw/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell'
results = []
def check(n, ok, extra=''):
    results.append({'check': n, 'ok': bool(ok), 'extra': extra})
def shot(p, n, full=False):
    p.screenshot(path=os.path.join(OUT, n), full_page=full)

def main():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(('127.0.0.1', PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROME)
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, locale='ko-KR')
        p = ctx.new_page()
        errs = []
        p.on('pageerror', lambda e: errs.append(str(e)))
        p.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        p.goto(BASE, wait_until='networkidle'); p.wait_for_timeout(800)

        # 공지 팝업 → 오늘 하루 보지 않기 → 새로고침 시 재노출 안 됨
        check('공지 팝업 최초 노출', p.locator('.alertbox').count() > 0)
        p.click('[data-act="notice-hide-today"]'); p.wait_for_timeout(300)
        p.reload(wait_until='networkidle'); p.wait_for_timeout(1100)
        check('오늘 하루 보지 않기 유지', p.locator('.alertbox').count() == 0)

        # 마스터 → 미결제 매장 화면(잠금) 확인
        p.click('button[data-act="quick"][data-email="aste3388@gmail.com"]'); p.wait_for_timeout(700)
        p.click('[data-act="filter"][data-filter="unpaid"]'); p.wait_for_timeout(300)
        payday_label = p.locator('.srow').first.locator('.badge').text_content()
        p.locator('[data-act="view-store"]').first.click(); p.wait_for_timeout(900)
        check('미결제 매장 잠금 화면', p.locator('#lockScreen').is_visible() and p.locator('#storeBody').is_hidden(), payday_label)
        shot(p, '80-lockscreen.png')
        p.click('#lockScreen [data-act="copy-account"]'); p.wait_for_timeout(300)
        check('잠금화면 계좌복사', p.locator('.toast').count() > 0)
        p.click('#adminBar #btnBackConsole'); p.wait_for_timeout(700)

        # 결제일 변경
        p.click('[data-act="filter"][data-filter="all"]'); p.wait_for_timeout(200)
        p.fill('#mstSearch', '송림복'); p.wait_for_timeout(400)
        row = p.locator('.srow').first
        row.locator('select').select_option('15'); p.wait_for_timeout(600)
        check('결제일 변경 반영', '15' in row.locator('select').input_value(), row.locator('select').input_value())
        shot(p, '81-payday-changed.png')

        # 세금계산서 발행 토글
        before = row.locator('.taxbtn').text_content().strip()
        row.locator('.taxbtn').click(); p.wait_for_timeout(400)
        after = p.locator('.srow').first.locator('.taxbtn').text_content().strip()
        check('계산서 발행 토글', before != after, f'{before}→{after}')

        # D-3 팝업 검증을 위해 결제일을 9일로 되돌림
        p.locator('.srow').first.locator('select').select_option('9'); p.wait_for_timeout(500)

        # 배너 이미지 업로드(파일) → 미리보기 data URL
        p.set_input_files('input[data-bimg="login"]', '/workspace/.build/sample-biz.png'); p.wait_for_timeout(600)
        src = p.locator('.slot[data-slot="login"] .slot__preview img').get_attribute('src')
        check('배너 이미지 파일 업로드', bool(src) and src.startswith('data:image'), (src or '')[:24])

        # 배너 저장 → 로그인 화면 반영
        p.fill('input[data-bf="title"][data-key="login"]', '테스트 배너 제목 반영 확인')
        p.click('[data-act="save-banner"][data-key="login"]'); p.wait_for_timeout(400)
        p.click('#btnMstLogout'); p.wait_for_timeout(700)
        banner_title = p.locator('#loginBannerSlot .banner__title').text_content()
        check('배너 전 매장 즉시 반영', '테스트 배너 제목' in banner_title, banner_title)
        shot(p, '82-banner-reflect.png')

        # 결제 팝업 하루 1회
        p.click('button[data-act="quick"][data-email="ahnsejun8@gmail.com"]'); p.wait_for_timeout(500)
        p.set_input_files('#onbFile', '/workspace/.build/sample-biz.png'); p.wait_for_timeout(300)
        p.click('#onboardForm button[type="submit"]'); p.wait_for_timeout(1200)
        first = p.locator('.alertbox').count()
        if first:
            p.click('[data-act="billing-hide-today"]'); p.wait_for_timeout(300)
        p.reload(wait_until='networkidle'); p.wait_for_timeout(1200)
        check('결제 안내 팝업 하루 1회', first > 0 and p.locator('.alertbox').count() == 0, f'first={first}')
        # 결제일 15일로 바꾼 뒤 D-day 문구 확인
        dd = p.locator('#payDueLine').text_content()
        check('결제일 문구 갱신', '9일' in dd, dd.strip()[:60])
        shot(p, '83-store-after-change.png')

        check('추가 시나리오 콘솔 에러 없음', len(errs) == 0, ' | '.join(errs[:3]))
        ctx.close(); b.close()
    httpd.shutdown()
    fails = [r for r in results if not r['ok']]
    print(json.dumps({'total': len(results), 'failed': len(fails), 'results': results}, ensure_ascii=False, indent=1))
    sys.exit(1 if fails else 0)

if __name__ == '__main__':
    main()
