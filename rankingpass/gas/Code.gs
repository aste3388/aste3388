/**
 * ============================================================================
 *  랭킹패스 (RANKING PASS) — Google Apps Script 실시간 DB 백엔드
 *  ---------------------------------------------------------------------------
 *  화면 : https://aste3388.github.io/aste3388/rankingpass/
 *  시트 : 랭킹패스_실시간_DB  (탭 9개)
 *
 *   1) 가맹점_마스터          : 매장·계약·결제일·입금·계산서·마케팅 기준
 *   2) 키워드_순위            : 측정일별 키워드 순위(플레이스·블로그·릴스)
 *   3) 체험단_현황            : DM·답장·조율·방문·후기 (방문 확정 전은 앱 리스트에 안 보임)
 *   4) 일일매출               : 날짜별 매출 (디자인 확정 후 화면에서 입력)
 *   5) 공지_배너              : 공지사항 · 상단 배너 2종
 *   6) 업무지시_매장피클용    : 점주 담당자(피클)가 읽고 처리·회신하는 지시사항
 *   7) 온보딩_등록            : 사업자등록증·세금계산서 이메일·연락처
 *   8) 설정_안내              : 입력 규칙·운영 기준
 *   9) 로그                   : 쓰기 이력(누가·언제·무엇)
 *
 *  설치
 *   1. script.google.com → 새 프로젝트 → 이 파일 전체 붙여넣기
 *   2. CONFIG 의 SHEET_ID · ADMIN_KEY 채우기
 *   3. setup() 한 번 실행 → 탭·헤더 준비(권한 승인)
 *   4. [배포] → 새 배포 → 유형: 웹 앱 / 실행: 나 / 액세스: 모든 사용자
 *   5. 배포 URL(.../exec)을 랭킹패스 마스터 콘솔 [실시간 DB] 칸에 붙여넣기
 *
 *  보안
 *   - 마스터 쓰기(saveMaster·saveRanks·saveExps·seed)는 ADMIN_KEY 필요
 *   - snapshot(마스터 읽기)은 ADMIN_KEY 또는 마스터 Google 계정(aste3388@gmail.com) 이메일이면 통과
 *     → 새 브라우저·인앱 브라우저에서도 관리자 키 입력 없이 실시간 DB 연결
 *   - 점주 쓰기(saveOnboard·saveSale·saveStoreMeta·replyTask)는
 *     가맹점_마스터에 등록된 그 이메일 범위로만 허용
 *   - ADMIN_KEY 는 코드가 아니라 스크립트 속성 또는 아래 CONFIG 에만 둡니다.
 * ============================================================================
 */

var CONFIG = {
  SHEET_ID: '',                       // 비우면 이 스크립트가 붙은 스프레드시트
  ADMIN_KEY: '',                      // 마스터 콘솔과 같은 값 (길게, 노출 금지)
  SITE_URL: 'https://aste3388.github.io/aste3388/rankingpass/',
  ROOT_FOLDER: '랭킹패스 보관함',      // 사업자등록증 보관 폴더
  TZ: 'Asia/Seoul',
  VERSION: '1.0'
};

var SHEETS = {
  stores: {
    name: '가맹점_마스터',
    head: ['매장ID', '상호명', '표시명', '지역', '업종', '대표자', '로그인Google계정', '매장연락처',
           '사업자등록번호', '세금계산서이메일', '월이용료', '계약금', '계약일', '결제일',
           '입금확인', '계산서발행', '실입금액', '차액(과부족)', '차월이월금', '차월청구예정', '비고',
           '시작전주간평균매출']
  },
  ranks: {
    name: '키워드_순위',
    head: ['측정일', '매장ID', '플랫폼', '구분', '키워드', '순위', '전일대비', '측정메모', '측정자']
  },
  keywords: {
    name: '키워드설정',
    head: ['매장ID', '플랫폼', '구분', '순번', '키워드', '사용', '수정자', '수정시각']
  },
  exps: {
    name: '체험단_현황',
    head: ['ID', '매장ID', '채널', '계정', '닉네임', '성함', '인원', '연락처', '제공내역',
           'DM발송일', '답장일', '조율일', '방문일', '후기일', '후기URL', '별점', '상태',
           '좋았던점', '부족한점', '주의점', '팔로워', '평균조회', '진성비율']
  },
  sales: {
    name: '일일매출',
    head: ['날짜', '매장ID', '매출(원)', '메모', '입력자', '입력시각']
  },
  notices: {
    name: '공지_배너',
    head: ['구분', '키', '제목', '내용', '이미지', '모바일이미지', '링크', '버튼문구', '날짜', '필독', '부제', '최근수정']
  },
  tasks: {
    name: '업무지시_매장피클용',
    head: ['지시ID', '등록일', '대상매장', '담당피클', '업무구분', '지시제목', '지시내용',
           '입력·처리규칙', '시작일', '마감일', '상태', '회신·메모', '최종수정']
  },
  onboard: {
    name: '온보딩_등록',
    head: ['이메일', '매장ID', '사업자등록증파일', '파일URL', '세금계산서이메일', '연락처', '등록일']
  },
  guide: {
    name: '설정_안내',
    head: ['항목', '값', '설명']
  },
  log: {
    name: '로그',
    head: ['시각', '작업', '대상', '상세', '출처']
  }
};

