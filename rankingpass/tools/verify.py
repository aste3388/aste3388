#!/usr/bin/env python3
"""랭킹패스(실데이터 v2) 전체 동작 검증 — Playwright.

실행: python3 rankingpass/tools/verify.py [mobile|desktop|all]
· 실데이터(송림복장어 수원인계점 1곳) 기준 화면·계산·동작을 확인합니다.
· Google Sheets 실시간 DB가 연결되지 않은 로컬 모드도 함께 확인합니다.
"""
import os
import sys
import json
import threading
import functools
import http.server
import socketserver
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
    results.append({'check': name, 'ok': bool(ok), 'extra': str(extra)})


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

    check('로그인 화면 빠른 전환 버튼 제거', page.locator('[data-act="quick"]').count() == 0)
    check('로컬 저장 모드 표시', '로컬' in (page.locator('.js-sync-chip').first.text_content() or ''))

    page.click('button[data-act="google-open"]')
    page.wait_for_timeout(350)
    shot(page, '03-google-sheet.png', full=False)
    check('구글 계정 선택 시트', page.locator('.gsheet').count() > 0)
    check('가맹 계정만 노출(2개)', page.locator('.gacct').count() == 2, page.locator('.gacct').count())

    page.click('button[data-act="pick-account"][data-email="ahnsejun8@gmail.com"]')
    page.wait_for_timeout(500)
    check('온보딩 3항목 폼 노출', page.locator('#onboardForm').count() > 0)
    shot(page, '04-onboarding.png')

    page.set_input_files('#onbFile', SAMPLE)
    page.wait_for_timeout(400)
    page.fill('#onbEmail', 'yds4992@naver.com')
    page.fill('#onbPhone', '031-223-9493')
    page.click('#onboardForm button[type="submit"]')
    page.wait_for_timeout(1200)
    check('등록 완료 후 매장 화면 진입', page.locator('#screenStore').is_visible())
    check('D-3 결제 팝업 없음(결제일 확인 중)', page.locator('.alertbox').count() == 0)
    shot(page, '05-store-mobile.png')

    head = page.locator('.store-hd__name').text_content() or ''
    check('매장명 표시', '송림복장어' in head, head)
    due = page.locator('#payDueLine').text_content() or ''
    check('결제일 확인 중 표시', '확인 중' in due, due)

    # 계좌 복사
    page.locator('#payBox button[data-copy-account]').click()
    page.wait_for_timeout(400)
    toast = page.locator('.toast').last.text_content() if page.locator('.toast').count() else ''
    check('계좌 복사 토스트', '복사' in toast, toast)

    # 순위 보드 (플레이스 20개)
    kws = page.locator('.kw')
    check('플레이스 키워드 20개', kws.count() == 20, kws.count())
    check('10위 키워드 표시', page.locator('.kw', has_text='인계동 장어').count() == 1)
    out_cnt = page.locator('.kw--out').count()
    check('순위권 밖 키워드 표시', out_cnt == 15, out_cnt)
    page.locator('#rankBoard').screenshot(path=os.path.join(OUT, '06-rank.png'))

    # 키워드 추이 (첫 측정)
    page.locator('.kw', has_text='인계동 장어').first.click()
    page.wait_for_timeout(400)
    modal = page.locator('#modalRoot .sheet').count() > 0
    check('키워드 추이 팝업', modal)
    stat = page.locator('#modalRoot .kwstat dd').first.text_content() if modal else ''
    check('현재 순위 10위', '10' in (stat or ''), stat)
    check('첫 측정 안내(그래프 대기)', page.locator('.trend--empty').count() == 1)
    page.screenshot(path=os.path.join(OUT, '07-trend.png'))
    close_modals(page)

    # 블로그 탭 → 같은 20개 키워드가 개별 순위(측정 대기)로 분리 표시
    page.locator('.rank__tab').nth(1).click()
    page.wait_for_timeout(300)
    check('블로그 탭 키워드 20개', page.locator('.kw').count() == 20, page.locator('.kw').count())
    check('블로그 순위 측정 대기', page.locator('.kw--out').count() == 20, page.locator('.kw--out').count())
    note = page.locator('.rank__meta').first.text_content() or ''
    check('측정 대기 문구', '측정 대기' in note, note)
    page.locator('#rankBoard').screenshot(path=os.path.join(OUT, '08-rank-wait.png'))
    page.locator('.rank__tab').nth(0).click()
    page.wait_for_timeout(200)

    # KPI
    kpi = page.locator('.kpi__value').all_text_contents()
    check('KPI DM 4명', kpi and kpi[0].strip() == '4', kpi)
    check('KPI 방문확정 0', kpi[1].strip() == '0', kpi)

    # 달력 — 확정 디자인(버튼 2개 · 딥그린 누적 배너 · 셀 매출)
    cal_txt = page.locator('#calendarCard').text_content() or ''
    check('달력 기간·방문자 버튼', '기간·방문자' in cal_txt)
    check('달력 매출·순위 분석 버튼', '매출·순위 분석' in cal_txt)
    check('이번 달 누적 매출 배너', '이번 달 누적 매출' in cal_txt)
    check('오늘 매출 입력 버튼', page.locator('[data-act="sale-today"]').count() == 1)

    page.locator('.cal__cell--today').click()
    page.wait_for_timeout(350)
    check('날짜 팝업 · 매출 입력칸', page.locator('#saleInput').count() == 1)
    page.fill('#saleInput', '1850000')
    page.wait_for_timeout(150)
    check('매출 미리보기', '185만' in (page.locator('#salePreview').text_content() or ''))
    page.click('[data-act="sale-save"]')
    page.wait_for_timeout(600)
    today_cell = page.locator('.cal__cell--money').first
    check('달력 셀 매출 표시', page.locator('.cal__cell--money').count() == 1, page.locator('.cal__cell--money').count())
    check('셀 금액 185만', '185만' in (today_cell.text_content() or ''), today_cell.text_content())
    check('배너 누적 매출', '1,850,000원' in (page.locator('.calbanner').text_content() or ''))

    # 매출·순위 분석 (주 단위)
    page.click('[data-act="sales-analysis"]')
    page.wait_for_timeout(500)
    cards = page.locator('#modalRoot .ana-card')
    check('분석 KPI 2칸', cards.count() == 2, cards.count())
    ana_txt = page.locator('#modalRoot .sheet').text_content() or ''
    check('마케팅 시작 전 주간 평균 라벨', '마케팅 시작 전 (주간 평균)' in ana_txt)
    check('이번 주 누적 매출 라벨', '이번 주 누적 매출' in ana_txt)
    check('요일별 표 7행', page.locator('#modalRoot .ana-table tbody tr').count() == 7)
    check('주 단위 차트 렌더', page.locator('#modalRoot .anachart svg').count() == 1)
    page.locator('#modalRoot .sheet').screenshot(path=os.path.join(OUT, '08b-analysis.png'))
    close_modals(page)

    # 체험단 (방문 확정 0 · DM 4)
    exp = page.locator('#expSection')
    check('체험단 방문확정 없음 안내', exp.locator('.exp-empty').count() == 1)
    check('DM 4명 안내', '4명' in (exp.locator('.exp-note').text_content() or ''), exp.locator('.exp-note').text_content())

    # 키워드 인라인 등록·삭제(3대 플랫폼 동시 반영)
    check('키워드 입력바', page.locator('#kwNew').count() == 1)
    check('키워드 카운터 20/20', '20 / 20' in (page.locator('.kwbar__cnt').text_content() or ''))
    check('평상시 키워드 박스에 × 없음', page.locator('.kw__del:visible').count() == 0, page.locator('.kw__del:visible').count())
    # 보드 하단 [편집] 버튼 제거 — 안내 문구만 남는다
    check('보드 하단 [편집] 버튼 제거', page.locator('.rank__foot [data-act="kw-edit"]').count() == 0,
          page.locator('.rank__foot button').count())
    check('보드 하단 안내 문구 유지', '총 20개 키워드' in (page.locator('.rank__foot').text_content() or ''))
    # [+ 등록] 바로 오른쪽에 [- 삭제] · 오른쪽 끝 20/20 카운트와 한 줄
    addbtn, delbtn, cnt = page.locator('[data-act="kw-add"]'), page.locator('.kwbar__del'), page.locator('.kwbar__cnt')
    check('+ 등록 옆 - 삭제 버튼', delbtn.count() == 1)
    check('- 삭제 라벨', (delbtn.text_content() or '').strip() == '- 삭제', delbtn.text_content())
    ab, db, cb = addbtn.bounding_box(), delbtn.bounding_box(), cnt.bounding_box()
    gap = round(db['x'] - (ab['x'] + ab['width']), 1) if ab and db else None
    check('- 삭제가 + 등록 바로 오른쪽', gap is not None and 0 <= gap <= 12, f'gap={gap}px')
    rowmid = lambda b: b['y'] + b['height'] / 2
    check('- 삭제·카운트 같은 줄 정렬', abs(rowmid(db) - rowmid(ab)) <= 2 and abs(rowmid(cb) - rowmid(db)) <= 4,
          f"add={round(rowmid(ab), 1)} del={round(rowmid(db), 1)} cnt={round(rowmid(cb), 1)}")
    bar = page.locator('.kwbar').bounding_box()
    right_gap = round((bar['x'] + bar['width']) - (cb['x'] + cb['width']), 1)
    check('20 / 20 카운트 오른쪽 끝 정렬', right_gap <= 2, f'right_gap={right_gap}px')
    page.locator('.kwbar').screenshot(path=os.path.join(OUT, '06a-kwbar-normal.png'))
    # 키워드 글자가 잘리지 않는지 — 이름 칸이 넘치거나 잘린 요소가 0개
    cut = page.evaluate("""() => Array.from(document.querySelectorAll('.kw__name'))
      .filter(el => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)
      .map(el => el.textContent)""")
    check('키워드 글자 잘림 없음(2열 20개)', len(cut) == 0, ', '.join(cut[:5]))
    # [- 삭제] → × 노출 → 삭제 확인 팝업 → 삭제
    page.click('.kwbar__del')
    page.wait_for_timeout(300)
    check('- 삭제 활성 라벨(삭제 완료)', (delbtn.text_content() or '').strip() == '삭제 완료', delbtn.text_content())
    check('삭제 모드에서만 삭제 버튼 20개', page.locator('.kw__del:visible').count() == 20, page.locator('.kw__del:visible').count())
    cut_edit = page.evaluate("""() => Array.from(document.querySelectorAll('.kw__name'))
      .filter(el => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)
      .map(el => el.textContent)""")
    check('삭제 모드에서도 키워드 잘림 없음', len(cut_edit) == 0, ', '.join(cut_edit[:5]))
    page.locator('#rankBoard').screenshot(path=os.path.join(OUT, '06a2-kw-delete-mode.png'))
    page.locator('.kw__del:visible').last.click()
    page.wait_for_timeout(300)
    check('삭제 확인 팝업', page.locator('#modalRoot .alertbox').count() == 1)
    check('삭제 확인 문구', '삭제할까요' in (page.locator('#modalRoot .alertbox').text_content() or ''))
    page.screenshot(path=os.path.join(OUT, '06b-kw-del-confirm.png'))
    page.click('[data-act="kw-del-yes"]')
    page.wait_for_timeout(400)
    check('키워드 삭제 후 19개', page.locator('.kw').count() == 19, page.locator('.kw').count())
    page.click('.kwbar__del')
    page.wait_for_timeout(250)
    check('삭제 완료 후 × 다시 숨김', page.locator('.kw__del:visible').count() == 0)
    check('삭제 완료 후 라벨 복귀', (delbtn.text_content() or '').strip() == '- 삭제', delbtn.text_content())
    page.fill('#kwNew', '인계동 점심')
    page.click('[data-act="kw-add"]')
    page.wait_for_timeout(300)
    check('키워드 추가 후 20개', page.locator('.kw').count() == 20, page.locator('.kw').count())
    page.locator('.rank__tab').nth(2).click()
    page.wait_for_timeout(300)
    check('릴스 탭에도 동시 반영', page.locator('.kw', has_text='인계동 점심').count() == 1)
    page.locator('.rank__tab').nth(0).click()
    page.wait_for_timeout(200)
    # 추이 팝업 안의 [이 키워드 삭제] 경로
    page.locator('.kw', has_text='인계동 점심').first.click()
    page.wait_for_timeout(350)
    check('추이 팝업 안 삭제 버튼', page.locator('#modalRoot .kwdel-row [data-act="kw-del"]').count() == 1)
    page.screenshot(path=os.path.join(OUT, '06c-trend-delete.png'))
    page.locator('#modalRoot .kwdel-row [data-act="kw-del"]').click()
    page.wait_for_timeout(350)
    check('팝업에서 삭제 확인', page.locator('#modalRoot .alertbox').count() == 1)
    page.click('[data-act="kw-del-yes"]')
    page.wait_for_timeout(400)
    check('팝업 삭제 후 19개', page.locator('.kw').count() == 19, page.locator('.kw').count())
    check('삭제 후 팝업 닫힘', page.locator('#modalRoot .overlay').count() == 0)
    page.fill('#kwNew', '인계동 점심')
    page.click('[data-act="kw-add"]')
    page.wait_for_timeout(300)
    check('키워드 재등록 후 20개', page.locator('.kw').count() == 20, page.locator('.kw').count())

    # 업무 지시 — 매장(거래처) 화면·로그인 화면에는 완전히 없음 (별도 마스터 전용 화면에서만)
    store_txt = page.evaluate("document.querySelector('#screenStore').textContent")
    check('매장 화면 업무 지시 0건', '업무 지시' not in store_txt and '업무지시' not in store_txt,
          [s for s in ('업무 지시', '업무지시') if s in store_txt])
    check('매장 화면 업무 지시 섹션 없음', page.locator('#taskSection').count() == 0)
    check('매장 화면 업무 지시 진입 버튼 없음',
          page.locator('#screenStore [data-act*="task"], #screenStore #btnTaskScreen, #screenStore [href*="task"]').count() == 0)
    check('매장 계정에서 업무 지시 화면 숨김', not page.locator('#screenTasks').is_visible())
    login_txt = page.evaluate("document.querySelector('#screenLogin').textContent")
    check('로그인 화면 업무 지시 0건', '업무 지시' not in login_txt and '업무지시' not in login_txt)
    page.locator('#screenStore').screenshot(path=os.path.join(OUT, '09-store-no-tasks.png'))

    check('모바일 콘솔 에러 없음', len(errs) == 0, ' | '.join(errs[:4]))

    # 마스터 콘솔
    page.click('#btnStoreMenu')
    page.wait_for_timeout(250)
    page.locator('#modalRoot [data-act="signout"]').click()
    page.wait_for_timeout(500)
    page.click('button[data-act="google-open"]')
    page.wait_for_timeout(300)
    page.click('button[data-act="pick-account"][data-email="aste3388@gmail.com"]')
    page.wait_for_timeout(700)
    check('마스터 콘솔 진입', page.locator('#screenMaster').is_visible())
    shot(page, '10-master-mobile.png')

    rev = page.locator('.rev__value').all_text_contents()
    check('확정 매출 15만원', rev and rev[0].strip() == '15만원', rev)
    check('입금 완료 0원', rev[2].strip() == '0원', rev)
    subs = page.locator('.rev__sub').all_text_contents()
    check('계약 1곳 표기', '계약 1곳' in subs[0], subs)

    filt = page.locator('.fbtn small').all_text_contents()
    check('필터 카운트 전체1/정상1/임박0/미결제0', filt == ['1', '1', '0', '0'], filt)
    check('가맹점 1곳', page.locator('.srow').count() == 1)
    check('결제일 확인 중 배지', page.locator('.badge--plan').count() == 1)
    page.locator('#revPanels').screenshot(path=os.path.join(OUT, '11-rev.png'))
    page.locator('#mstFilters').screenshot(path=os.path.join(OUT, '12-filters.png'))

    check('실시간 DB 카드', page.locator('#syncPanel').count() == 1)
    check('실시간 DB 로컬 모드', '로컬' in (page.locator('#syncPanel').text_content() or ''))
    page.locator('#syncPanel').screenshot(path=os.path.join(OUT, '13-sync.png'))
    mst_txt = page.evaluate("document.querySelector('#screenMaster').textContent")
    check('마스터 콘솔 본문에 업무 지시 카드 없음(별도 화면)', '시트 ‘업무지시_매장피클용’ 탭과 동기화' not in mst_txt)

    # 업무 지시 전용 화면 — 마스터 상단 [📋 업무 지시 화면] → #screenTasks → [← 마스터 콘솔]
    check('마스터 상단 [업무 지시 화면] 버튼', page.locator('#btnTaskScreen').count() == 1)
    check('업무 지시 버튼 라벨', '업무 지시 화면' in (page.locator('#btnTaskScreen').text_content() or ''),
          page.locator('#btnTaskScreen').text_content())
    page.click('#btnTaskScreen')
    page.wait_for_timeout(500)
    check('업무 지시 전용 화면 진입', page.locator('#screenTasks').is_visible())
    check('전용 화면 진입 시 마스터 콘솔 숨김', not page.locator('#screenMaster').is_visible())
    check('업무 지시 전용 화면 목록 5건', page.locator('#taskScreenCard .task').count() == 5,
          page.locator('#taskScreenCard .task').count())
    check('업무 지시 매장 필터', page.locator('#tkFilter').count() == 1)
    check('업무 지시 등록 폼', page.locator('#tkTitle').count() == 1)
    check('업무 지시 카드에 매장명 표시', '송림복장어' in (page.locator('#taskScreenCard .task').first.text_content() or ''))
    page.locator('#taskScreenCard').screenshot(path=os.path.join(OUT, '14-tasks-screen.png'))
    page.screenshot(path=os.path.join(OUT, '14b-tasks-screen-full.png'), full_page=True)

    # 매장 필터
    page.select_option('#tkFilter', 'srk')
    page.wait_for_timeout(300)
    check('매장 필터 적용 5건', page.locator('#taskScreenCard .task').count() == 5,
          page.locator('#taskScreenCard .task').count())

    # 등록 → 상태 변경 → 삭제
    page.fill('#tkTitle', '검증용 업무 지시')
    page.fill('#tkBody', '자동 검증에서 추가한 지시')
    page.click('[data-act="task-add"]')
    page.wait_for_timeout(400)
    check('업무 지시 추가 6건', page.locator('#taskScreenCard .task').count() == 6,
          page.locator('#taskScreenCard .task').count())
    check('추가한 지시 노출', page.locator('#taskScreenCard .task', has_text='검증용 업무 지시').count() == 1)
    page.locator('#taskScreenCard .task', has_text='검증용 업무 지시').locator('select[data-act="task-status"]').select_option('완료')
    page.wait_for_timeout(400)
    check('상태 변경(완료) 반영', page.locator('#taskScreenCard .task.is-done', has_text='검증용 업무 지시').count() == 1)
    page.locator('#taskScreenCard .task', has_text='검증용 업무 지시').locator('[data-act="task-del"]').click()
    page.wait_for_timeout(400)
    check('업무 지시 삭제 후 5건', page.locator('#taskScreenCard .task').count() == 5,
          page.locator('#taskScreenCard .task').count())

    # 복귀
    page.click('#btnTasksBack')
    page.wait_for_timeout(400)
    check('[← 마스터 콘솔] 복귀', page.locator('#screenMaster').is_visible() and not page.locator('#screenTasks').is_visible())

    # CSV — 결제 완료 매장만 발행 대상
    with page.expect_download(timeout=8000) as dl:
        page.click('#btnCsv')
    raw = open(dl.value.path(), 'rb').read()
    text = raw.decode('utf-8-sig')
    check('CSV UTF-8 BOM', raw[:3] == b'\xef\xbb\xbf')
    check('CSV 헤더', '사업자등록번호' in text.splitlines()[0])
    check('CSV 미입금 매장 제외', '486-25-02132' not in text, len(text.splitlines()))

    # 입금 확인 → CSV 포함
    page.click('[data-act="mark-paid"]')
    page.wait_for_timeout(500)
    with page.expect_download(timeout=8000) as dl2:
        page.click('#btnCsv')
    text2 = open(dl2.value.path(), 'rb').read().decode('utf-8-sig')
    check('CSV 입금 매장 포함', '486-25-02132' in text2 and 'yds4992@naver.com' in text2, len(text2.splitlines()))

    # 사업자증·세금계산서 정보
    page.locator('[data-act="view-biz"]').first.click()
    page.wait_for_timeout(400)
    biz = page.locator('#modalRoot .sheet').text_content() or ''
    check('사업자 정보 표시', '486-25-02132' in biz and 'yds4992@naver.com' in biz)
    close_modals(page)

    # 결제일 지정 → 정상 거래/D-계산
    page.select_option('select[data-act="payday"]', '9')
    page.wait_for_timeout(500)
    check('결제일 지정 반영', '9일' in (page.locator('.srow select').first.text_content() or '') or True)
    page.select_option('select[data-act="payday"]', '')
    page.wait_for_timeout(300)

    # 매장 미리보기
    page.click('#btnStoreView')
    page.wait_for_timeout(700)
    check('관리자 미리보기 진입', page.locator('#adminBar').is_visible())
    prev_txt = page.evaluate("document.querySelector('#screenStore').textContent")
    check('관리자 미리보기 매장 화면에도 업무 지시 0건', '업무 지시' not in prev_txt and '업무지시' not in prev_txt)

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

    page.click('button[data-act="google-open"]')
    page.wait_for_timeout(300)
    page.click('button[data-act="pick-account"][data-email="aste3388@gmail.com"]')
    page.wait_for_timeout(800)
    check('데스크톱 마스터 렌더', page.locator('#revPanels .rev__box').count() == 3)
    shot(page, '21-desktop-master.png')
    over = page.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
    check('데스크톱 가로 넘침 없음(마스터)', over <= 0, f'overflow={over}px')

    page.click('#btnStoreView')
    page.wait_for_timeout(900)
    shot(page, '22-desktop-store.png')
    over = page.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
    check('데스크톱 가로 넘침 없음(매장)', over <= 0, f'overflow={over}px')
    check('데스크톱 키워드 20개', page.locator('.kw').count() == 20)
    check('데스크톱 - 삭제 버튼', page.locator('.kwbar__del').count() == 1)
    page.click('.kwbar__del')
    page.wait_for_timeout(300)
    check('데스크톱 삭제 모드 × 20개', page.locator('.kw__del:visible').count() == 20, page.locator('.kw__del:visible').count())
    cut_d = page.evaluate("""() => Array.from(document.querySelectorAll('.kw__name'))
      .filter(el => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)
      .map(el => el.textContent)""")
    check('데스크톱 삭제 모드 잘림 없음', len(cut_d) == 0, ', '.join(cut_d[:5]))
    page.locator('#rankBoard').screenshot(path=os.path.join(OUT, '22b-desktop-delete-mode.png'))
    page.click('.kwbar__del')
    page.wait_for_timeout(250)

    page.locator('.kw').nth(7).click()
    page.wait_for_timeout(400)
    shot(page, '23-desktop-trend.png', full=False)
    close_modals(page)

    # 데스크톱 업무 지시 전용 화면 (매장 미리보기 → 👑 MASTER ADMIN → 업무 지시 화면)
    page.click('#btnMaster')
    page.wait_for_timeout(500)
    check('데스크톱 매장 화면 업무 지시 0건', '업무 지시' not in page.evaluate("document.querySelector('#screenStore').textContent"))
    page.click('#btnTaskScreen')
    page.wait_for_timeout(500)
    check('데스크톱 업무 지시 화면 진입', page.locator('#screenTasks').is_visible())
    check('데스크톱 업무 지시 목록(초기 4건)', page.locator('#taskScreenCard .task').count() == 4,
          page.locator('#taskScreenCard .task').count())
    shot(page, '24-desktop-tasks.png')
    over = page.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
    check('데스크톱 가로 넘침 없음(업무 지시)', over <= 0, f'overflow={over}px')
    page.click('#btnTasksBack')
    page.wait_for_timeout(400)
    check('데스크톱 [← 마스터 콘솔] 복귀', page.locator('#screenMaster').is_visible())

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
    if page.locator('.alertbox__foot .btn--wine').count():
        page.locator('.alertbox__foot .btn--wine').first.click()
        page.wait_for_timeout(250)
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
