#!/usr/bin/env python3
"""랭킹패스 전체 동작 검증 (개발용, Playwright).
실행: LD_LIBRARY_PATH=... python3 rankingpass/tools/verify.py [mobile|desktop|all]
"""
import os, sys, json, threading, functools, http.server, socketserver
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.abspath(os.path.join(ROOT, '..', '..', '.build', 'shots'))
os.makedirs(OUT, exist_ok=True)
PORT = 8803
BASE = f'http://127.0.0.1:{PORT}/rankingpass/'
CHROME = '/workspace/.pw/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell'
SAMPLE = '/workspace/.build/sample-biz.png'

results = []
def check(name, ok, extra=''):
    results.append({'check': name, 'ok': bool(ok), 'extra': extra})

def serve():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(('127.0.0.1', PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd

def close_modals(page):
    for _ in range(4):
        if page.locator('#modalRoot .overlay').count() == 0:
            break
        if page.locator('#modalRoot .sheet__x').count():
            page.locator('#modalRoot .sheet__x').last.click(force=True)
        else:
            page.keyboard.press('Escape')
        page.wait_for_timeout(200)


def shot(page, name, full=True):
    page.screenshot(path=os.path.join(OUT, name), full_page=full)

def run_mobile(browser):
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                              is_mobile=True, has_touch=True, locale='ko-KR',
                              permissions=['clipboard-read', 'clipboard-write'])
    page = ctx.new_page()
    errs = []
    page.on('console', lambda m: errs.append(f'{m.type}: {m.text}') if m.type == 'error' else None)
    page.on('pageerror', lambda e: errs.append(f'pageerror: {e}'))
    page.goto(BASE, wait_until='networkidle')
    page.wait_for_timeout(900)

    check('필독 공지 팝업 표시', page.locator('.alertbox').count() > 0)
    page.screenshot(path=os.path.join(OUT, '01-login-notice.png'))
    page.locator('.alertbox__foot .btn--wine').first.click()
    page.wait_for_timeout(250)
    shot(page, '02-login.png')

    page.click('button[data-act="google-open"]')
    page.wait_for_timeout(350)
    shot(page, '03-google-sheet.png', full=False)
    check('구글 계정 선택 시트', page.locator('.gsheet').count() > 0)

    page.click('button[data-act="pick-account"][data-email="ahnsejun8@gmail.com"]')
    page.wait_for_timeout(500)
    check('온보딩 3항목 폼 노출', page.locator('#onboardForm').count() > 0)
    shot(page, '04-onboarding.png')

    page.set_input_files('#onbFile', SAMPLE)
    page.wait_for_timeout(400)
    page.fill('#onbEmail', 'ahnsejun8@naver.com')
    page.fill('#onbPhone', '010-1234-5678')
    page.click('#onboardForm button[type="submit"]')
    page.wait_for_timeout(1100)
    check('등록 완료 후 매장 화면 진입', page.locator('#screenStore').is_visible())
    check('D-3 결제 팝업 자동 노출', page.locator('.alertbox').count() > 0, page.locator('.alertbox__hd h3').first.text_content() if page.locator('.alertbox').count() else '')
    page.screenshot(path=os.path.join(OUT, '05-billing-popup.png'))
    page.locator('.alertbox__foot .btn--wine').first.click()
    page.wait_for_timeout(300)
    shot(page, '06-store-mobile.png')

    # 계좌 복사
    page.locator('#payBox button[data-copy-account]').click()
    page.wait_for_timeout(400)
    toast = page.locator('.toast').last.text_content() if page.locator('.toast').count() else ''
    check('계좌 복사 토스트', '복사' in toast, toast)
    try:
        clip = page.evaluate('navigator.clipboard.readText()')
        check('클립보드에 계좌번호', clip.replace('-', '') == '3550053251523', clip)
    except Exception as e:
        check('클립보드 확인(권한)', False, str(e)[:80])

    # 순위 키워드 → 그래프
    page.locator('.kw').first.click()
    page.wait_for_timeout(500)
    check('순위 추이 그래프 팝업', page.locator('.trend svg').count() > 0)
    page.screenshot(path=os.path.join(OUT, '07-trend.png'))
    close_modals(page)

    # 플랫폼 탭 전환
    page.locator('.rank__tab').nth(1).click()
    page.wait_for_timeout(250)
    check('플랫폼 탭 전환', page.locator('.rank__tab.is-on').text_content().strip() == '네이버 블로그')

    # 달력 날짜 팝업 (집계 있는 날)
    cells = page.locator('.cal__cell--has')
    check('달력 방문 집계 표시', cells.count() > 0, f'{cells.count()}일')
    cells.first.click()
    page.wait_for_timeout(400)
    check('날짜별 방문 체험단 팝업', page.locator('.visit').count() > 0)
    page.screenshot(path=os.path.join(OUT, '08-calendar-day.png'))
    close_modals(page)

    # 기간 검색
    page.click('.cal__search')
    page.wait_for_timeout(400)
    check('기간 검색 팝업', page.locator('#searchResults .summary').count() > 0)
    page.screenshot(path=os.path.join(OUT, '09-search.png'))
    page.locator('.qchip').nth(2).click()  # 11월~12월
    page.wait_for_timeout(350)
    summary = page.locator('#searchResults .summary b').text_content()
    check('기간 검색 결과 집계', '팀' in summary, summary)
    page.locator('.datebtn').first.click()
    page.wait_for_timeout(350)
    check('과거 달력 피커', page.locator('.pgrid .pcell').count() > 0)
    page.screenshot(path=os.path.join(OUT, '10-picker.png'))
    page.locator('[data-act="picker-apply"]').click()
    page.wait_for_timeout(350)
    close_modals(page)

    # 계정 분석 / 후기 확인
    page.locator('[data-act="analysis"]').first.click()
    page.wait_for_timeout(300)
    check('계정 분석 토글', page.locator('.analysis').count() > 0)
    shot(page, '11-store-exp.png')
    page.locator('#payBox').screenshot(path=os.path.join(OUT, '11a-paybox.png'))
    page.locator('#rankBoard').screenshot(path=os.path.join(OUT, '11b-rank.png'))
    page.locator('#calendarCard').screenshot(path=os.path.join(OUT, '11c-cal.png'))
    page.locator('.exp-card').first.screenshot(path=os.path.join(OUT, '11d-expcard.png'))
    page.locator('[data-act="feedback"]').first.click()
    page.wait_for_timeout(350)
    check('후기 상세 팝업', page.locator('.fb-hero').count() > 0)
    page.screenshot(path=os.path.join(OUT, '12-feedback.png'))
    close_modals(page)

    # PWA 설치 안내
    page.once('dialog', lambda d: d.dismiss())
    header = page.locator('.store-hd__name').text_content()
    check('매장명 표시', '송림복장어' in header, header)

    check('모바일 콘솔 에러 없음', len(errs) == 0, ' | '.join(errs[:4]))

    # 마스터 콘솔 (모바일)
    page.click('#btnStoreMenu')
    page.wait_for_timeout(250)
    page.locator('#modalRoot [data-act="signout"]').click()
    page.wait_for_timeout(500)
    page.click('button[data-act="quick"][data-email="aste3388@gmail.com"]')
    page.wait_for_timeout(600)
    check('마스터 콘솔 진입', page.locator('#screenMaster').is_visible())
    shot(page, '13-master-mobile.png')
    page.locator('#revPanels').screenshot(path=os.path.join(OUT, '13a-rev.png'))
    page.locator('#mstFilters').screenshot(path=os.path.join(OUT, '13b-filters.png'))
    page.locator('.srow').first.screenshot(path=os.path.join(OUT, '13c-row.png'))
    page.locator('#mstBannerCard').screenshot(path=os.path.join(OUT, '13d-banner.png'))
    page.locator('#mstNoticeCard').screenshot(path=os.path.join(OUT, '13e-notice.png'))
    page.locator('.mst-hd').screenshot(path=os.path.join(OUT, '13f-msthd.png'))
    page.locator('#btnMstCal').click()
    page.wait_for_timeout(300)
    check('월별 결제 달력 토글', page.locator('#mstCalCard').is_visible())
    shot(page, '14-master-calendar.png')
    page.locator('.mcell').nth(8).click()
    page.wait_for_timeout(350)
    check('결제일별 매장 팝업', page.locator('.sheet').count() > 0)
    close_modals(page)

    # 필터
    page.locator('[data-act="filter"][data-filter="unpaid"]').click()
    page.wait_for_timeout(300)
    n_unpaid = page.locator('.srow').count()
    check('미결제 필터', n_unpaid >= 3, f'{n_unpaid}곳')

    # CSV 다운로드
    with page.expect_download(timeout=8000) as dl:
        page.click('#btnCsv')
    d = dl.value
    path = d.path()
    raw = open(path, 'rb').read()
    text = raw.decode('utf-8-sig')
    check('CSV UTF-8 BOM', raw[:3] == b'\xef\xbb\xbf', str(path))
    check('CSV 헤더', '사업자등록번호' in text.splitlines()[0], text.splitlines()[0][:80])
    check('CSV 결제완료 매장 포함', '송림복장어' in text, f'{len(text.splitlines())-1}행')

    # 배너 저장
    page.fill('input[data-bf="title"][data-key="main"]', '테스트 배너 제목')
    page.click('[data-act="save-banner"][data-key="main"]')
    page.wait_for_timeout(400)
    check('배너 저장 토스트', page.locator('.toast').count() > 0)

    # 신규 매장 추가
    page.click('#btnAddStore')
    page.wait_for_timeout(300)
    page.fill('#nsName', '테스트 신규 매장 인계점')
    page.fill('#nsPhone', '010-7777-6666')
    page.click('#addStoreForm button[type="submit"]')
    page.wait_for_timeout(400)
    check('신규 매장 추가', page.locator('.srow__name', has_text='테스트 신규 매장').count() > 0)

    # 사업자증 보기
    page.locator('[data-act="view-biz"]').first.click()
    page.wait_for_timeout(300)
    check('사업자증 모달', page.locator('.sheet').count() > 0)
    close_modals(page)

    # 매장 화면 미리보기 (마스터)
    page.click('#btnStoreView')
    page.wait_for_timeout(700)
    check('관리자 미리보기 진입', page.locator('#adminBar').is_visible())
    shot(page, '15-admin-preview.png')

    check('전체 콘솔 에러 없음', len(errs) == 0, ' | '.join(errs[:5]))
    ctx.close()


def run_desktop(browser):
    ctx = browser.new_context(viewport={'width': 1280, 'height': 900}, device_scale_factor=1, locale='ko-KR')
    page = ctx.new_page()
    errs = []
    page.on('console', lambda m: errs.append(f'{m.type}: {m.text}') if m.type == 'error' else None)
    page.on('pageerror', lambda e: errs.append(f'pageerror: {e}'))
    page.goto(BASE, wait_until='networkidle')
    page.wait_for_timeout(800)
    if page.locator('.alertbox__foot .btn--wine').count():
        page.locator('.alertbox__foot .btn--wine').first.click()
    page.wait_for_timeout(200)
    shot(page, '20-desktop-login.png')

    # 이전 온보딩 상태가 localStorage에 없으므로 master로 바로 진입해 화면 확인
    page.click('button[data-act="quick"][data-email="aste3388@gmail.com"]')
    page.wait_for_timeout(700)
    shot(page, '21-desktop-master.png')
    check('데스크톱 마스터 렌더', page.locator('#revPanels .rev__box').count() == 3)

    page.click('#btnStoreView')
    page.wait_for_timeout(800)
    shot(page, '22-desktop-store.png')

    # 뷰포트 가로 스크롤 없음
    over = page.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
    check('데스크톱 가로 넘침 없음', over <= 0, f'overflow={over}px')

    page.locator('.kw').nth(3).click()
    page.wait_for_timeout(400)
    shot(page, '23-desktop-trend.png', full=False)
    close_modals(page)

    check('데스크톱 콘솔 에러 없음', len(errs) == 0, ' | '.join(errs[:5]))
    ctx.close()


def run_pwa(browser):
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, locale='ko-KR')
    page = ctx.new_page()
    page.goto(BASE + 'index.html?src=pwa', wait_until='networkidle')
    page.wait_for_timeout(1200)
    mf = page.evaluate("""async () => {
      const r = await fetch('manifest.webmanifest'); const j = await r.json();
      return {status:r.status, name:j.name, short:j.short_name, theme:j.theme_color, bg:j.background_color, display:j.display, icons:j.icons.length};
    }""")
    check('매니페스트 로드', mf['status'] == 200 and mf['name'] == '랭킹패스' and mf['display'] == 'standalone', json.dumps(mf, ensure_ascii=False))
    sw = page.evaluate("""async () => { const r = await navigator.serviceWorker.getRegistration(); return !!r; }""")
    check('서비스워커 등록', sw)
    icons = page.evaluate("""async () => { const r = await fetch('assets/icon-512.png'); return [r.status, r.headers.get('content-type')]; }""")
    check('앱 아이콘 512', icons[0] == 200 and 'png' in icons[1], str(icons))
    page.locator('.alertbox__foot .btn--wine').first.click()
    page.wait_for_timeout(300)
    page.click('#btnInstall')
    page.wait_for_timeout(400)
    check('설치 안내 모달', page.locator('.alertbox').count() > 0)
    page.screenshot(path=os.path.join(OUT, '30-install.png'))
    ctx.close()


def main():
    which = sys.argv[1] if len(sys.argv) > 1 else 'all'
    httpd = serve()
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROME)
        for name, fn in (('mobile', run_mobile), ('desktop', run_desktop), ('pwa', run_pwa)):
            if which not in ('all', name):
                continue
            try:
                fn(browser)
            except Exception as e:
                check(f'{name} 시나리오 중단', False, str(e)[:400])
        browser.close()
    httpd.shutdown()
    fails = [r for r in results if not r['ok']]
    print(json.dumps({'total': len(results), 'failed': len(fails), 'results': results}, ensure_ascii=False, indent=1))
    print('\nFAILED:', len(fails))
    sys.exit(1 if fails else 0)

if __name__ == '__main__':
    main()