/* ------------------------------------------------------------------ 엔트리 */

function doGet(e) {
  return out({ ok: true, service: 'rankingpass', version: CONFIG.VERSION, ts: nowIso() });
}

function doPost(e) {
  var body = {};
  try {
    if (e && e.postData && e.postData.contents) body = JSON.parse(e.postData.contents);
    else body = (e && e.parameter) || {};
  } catch (err) {
    return out({ ok: false, message: '요청 형식을 읽을 수 없습니다.' });
  }
  var action = String(body.action || '');
  try {
    switch (action) {
      case 'ping': return out({ ok: true, data: { version: CONFIG.VERSION, ts: nowIso() } });
      case 'publicData': return out({ ok: true, data: publicData() });
      case 'login': return out({ ok: true, data: { store: findStoreByEmail(body.email) } });
      case 'storeData': return out({ ok: true, data: storeData(body.email) });
      case 'snapshot': if (String(body.email || '').trim().toLowerCase() !== 'aste3388@gmail.com') requireKey(body.key); return out({ ok: true, data: snapshot() });
      case 'saveMaster': requireKey(body.key); return out({ ok: true, data: saveMaster(body) });
      case 'saveRanks': requireKey(body.key); return out({ ok: true, data: saveRanks(body.rows || []) });
      case 'saveExps': requireKey(body.key); return out({ ok: true, data: saveExps(body.rows || []) });
      case 'seed': requireKey(body.key); return out({ ok: true, data: setup() });
      case 'saveOnboard': return out({ ok: true, data: saveOnboard(body) });
      case 'saveSale': return out({ ok: true, data: saveSale(body) });
      case 'saveStoreMeta': return out({ ok: true, data: saveStoreMeta(body) });
      case 'replyTask': return out({ ok: true, data: replyTask(body) });
      case 'saveKeywords': return out({ ok: true, data: saveKeywords(body) });
      default: return out({ ok: false, message: '알 수 없는 요청: ' + action });
    }
  } catch (err) {
    return out({ ok: false, message: String(err && err.message ? err.message : err) });
  }
}

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function nowIso() {
  return Utilities.formatDate(new Date(), CONFIG.TZ, 'yyyy-MM-dd HH:mm:ss');
}

function requireKey(key) {
  if (!CONFIG.ADMIN_KEY) throw new Error('ADMIN_KEY 가 설정되지 않았습니다.');
  if (String(key || '') !== String(CONFIG.ADMIN_KEY)) throw new Error('관리자 키가 일치하지 않습니다.');
}

/* ------------------------------------------------------------------ 시트 */

function ss() {
  if (CONFIG.SHEET_ID) return SpreadsheetApp.openById(CONFIG.SHEET_ID);
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (!active) throw new Error('SHEET_ID 를 지정해 주세요.');
  return active;
}

function sheetOf(key) {
  var def = SHEETS[key];
  var book = ss();
  var sh = book.getSheetByName(def.name);
  if (!sh) {
    sh = book.insertSheet(def.name);
    sh.getRange(1, 1, 1, def.head.length).setValues([def.head]);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, def.head.length).setFontWeight('bold').setBackground('#123124').setFontColor('#F6E7BE');
  }
  return sh;
}

function readRows(key) {
  var sh = sheetOf(key);
  var last = sh.getLastRow();
  if (last < 2) return [];
  var width = SHEETS[key].head.length;
  var values = sh.getRange(2, 1, last - 1, width).getValues();
  var head = SHEETS[key].head;
  var rows = [];
  for (var i = 0; i < values.length; i++) {
    var r = values[i];
    var empty = true;
    var obj = {};
    for (var c = 0; c < head.length; c++) {
      var v = r[c];
      if (v !== '' && v !== null) empty = false;
      obj[head[c]] = v;
    }
    if (!empty) { obj.__row = i + 2; rows.push(obj); }
  }
  return rows;
}

function writeRows(key, rows) {
  var sh = sheetOf(key);
  var head = SHEETS[key].head;
  sh.getRange(2, 1, Math.max(1, sh.getMaxRows() - 1), head.length).clearContent();
  if (!rows || !rows.length) return 0;
  var values = rows.map(function (r) {
    return head.map(function (h) { return r[h] === undefined || r[h] === null ? '' : r[h]; });
  });
  sh.getRange(2, 1, values.length, head.length).setValues(values);
  return values.length;
}

