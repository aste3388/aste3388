#!/usr/bin/env python3
"""랭킹패스 로컬 렌더 검증용 스크린샷 스크립트 (개발용)."""
import os, sys, json, threading, functools, http.server, socketserver
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))  # aste3388-ghp
OUT = os.path.abspath(os.path.join(ROOT, '..', '..', '.build', 'shots'))
os.makedirs(OUT, exist_ok=True)
PORT = 8801
BASE = f'http://127.0.0.1:{PORT}/rankingpass/'

def serve():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(('127.0.0.1', PORT), handler)
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd

def main():
    parts = sys.argv[1:] or ['login']
    httpd = serve()
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path='/workspace/.pw/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell')
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, locale='ko-KR')
        page = ctx.new_page()
        errors = []
        page.on('console', lambda m: errors.append(f'[{m.type}] {m.text}') if m.type in ('error', 'warning') else None)
        page.on('pageerror', lambda e: errors.append(f'[pageerror] {e}'))
        page.goto(BASE, wait_until='networkidle')
        page.wait_for_timeout(900)
        page.screenshot(path=os.path.join(OUT, 'm1-login.png'), full_page=True)
        # 공지 팝업 닫기
        if page.locator('.alertbox__foot .btn--wine').count():
            page.locator('.alertbox__foot .btn--wine').first.click()
        page.wait_for_timeout(300)
        # 구글 로그인 → 송림복 계정
        page.click('button[data-act="google-open"]')
        page.wait_for_timeout(400)
        page.screenshot(path=os.path.join(OUT, 'm2-google.png'))
        page.click('button[data-act="pick-account"][data-email="ahnsejun8@gmail.com"]')
        page.wait_for_timeout(500)
        page.screenshot(path=os.path.join(OUT, 'm3-onboard.png'), full_page=True)
        print('ERRORS:', json.dumps(errors, ensure_ascii=False, indent=1))
        browser.close()
    httpd.shutdown()

if __name__ == '__main__':
    main()
