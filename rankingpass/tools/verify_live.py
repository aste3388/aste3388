#!/usr/bin/env python3
"""랭킹패스 라이브(gh-pages) 검증 — Playwright, 모바일 390×844.

· 배포된 https://aste3388.github.io/aste3388/rankingpass/ 를 실제로 열어
  1) 거래처(송림복장어) 계정 매장 화면에 ‘업무 지시’ 텍스트·섹션·진입 버튼이 0건인지
  2) 마스터 콘솔 상단 [📋 업무 지시 화면] → #screenTasks 정상 동작/[← 마스터 콘솔] 복귀
  3) 캐시 버스터(v=)·서비스워커 버전이 배포본에 반영됐는지
확인하고 스크린샷을 .build/shots-live/ 에 저장합니다.

실행: LD_LIBRARY_PATH=/workspace/.libs/root/usr/lib/x86_64-linux-gnu python3 rankingpass/tools/verify_live.py
"""
import os
import sys
import json
import urllib.request
from playwright.sync_api import sync_playwright

BASE = 'https://aste3388.github.io/aste3388/rankingpass/'
OUT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..', '.build', 'shots-live'))
os.makedirs(OUT, exist_ok=True)
CHROME = '/workspace/.pw/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell'
SAMPLE = '/workspace/.build/sample-biz.png'
STORE_EMAIL = 'ahnsejun8@gmail.com'
MASTER_EMAIL = 'aste3388@gmail.com'

results = []


def check(name, ok, extra=''):
    results.append({'check': name, 'ok': bool(ok), 'extra': str(extra)})


def shot(page, name, full=True):
    page.screenshot(path=os.path.join(OUT, name), full_page=full)


def close_modals(page):
    for _ in range(4):
        if page.locator('#modalRoot .overlay').count() == 0:
            break
        if page.locator('#modalRoot .sheet__x').count():
            page.locator('#modalRoot .sheet__x').last.click(force=True)
        else:
            page.keyboard.press('Escape')
        page.wait_for_timeout(200)


def sign_out(page):
    page.click('#btnStoreMenu')
    page.wait_for_timeout(300)
    page.locator('#modalRoot [data-act="signout"]').first.click()
    page.wait_for_timeout(600)