function upsertRow(key, matchHead, matchValue, row) {
  var sh = sheetOf(key);
  var head = SHEETS[key].head;
  var rows = readRows(key);
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][matchHead]) === String(matchValue)) {
      var before = rows[i];
      var merged = {};
      head.forEach(function (h) { merged[h] = before[h]; });
      head.forEach(function (h) { if (row[h] !== undefined) merged[h] = row[h]; });
      sh.getRange(before.__row, 1, 1, head.length).setValues([head.map(function (h) { return merged[h] === undefined ? '' : merged[h]; })]);
      return { updated: true, row: before.__row };
    }
  }
  sh.appendRow(head.map(function (h) { return row[h] === undefined || row[h] === null ? '' : row[h]; }));
  return { updated: false, row: sh.getLastRow() };
}

/* ------------------------------------------------------------------ 세팅 */

function setup() {
  var book = ss();
  Object.keys(SHEETS).forEach(function (k) { sheetOf(k); });
  var guide = sheetOf('guide');
  if (guide.getLastRow() < 2) {
    var rows = [
      ['서비스', '랭킹패스 실시간 DB', '아성투에버 · 유한회사 아성투에버'],
      ['기준 버전', CONFIG.VERSION, '가맹점_마스터 · 키워드_순위 · 체험단_현황 · 일일매출 · 공지_배너 · 업무지시_매장피클용'],
      ['순위 입력 규칙', '75위 밖은 "75위권 밖"', '추정값·임의 숫자를 넣지 않습니다. 측정하지 않은 날은 행을 만들지 않습니다(앱은 집계 대기로 표시).'],
      ['플랫폼 값', 'place / blog / insta', '네이버 플레이스 / 네이버 블로그 / 인스타그램 릴스'],
      ['구분 값', 'main / sub', '대표 메인 키워드 / 서브 키워드'],
      ['체험단 상태 값', 'DM발송 / 답장 / 조율 / 방문확정 / 방문완료 / 후기완료', '방문확정 이전 단계는 앱 리스트에 표시되지 않습니다.'],
      ['일일매출', '원 단위 숫자만', '날짜는 YYYY-MM-DD. 매출 입력 UI는 디자인 확정 후 오픈합니다.'],
      ['업무지시 상태 값', '대기 / 진행중 / 완료 / 보류', '점주 담당(피클)은 상태·회신만 수정할 수 있습니다.'],
      ['결제일', '1~28 또는 빈칸', '빈칸이면 앱에 "확인 중"으로 표시되고 결제 경고가 뜨지 않습니다.'],
      ['키워드설정', '플랫폼 · 구분 · 순번 · 사용', '앱에서 키워드를 추가·삭제하면 3대 플랫폼에 동시 반영되고, 업무지시에 변경 안내가 등록됩니다.'],
      ['관리자 키', 'Apps Script CONFIG.ADMIN_KEY', '마스터 콘솔 [실시간 DB] 칸에 같은 값을 넣습니다.']
    ];
    guide.getRange(2, 1, rows.length, 3).setValues(rows);
  }
  logRow('setup', '-', '탭·헤더 준비', 'script');
  return { tabs: Object.keys(SHEETS).map(function (k) { return SHEETS[k].name; }), sheetId: book.getId(), url: book.getUrl() };
}

/* ------------------------------------------------------------------ 매핑 */

function findStoreByEmail(email) {
  var mail = String(email || '').toLowerCase();
  if (!mail) return null;
  var rows = readRows('stores');
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i]['로그인Google계정'] || '').toLowerCase() === mail) return mapStore(rows[i]);
  }
  return null;
}

function mapStore(r) {
  var pay = r['결제일'];
  return {
    id: String(r['매장ID'] || ''),
    name: String(r['상호명'] || ''),
    shortName: String(r['표시명'] || r['상호명'] || ''),
    region: String(r['지역'] || ''),
    category: String(r['업종'] || ''),
    owner: String(r['대표자'] || ''),
    ceo: String(r['대표자'] || ''),
    email: String(r['로그인Google계정'] || ''),
    phone: String(r['매장연락처'] || ''),
    bizNo: String(r['사업자등록번호'] || ''),
    taxEmail: String(r['세금계산서이메일'] || ''),
    fee: Number(r['월이용료'] || 0),
    contractFee: Number(r['계약금'] || 0),
    contractDate: dateStr(r['계약일']),
    payDay: pay === '' || pay === null ? null : Number(pay),
    paid: truthy(r['입금확인']),
    taxIssued: truthy(r['계산서발행']),
    joined: dateStr(r['가입일'] || r['계약일']),
    mktgStart: dateStr(r['마케팅시작일']),
    beforeAvg: Number(r['시작전일평균매출'] || 0),
    beforeWeek: Number(r['시작전주간평균매출'] || 0),
    active: r['활성'] === undefined || r['활성'] === '' ? true : truthy(r['활성']),
    memo: String(r['비고'] || ''), paidAmount: num(r['실입금액']), gap: num(r['차액(과부족)']), carry: num(r['차월이월금']), nextBill: num(r['차월청구예정'])
  };
}

