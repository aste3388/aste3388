#!/usr/bin/env python3
"""키워드 보드 잘림 검증 전용 스크린샷 — 390/360/430 폭.

· 가맹 계정(안세준)으로 로컬 로그인 후 키워드 보드를 실제 렌더해 캡처합니다.
· 가장 긴 키워드(30자)도 UI로 등록해 2열 박스 안에서 잘리지 않는지 확인합니다.
실행: python3 rankingpass/tools/kwshot.py
"""
import os
import json
import threading
import functools
import http.server
import socketserver
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.abspath(os.path.join(ROOT, '..', '..', '.build', 'shots'))
os.makedirs(OUT, exist_ok=True)
PORT = 8827
BASE = f'http://127.0.0.1:{PORT}/rankingpass/'
CHROME = '/workspace/.pw/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell'
LONG_KW = '수원 인계동 장어 무한리필 맛집 회식 장소 추천'   # 30자 한도 확인용


def serve():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(('127.0.0.1', PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def login(page):
    page.goto(BASE, wait_until='networkidle')
    page.wait_for_timeout(800)
    if page.locator('.alertbox__foot .btn--wine').count():
        page.locator('.alertbox__foot .btn--wine').first.click()
        page.wait_for_timeout(250)
    page.click('button[data-act="google-open"]')
    page.wait_for_timeout(350)
    page.click('button[data-act="pick-account"][data-email="ahnsejun8@gmail.com"]')
    page.wait_for_timeout(500)
    if page.locator('#onboardForm').count():
        page.set_input_files('#onbFile', '/workspace/.build/sample-biz.png')
        page.wait_for_timeout(300)
        page.fill('#onbEmail', 'yds4992@naver.com')
        page.fill('#onbPhone', '031-223-9493')
        page.click('#onboardForm button[type="submit"]')
        page.wait_for_timeout(1200)
    page.wait_for_timeout(600)


def add_long_keyword(page):
    """마지막 키워드 하나를 지우고 30자 키워드를 넣어 최악의 경우를 만든다."""
    page.click('[data-act="kw-edit"]')
    page.wait_for_timeout(250)
    page.locator('.kw__del:visible').last.click()
    page.wait_for_timeout(250)
    page.click('[data-act="kw-del-yes"]')
    page.wait_for_timeout(400)
    page.click('[data-act="kw-edit"]')          # 편집 완료
    page.wait_for_timeout(200)
    page.fill('#kwNew', LONG_KW)
    page.click('[data-act="kw-add"]')
    page.wait_for_timeout(400)


def overflow(page):
    return page.evaluate("""() => {
      const bad = Array.from(document.querySelectorAll('.kw__name'))
        .filter(el => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)
        .map(el => ({ kw: el.textContent, sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight }));
      const clipped = Array.from(document.querySelectorAll('.kw__name'))
        .filter(el => { const cs = getComputedStyle(el); return cs.webkitLineClamp && cs.webkitLineClamp !== 'none'; })
        .map(el => el.textContent);
      const first = document.querySelector('.kw__name');
      return { bad, clamped: clipped, docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
               font: first ? getComputedStyle(first).fontSize : null,
               boxW: first ? first.parentElement.getBoundingClientRect().width : null };
    }""")


def main():
    httpd = serve()
    out = {}
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROME)
        for w, h in ((390, 844), (360, 800), (430, 932), (700, 900), (761, 900)):
            ctx = browser.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2,
                                      is_mobile=True, has_touch=True, locale='ko-KR')
            page = ctx.new_page()
            login(page)
            page.wait_for_timeout(400)
            page.locator('#rankBoard').screenshot(path=os.path.join(OUT, f'40-kw-{w}-before.png'))
            r0 = overflow(page)
            add_long_keyword(page)
            page.wait_for_timeout(3200)   # 토스트가 사라진 뒤 캡처
            page.locator('#rankBoard').screenshot(path=os.path.join(OUT, f'41-kw-{w}.png'))
            page.screenshot(path=os.path.join(OUT, f'42-kw-{w}-full.png'), full_page=False)
            cell = page.locator('.kw', has_text='무한리필 맛집 회식').first
            cell.scroll_into_view_if_needed()
            page.wait_for_timeout(200)
            cell.screenshot(path=os.path.join(OUT, f'44-kw-{w}-longcell.png'))
            r1 = overflow(page)
            out[w] = {'before': r0, 'after': r1}
            # 편집 상태(× 노출)도 캡처
            page.click('[data-act="kw-edit"]')
            page.wait_for_timeout(2600)
            page.locator('#rankBoard').screenshot(path=os.path.join(OUT, f'43-kw-{w}-edit.png'))
            out[w]['edit'] = overflow(page)
            ctx.close()
        browser.close()
    httpd.shutdown()
    print(json.dumps(out, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