def main():
    # 배포 파일 자체 확인 (캐시 버스터·SW 버전)
    html = urllib.request.urlopen(BASE + 'index.html?cb=livecheck', timeout=30).read().decode('utf-8')
    sw = urllib.request.urlopen(BASE + 'sw.js?cb=livecheck', timeout=30).read().decode('utf-8')
    check('배포 index.html 캐시 버스터 v=20261206m', 'style.css?v=20261206m' in html and 'app.js?v=20261206m' in html)
    check('배포 sw.js v2.1.5', "rankingpass-v2.1.5" in sw)
    check('배포 index.html 매장 화면에 taskSection 없음', 'id="taskSection"' not in html)
    check('배포 index.html 업무 지시 전용 화면 존재', 'id="screenTasks"' in html)

    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROME)
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                                  is_mobile=True, has_touch=True, locale='ko-KR')
        page = ctx.new_page()
        errs = []
        page.on('console', lambda m: errs.append(f'{m.type}: {m.text}') if m.type == 'error' else None)
        page.on('pageerror', lambda e: errs.append(f'pageerror: {e}'))
        page.goto(BASE + '?cb=livecheck', wait_until='networkidle')
        page.wait_for_timeout(1200)

        # 필독 공지 닫기
        if page.locator('.alertbox__foot .btn--wine').count():
            page.locator('.alertbox__foot .btn--wine').first.click()
            page.wait_for_timeout(300)

        # 거래처 계정 로그인
        page.click('button[data-act="google-open"]')
        page.wait_for_timeout(400)
        page.click(f'button[data-act="pick-account"][data-email="{STORE_EMAIL}"]')
        page.wait_for_timeout(800)
        if page.locator('#onboardForm').count():
            page.set_input_files('#onbFile', SAMPLE)
            page.wait_for_timeout(500)
            page.fill('#onbEmail', 'yds4992@naver.com')
            page.fill('#onbPhone', '031-223-9493')
            page.click('#onboardForm button[type="submit"]')
            page.wait_for_timeout(1500)
        check('거래처(송림복장어) 매장 화면 진입', page.locator('#screenStore').is_visible())
        page.wait_for_timeout(800)
        close_modals(page)

        store_txt = page.evaluate("document.querySelector('#screenStore').textContent")
        check('라이브 매장 화면 업무 지시 0건', '업무 지시' not in store_txt and '업무지시' not in store_txt,
              [s for s in ('업무 지시', '업무지시') if s in store_txt])
        check('라이브 매장 화면 taskSection 없음', page.locator('#taskSection').count() == 0)
        check('라이브 매장 화면 업무 지시 진입 버튼 없음',
              page.locator('#screenStore [data-act*="task"], #screenStore #btnTaskScreen').count() == 0)
        check('거래처 계정에서 업무 지시 화면 숨김', not page.locator('#screenTasks').is_visible())
        login_txt = page.evaluate("document.querySelector('#screenLogin').textContent")
        check('라이브 로그인 화면 업무 지시 0건', '업무 지시' not in login_txt)
        shot(page, '01-live-store-mobile.png')
        page.locator('#screenStore').screenshot(path=os.path.join(OUT, '02-live-store-body.png'))

        # 매장 화면에 업무 지시가 실제로 그려지지 않는지 한 번 더 (1000px 스크롤 지점 포함)
        page.evaluate('window.scrollTo(0, document.body.scrollHeight * 0.55)')
        page.wait_for_timeout(400)
        shot(page, '03-live-store-scrolled.png', full=False)
        page.evaluate('window.scrollTo(0, 0)')

        # 마스터 로그인
        sign_out(page)
        if page.locator('.alertbox__foot .btn--wine').count():
            page.locator('.alertbox__foot .btn--wine').first.click()
            page.wait_for_timeout(250)
        page.click('button[data-act="google-open"]')
        page.wait_for_timeout(400)
        page.click(f'button[data-act="pick-account"][data-email="{MASTER_EMAIL}"]')
        page.wait_for_timeout(1200)
        check('마스터 콘솔 진입', page.locator('#screenMaster').is_visible())
        check('마스터 상단 [업무 지시 화면] 버튼', page.locator('#btnTaskScreen').count() == 1)
        mst_txt = page.evaluate("document.querySelector('#screenMaster').textContent")
        check('마스터 콘솔에 업무 지시 카드 없음(별도 화면)', '시트 ‘업무지시_매장피클용’ 탭과 동기화' not in mst_txt)
        shot(page, '04-live-master-mobile.png')
        page.locator('#screenMaster .mst-hd').screenshot(path=os.path.join(OUT, '05-live-master-header.png'))

        page.click('#btnTaskScreen')
        page.wait_for_timeout(700)
        check('업무 지시 전용 화면 진입', page.locator('#screenTasks').is_visible())
        check('전용 화면 진입 시 마스터 콘솔 숨김', not page.locator('#screenMaster').is_visible())
        cnt = page.locator('#taskScreenCard .task').count()
        check('업무 지시 목록 표시', cnt >= 1, cnt)
        check('업무 지시 매장 필터', page.locator('#tkFilter').count() == 1)
        check('업무 지시 등록 폼', page.locator('#tkTitle').count() == 1)
        shot(page, '06-live-tasks-screen.png')
        page.locator('#taskScreenCard').screenshot(path=os.path.join(OUT, '07-live-tasks-card.png'))

        # 매장 필터 → 등록 → 상태 변경 → 삭제
        if page.locator('#tkFilter option[value="srk"]').count():
            page.select_option('#tkFilter', 'srk')
            page.wait_for_timeout(300)
            check('매장 필터 동작', page.locator('#taskScreenCard .task').count() == cnt,
                  f'{page.locator("#taskScreenCard .task").count()} / {cnt}')
        page.fill('#tkTitle', '라이브 검증용 지시')
        page.click('[data-act="task-add"]')
        page.wait_for_timeout(500)
        check('지시 등록 동작', page.locator('#taskScreenCard .task', has_text='라이브 검증용 지시').count() == 1)
        page.locator('#taskScreenCard .task', has_text='라이브 검증용 지시').locator('[data-act="task-del"]').click()
        page.wait_for_timeout(500)
        check('지시 삭제 동작', page.locator('#taskScreenCard .task', has_text='라이브 검증용 지시').count() == 0)

        page.click('#btnTasksBack')
        page.wait_for_timeout(500)
        check('[← 마스터 콘솔] 복귀', page.locator('#screenMaster').is_visible() and not page.locator('#screenTasks').is_visible())
        shot(page, '08-live-task-back.png')

        # 매장 화면 보기 → 업무 지시 0건 재확인
        page.click('#btnStoreView')
        page.wait_for_timeout(800)
        check('관리자 미리보기 진입', page.locator('#adminBar').is_visible())
        prev_txt = page.evaluate("document.querySelector('#screenStore').textContent")
        check('관리자 미리보기에서도 업무 지시 0건', '업무 지시' not in prev_txt and '업무지시' not in prev_txt)
        shot(page, '09-live-master-preview.png')

        check('콘솔 에러 없음', len(errs) == 0, ' | '.join(errs[:4]))
        browser.close()

    fails = [r for r in results if not r['ok']]
    print(json.dumps({'total': len(results), 'failed': len(fails), 'shots': OUT, 'results': results},
                     ensure_ascii=False, indent=1))
    print('\nFAILED:', len(fails))
    sys.exit(1 if fails else 0)


if __name__ == '__main__':
    main()