function storeById(id) {
  var rows = readRows('stores');
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i]['매장ID']) === String(id)) return mapStore(rows[i]);
  }
  return null;
}

/** 점주(자기 이메일) 또는 마스터 콘솔(ADMIN_KEY + storeId) 모두 허용 */
function resolveActor(body) {
  var email = String(body.email || '').toLowerCase();
  var store = findStoreByEmail(email);
  if (store) return { store: store, email: email, admin: false };
  if (body.key && CONFIG.ADMIN_KEY && String(body.key) === String(CONFIG.ADMIN_KEY)) {
    var byId = storeById(body.storeId);
    if (byId) return { store: byId, email: 'master', admin: true };
  }
  return null;
}

function storeRow(s) {
  return {
    '매장ID': s.id, '상호명': s.name, '표시명': s.shortName || s.name, '지역': s.region || '',
    '업종': s.category || '', '대표자': s.owner || s.ceo || '', '로그인Google계정': s.email || '',
    '매장연락처': s.phone || '', '사업자등록번호': s.bizNo || '', '세금계산서이메일': s.taxEmail || '',
    '월이용료': Number(s.fee || 0), '계약금': Number(s.contractFee || 0),
    '계약일': s.contractDate || '', '결제일': s.payDay || '',
    '입금확인': s.paid ? 'TRUE' : 'FALSE', '계산서발행': s.taxIssued ? 'TRUE' : 'FALSE',
    '실입금액': s.paidAmount === undefined || s.paidAmount === null ? '' : s.paidAmount, '차액(과부족)': s.gap === undefined || s.gap === null ? '' : s.gap, '차월이월금': s.carry === undefined || s.carry === null ? '' : s.carry, '차월청구예정': s.nextBill === undefined || s.nextBill === null ? '' : s.nextBill,
    '시작전일평균매출': Number(s.beforeAvg || 0), '활성': 'TRUE', '비고': s.memo || '',
    '시작전주간평균매출': Number(s.beforeWeek || 0)
  };
}

function dateStr(v) {
  if (!v) return '';
  if (v instanceof Date) return Utilities.formatDate(v, CONFIG.TZ, 'yyyy-MM-dd');
  return String(v).slice(0, 10);
}
function truthy(v) {
  if (v === true) return true;
  var s = String(v || '').toUpperCase();
  return s === 'TRUE' || s === 'Y' || s === 'YES' || s === '1' || s === '완료';
}
function num(v) {
  var n = Number(String(v == null ? '' : v).replace(/[^0-9.\-]/g, ''));
  return isNaN(n) ? null : n;
}

/* ------------------------------------------------------------------ 읽기 */

function publicData() {
  var notices = [];
  var banners = { login: null, main: null };
  readRows('notices').forEach(function (r) {
    var kind = String(r['구분'] || '');
    if (kind === '공지') {
      notices.push({
        id: String(r['키'] || ''), tag: String(r['부제'] || '안내'), date: dateStr(r['날짜']),
        must: truthy(r['필독']), title: String(r['제목'] || ''), body: String(r['내용'] || '')
      });
    } else if (kind === '배너') {
      var slot = String(r['키'] || '');
      if (slot === 'login' || slot === 'main') {
        banners[slot] = {
          img: String(r['이미지'] || ''), imgSm: String(r['모바일이미지'] || r['이미지'] || ''),
          title: String(r['제목'] || ''), sub: String(r['부제'] || ''), cta: String(r['버튼문구'] || '바로가기 ↗'),
          link: String(r['링크'] || ''), updated: dateStr(r['최근수정'])
        };
      }
    }
  });
  notices.sort(function (a, b) { return a.date < b.date ? 1 : -1; });
  return { notices: notices, banners: banners };
}

function ranksFor(storeId) {
  var ranks = {}, trend = {};
  readRows('ranks').forEach(function (r) {
    if (String(r['매장ID'] || '') !== String(storeId)) return;
    var plat = String(r['플랫폼'] || 'place');
    var kind = String(r['구분'] || 'main') === 'sub' ? 'sub' : 'main';
    var kw = String(r['키워드'] || '');
    if (!kw) return;
    var d = dateStr(r['측정일']);
    var raw = r['순위'];
    var n = num(raw);
    var item = { kw: kw, rank: n, out: n === null ? String(raw || '측정 대기') : null, delta: num(r['전일대비']) };
    ranks[plat] = ranks[plat] || { main: [], sub: [], measuredAt: '', measuredBy: '', pending: false, note: '' };
    var bucket = ranks[plat][kind];
    var found = null;
    for (var i = 0; i < bucket.length; i++) if (bucket[i].kw === kw) { found = bucket[i]; break; }
    if (!found) { bucket.push(item); } else if (n !== null) { found.rank = n; found.out = null; found.delta = item.delta; }
    if (d && d > ranks[plat].measuredAt) ranks[plat].measuredAt = d;
    if (r['측정자']) ranks[plat].measuredBy = String(r['측정자']);
    if (n !== null) {
      trend[plat] = trend[plat] || {};
      trend[plat][kw] = trend[plat][kw] || [];
      if (d) trend[plat][kw].push({ d: d, rank: n });
    }
  });
  Object.keys(trend).forEach(function (p) {
    Object.keys(trend[p]).forEach(function (kw) {
      trend[p][kw].sort(function (a, b) { return a.d < b.d ? -1 : 1; });
    });
  });
  return { ranks: ranks, rankTrend: trend };
}

function expsFor(storeId) {
  var out = [];
  readRows('exps').forEach(function (r) {
    if (String(r['매장ID'] || '') !== String(storeId)) return;
    // 상태 칸이 비어 있어도 방문일이 있으면 '방문확정'으로 표시(수동 입력 없이 새 데이터 반영)
    out.push({
      id: String(r['ID'] || ''), storeId: storeId, ch: String(r['채널'] || 'blog'),
      account: String(r['계정'] || ''), nick: String(r['닉네임'] || ''), name: String(r['성함'] || ''),
      party: String(r['인원'] || ''), phone: String(r['연락처'] || ''), provide: String(r['제공내역'] || ''),
      dm: dateStr(r['DM발송일']), reply: dateStr(r['답장일']), coord: dateStr(r['조율일']),
      visit: dateStr(r['방문일']), review: dateStr(r['후기일']), url: String(r['후기URL'] || ''),
      rating: num(r['별점']), phase: phaseOf(r['상태'] || (r['방문일'] ? '방문확정' : '')),
      feedback: {
        good: String(r['좋았던점'] || ''), bad: String(r['부족한점'] || ''), warn: String(r['주의점'] || '')
      },
      followers: r['팔로워'] === '' ? null : String(r['팔로워']),
      views: r['평균조회'] === '' ? null : String(r['평균조회']),
      real: r['진성비율'] === '' ? null : Number(r['진성비율']),
      posts: null
    });
  });
  return out;
}

function phaseOf(status) {
  var s = String(status || '');
  if (s === '방문확정') return 'scheduled';
  if (s === '방문완료' || s === '후기완료') return 'completed';
  if (s === '답장') return 'reply';
  return 'dm';
}

function tasksFor(storeId) {
  var out = [];
  readRows('tasks').forEach(function (r) {
    if (String(r['대상매장'] || '') !== String(storeId)) return;
    out.push({
      id: String(r['지시ID'] || ''), date: dateStr(r['등록일']), storeId: storeId,
      owner: String(r['담당피클'] || ''), kind: String(r['업무구분'] || '업무'),
      title: String(r['지시제목'] || r['지시내용'] || ''), body: String(r['지시내용'] || ''),
      rule: String(r['입력·처리규칙'] || ''), start: dateStr(r['시작일']), due: dateStr(r['마감일']),
      status: String(r['상태'] || '대기'), memo: String(r['회신·메모'] || '')
    });
  });
  return out;
}

function keywordsFor(storeId) {
  var out = {};
  readRows('keywords').forEach(function (r) {
    if (String(r['매장ID'] || '') !== String(storeId)) return;
    if (String(r['사용'] || 'TRUE').toUpperCase() === 'FALSE') return;
    var plat = String(r['플랫폼'] || 'place');
    var kind = String(r['구분'] || 'main') === 'sub' ? 'sub' : 'main';
    var kw = String(r['키워드'] || '');
    if (!kw) return;
    out[plat] = out[plat] || { main: [], sub: [] };
    if (out[plat][kind].indexOf(kw) < 0 && out[plat][kind].length < 10) out[plat][kind].push(kw);
  });
  return out;
}

function saveKeywords(body) {
  var actor = resolveActor(body);
  if (!actor) throw new Error('가맹 등록된 계정이 아닙니다.');
  var email = actor.email;
  var store = actor.store;
  var storeId = String(body.storeId || store.id);
  if (storeId !== String(store.id)) throw new Error('다른 매장의 키워드는 수정할 수 없습니다.');
  var platforms = body.platforms || {};
  var plats = ['place', 'blog', 'insta'];
  var rows = readRows('keywords').filter(function (r) { return String(r['매장ID'] || '') !== storeId; })
    .map(function (r) {
      return { '매장ID': String(r['매장ID']), '플랫폼': String(r['플랫폼']), '구분': String(r['구분']),
               '순번': r['순번'], '키워드': String(r['키워드']), '사용': String(r['사용'] || 'TRUE'),
               '수정자': String(r['수정자'] || ''), '수정시각': String(r['수정시각'] || '') };
    });
  var added = [];
  plats.forEach(function (plat) {
    var conf = platforms[plat];
    if (!conf) return;
    ['main', 'sub'].forEach(function (kind) {
      (conf[kind] || []).slice(0, 10).forEach(function (kw, i) {
        rows.push({ '매장ID': storeId, '플랫폼': plat, '구분': kind, '순번': i + 1, '키워드': kw,
                    '사용': 'TRUE', '수정자': email, '수정시각': nowIso() });
        if (plat === 'place') added.push(kw);
      });
    });
  });
  writeRows('keywords', rows);

  var total = added.length;
  upsertRow('tasks', '지시ID', 'K-' + Utilities.formatDate(new Date(), CONFIG.TZ, 'yyyyMMdd'), {
    '지시ID': 'K-' + Utilities.formatDate(new Date(), CONFIG.TZ, 'yyyyMMdd'),
    '등록일': nowIso().slice(0, 10), '대상매장': storeId, '담당피클': '안세은 대리', '업무구분': '순위 수집',
    '지시제목': '키워드 목록 변경 — 새 목록으로 순위 측정',
    '지시내용': '점주가 목표 키워드를 변경했습니다(3대 플랫폼 공통). 현재 ' + total + '개: ' + added.join(', '),
    '입력·처리규칙': '[키워드설정] 탭의 사용 키워드만 측정합니다. 삭제된 키워드 측정은 중단합니다.',
    '시작일': nowIso().slice(0, 10), '마감일': '', '상태': '대기', '회신·메모': '',
    '최종수정': nowIso().slice(0, 10)
  });
  logRow('saveKeywords', storeId, '키워드 ' + total + '개 (3플랫폼)', email);
  return { ok: true, total: total };
}

function salesFor(storeId) {
  var map = {};
  readRows('sales').forEach(function (r) {
    if (String(r['매장ID'] || '') !== String(storeId)) return;
    var d = dateStr(r['날짜']);
    var v = num(r['매출(원)']);
    if (d && v !== null) map[d] = v;
  });
  return map;
}

function onboardFor(email) {
  var mail = String(email || '').toLowerCase();
  var out = {};
  readRows('onboard').forEach(function (r) {
    if (String(r['이메일'] || '').toLowerCase() !== mail) return;
    out[mail] = {
      bizName: String(r['사업자등록증파일'] || ''), bizType: 'remote',
      bizUrl: String(r['파일URL'] || ''), taxEmail: String(r['세금계산서이메일'] || ''),
      phone: String(r['연락처'] || ''), at: dateStr(r['등록일'])
    };
  });
  return out;
}

function storeData(email) {
  var store = findStoreByEmail(email);
  if (!store) return { stores: [], notices: publicData().notices, banners: publicData().banners };
  var r = ranksFor(store.id);
  var pub = publicData();
  return {
    stores: [store],
    banners: pub.banners,
    notices: pub.notices,
    ranks: r.ranks,
    rankTrend: r.rankTrend,
    exps: expsFor(store.id),
    tasks: tasksFor(store.id),
    sales: salesFor(store.id),
    kwConfig: keywordsFor(store.id),
    onboard: onboardFor(email)
  };
}

function snapshot() {
  var stores = readRows('stores').map(mapStore).filter(function (s) { return s.id; });
  var pub = publicData();
  var ranks = {}, trend = {}, exps = [], tasks = [], sales = {}, onboard = {}, kwConfig = {};
  stores.forEach(function (s) {
    var r = ranksFor(s.id);
    var kw = keywordsFor(s.id);
    if (Object.keys(kw).length) kwConfig[s.id] = kw;
    if (r.ranks) Object.keys(r.ranks).forEach(function (p) { ranks[s.id] = ranks[s.id] || {}; ranks[s.id][p] = r.ranks[p]; });
    if (r.rankTrend) Object.keys(r.rankTrend).forEach(function (p) { trend[s.id] = trend[s.id] || {}; trend[s.id][p] = r.rankTrend[p]; });
    exps = exps.concat(expsFor(s.id));
    tasks = tasks.concat(tasksFor(s.id));
    var sl = salesFor(s.id);
    if (Object.keys(sl).length) sales[s.id] = sl;
  });
  readRows('onboard').forEach(function (r) {
    var mail = String(r['이메일'] || '').toLowerCase();
    if (!mail) return;
    onboard[mail] = {
      bizName: String(r['사업자등록증파일'] || ''), bizType: 'remote', bizUrl: String(r['파일URL'] || ''),
      taxEmail: String(r['세금계산서이메일'] || ''), phone: String(r['연락처'] || ''), at: dateStr(r['등록일'])
    };
  });
  logRow('snapshot', 'master', '마스터 전체 조회', 'app');
  return {
    stores: stores, banners: pub.banners, notices: pub.notices,
    ranks: ranks, rankTrend: trend, exps: exps, tasks: tasks, sales: sales, onboard: onboard,
    kwConfig: kwConfig
  };
}

/* ------------------------------------------------------------------ 쓰기 */

function saveMaster(body) {
  var stores = body.stores || [];
  var rows = stores.map(storeRow);
  writeRows('stores', rows);

  var notices = body.notices || [];
  var noticeRows = notices.map(function (n) {
    return {
      '구분': '공지', '키': n.id, '제목': n.title, '내용': n.body, '이미지': '', '모바일이미지': '',
      '링크': '', '버튼문구': '', '날짜': n.date || nowIso().slice(0, 10), '필독': n.must ? 'TRUE' : 'FALSE',
      '부제': n.tag || '안내', '최근수정': nowIso()
    };
  });
  var banners = body.banners || {};
  ['login', 'main'].forEach(function (k) {
    var b = banners[k];
    if (!b) return;
    noticeRows.push({
      '구분': '배너', '키': k, '제목': b.title || '', '내용': '', '이미지': b.img || '',
      '모바일이미지': b.imgSm || b.img || '', '링크': b.link || '', '버튼문구': b.cta || '',
      '날짜': '', '필독': '', '부제': b.sub || '', '최근수정': b.updated || nowIso().slice(0, 10)
    });
  });
  writeRows('notices', noticeRows);

  var tasks = body.tasks || [];
  writeRows('tasks', tasks.map(function (t) {
    return {
      '지시ID': t.id, '등록일': t.date || '', '대상매장': t.storeId || '',
      '담당피클': t.owner || '', '업무구분': t.kind || '업무', '지시제목': t.title || '',
      '지시내용': t.body || '', '입력·처리규칙': t.rule || '', '시작일': t.start || '',
      '마감일': t.due || '', '상태': t.status || '대기', '회신·메모': t.memo || '',
      '최종수정': t.updated || nowIso().slice(0, 10)
    };
  }));

  logRow('saveMaster', 'stores=' + rows.length, '가맹점·공지·배너·업무지시 저장', 'master');
  return { stores: rows.length, notices: noticeRows.length, tasks: tasks.length };
}

function saveRanks(rows) {
  if (!rows.length) return { added: 0 };
  var sh = sheetOf('ranks');
  var head = SHEETS.ranks.head;
  var values = rows.map(function (r) {
    return [
      r.date || '', r.storeId || '', r.plat || 'place', r.kind || 'main', r.kw || '',
      r.rank === null || r.rank === undefined ? (r.out || '') : r.rank,
      r.delta === null || r.delta === undefined ? '' : r.delta,
      r.memo || '', r.by || ''
    ];
  });
  sh.getRange(sh.getLastRow() + 1, 1, values.length, head.length).setValues(values);
  logRow('saveRanks', 'rows=' + rows.length, '순위 기록 추가', 'agent');
  return { added: values.length };
}

function saveExps(rows) {
  if (!rows.length) return { saved: 0 };
  rows.forEach(function (e) {
    upsertRow('exps', 'ID', e.id, {
      'ID': e.id, '매장ID': e.storeId, '채널': e.ch, '계정': e.account, '닉네임': e.nick || '',
      '성함': e.name || '', '인원': e.party || '', '연락처': e.phone || '', '제공내역': e.provide || '',
      'DM발송일': e.dm || '', '답장일': e.reply || '', '조율일': e.coord || '',
      '방문일': e.visit || '', '후기일': e.review || '', '후기URL': e.url || '',
      '별점': e.rating || '', '상태': statusOf(e.phase), '좋았던점': (e.feedback || {}).good || '',
      '부족한점': (e.feedback || {}).bad || '', '주의점': (e.feedback || {}).warn || '',
      '팔로워': e.followers || '', '평균조회': e.views || '', '진성비율': e.real || ''
    });
  });
  logRow('saveExps', 'rows=' + rows.length, '체험단 저장', 'agent');
  return { saved: rows.length };
}

function statusOf(phase) {
  if (phase === 'scheduled') return '방문확정';
  if (phase === 'completed') return '방문완료';
  if (phase === 'reply') return '답장';
  return 'DM발송';
}

function saveOnboard(body) {
  var actor = resolveActor(body);
  if (!actor) throw new Error('가맹 등록된 계정이 아닙니다.');
  var store = actor.store;
  var email = store.email.toLowerCase();

  var fileUrl = '';
  if (body.bizData) {
    var folder = folderFor(store.name);
    var parts = String(body.bizData).split(',');
    var meta = parts[0] || '';
    var base64 = parts[1] || '';
    var type = String(body.bizType || 'image/jpeg');
    var ext = type.indexOf('pdf') >= 0 ? 'pdf' : 'jpg';
    var name = (body.bizName || '사업자등록증') + (/\.[a-zA-Z0-9]+$/.test(body.bizName || '') ? '' : '.' + ext);
    if (base64) {
      var blob = Utilities.newBlob(Utilities.base64Decode(base64), type, name);
      var file = folder.createFile(blob);
      fileUrl = file.getUrl();
    }
  }

  var existing = readRows('onboard').filter(function (r) {
    return String(r['이메일'] || '').toLowerCase() === email;
  })[0];
  upsertRow('onboard', '이메일', email, {
    '이메일': email, '매장ID': store.id, '사업자등록증파일': body.bizName || (existing ? existing['사업자등록증파일'] : ''),
    '파일URL': fileUrl || (existing ? existing['파일URL'] : ''),
    '세금계산서이메일': body.taxEmail || store.taxEmail, '연락처': body.phone || store.phone,
    '등록일': nowIso().slice(0, 10)
  });

  // 가맹점_마스터의 연락처·세금계산서 이메일도 함께 갱신
  upsertRow('stores', '매장ID', store.id, {
    '매장연락처': body.phone || store.phone,
    '세금계산서이메일': body.taxEmail || store.taxEmail
  });
  logRow('saveOnboard', store.id, '온보딩 등록' + (fileUrl ? ' + 사업자등록증' : ''), email);
  return { ok: true, fileUrl: fileUrl };
}

function saveSale(body) {
  var actor = resolveActor(body);
  if (!actor) throw new Error('가맹 등록된 계정이 아닙니다.');
  var email = actor.email;
  var store = actor.store;
  var date = String(body.date || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('날짜 형식은 YYYY-MM-DD 입니다.');
  var amount = body.amount === '' || body.amount === null ? '' : Number(body.amount);
  var rows = readRows('sales').filter(function (r) { return !(dateStr(r['날짜']) === date && String(r['매장ID']) === store.id); });
  var next = rows.map(function (r) {
    return { '날짜': dateStr(r['날짜']), '매장ID': String(r['매장ID']), '매출(원)': r['매출(원)'], '메모': r['메모'], '입력자': r['입력자'], '입력시각': r['입력시각'] };
  });
  if (amount !== '') {
    next.push({ '날짜': date, '매장ID': store.id, '매출(원)': Math.max(0, Math.round(amount)), '메모': body.memo || '', '입력자': email, '입력시각': nowIso() });
  }
  writeRows('sales', next);
  logRow('saveSale', store.id, date + ' ' + (amount === '' ? '삭제' : amount + '원'), email);
  return { ok: true, date: date, amount: amount };
}

function saveStoreMeta(body) {
  var actor = resolveActor(body);
  if (!actor) throw new Error('가맹 등록된 계정이 아닙니다.');
  var email = actor.email;
  var store = actor.store;
  upsertRow('stores', '매장ID', store.id, {
    '마케팅시작일': body.mktgStart || store.mktgStart || '',
    '시작전주간평균매출': Number(body.beforeWeek || body.beforeAvg || 0)
  });
  logRow('saveStoreMeta', store.id, '마케팅 기준 수정', email);
  return { ok: true };
}

function replyTask(body) {
  var actor = resolveActor(body);
  if (!actor) throw new Error('가맹 등록된 계정이 아닙니다.');
  var email = actor.email;
  var store = actor.store;
  var id = String(body.id || '');
  var rows = readRows('tasks');
  var hit = null;
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i]['지시ID']) === id) { hit = rows[i]; break; }
  }
  if (!hit) throw new Error('지시를 찾을 수 없습니다.');
  if (String(hit['대상매장']) !== String(store.id)) throw new Error('다른 매장의 지시는 수정할 수 없습니다.');
  var status = String(body.status || hit['상태'] || '대기');
  var allowed = ['대기', '진행중', '완료', '보류'];
  if (allowed.indexOf(status) < 0) status = hit['상태'] || '대기';
  var sh = sheetOf('tasks');
  var head = SHEETS.tasks.head;
  var row = hit.__row;
  sh.getRange(row, head.indexOf('상태') + 1).setValue(status);
  sh.getRange(row, head.indexOf('회신·메모') + 1).setValue(String(body.memo || ''));
  sh.getRange(row, head.indexOf('최종수정') + 1).setValue(nowIso().slice(0, 10));
  logRow('replyTask', id, status + ' / ' + String(body.memo || '').slice(0, 60), email);
  return { ok: true };
}

function folderFor(storeName) {
  var root = DriveApp.getFoldersByName(CONFIG.ROOT_FOLDER);
  var parent = root.hasNext() ? root.next() : DriveApp.createFolder(CONFIG.ROOT_FOLDER);
  var subs = parent.getFoldersByName(storeName);
  return subs.hasNext() ? subs.next() : parent.createFolder(storeName);
}

function logRow(action, target, detail, source) {
  try {
    sheetOf('log').appendRow([nowIso(), action, String(target || ''), String(detail || '').slice(0, 200), String(source || '')]);
  } catch (e) { /* 로그 실패는 무시 */ }
}

/* ------------------------------------------------------------------ 메뉴 */

function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu('랭킹패스')
      .addItem('탭·헤더 준비 (setup)', 'setup')
      .addToUi();
  } catch (e) { /* 스프레드시트에 바인딩되지 않은 경우 무시 */ }
}
