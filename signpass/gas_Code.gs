/**
 * ============================================================================
 *  싸인패스 (Sign Pass) v2 — Google Apps Script 백엔드
 *  유한회사 아성투에버 · 2026-12-11
 * ----------------------------------------------------------------------------
 *  하는 일
 *   1) doPost  : 점주가 서명·제출한 체결 데이터를 받아
 *                · 드라이브 ‘싸인패스 (Sign Pass)’ 폴더에 매장/서명자별 하위 폴더 생성
 *                · 서명 PNG 저장
 *                · 서명 + 갑 인감이 들어간 체결 완료 HTML(+가능하면 PDF) 저장
 *                · ‘체결내역’ 시트에 1행 기록
 *   2) doPost(action=saveContract) : 관리자가 만든 새 계약을 ‘계약목록’ 시트에 등록
 *   3) doGet  : ?action=ping / getContract&id= / list / status 조회
 * ----------------------------------------------------------------------------
 *  설치 (5분)
 *   1. https://script.google.com → 새 프로젝트 → 이 파일 전체를 붙여넣기
 *   2. 필요하면 아래 CONFIG 의 SHEET_ID · NOTIFY_EMAIL 만 수정 (비워도 동작)
 *   3. [배포] → 새 배포 → 유형 ‘웹 앱’
 *        · 실행 계정 : 나
 *        · 액세스 권한 : 모든 사용자
 *      → 배포 후 나오는 /exec 주소를 복사
 *   4. 싸인패스 화면의 [?admin=1] → ‘드라이브 저장 연결 (GAS)’ 칸에 그 주소를 붙여넣고 저장
 *   5. (선택) PDF까지 저장하려면 서비스 → Drive API(v2) 추가 후 사용 설정
 * ============================================================================
 */

/* ------------------------------------------------------------------ 설정 */
var CONFIG = {
  ROOT_FOLDER_ID: '1Gv6sGGSVR2ziuhvsa1Yp6R0cCQvPiykW',   // 드라이브 ‘싸인패스 (Sign Pass)’ 폴더
  ROOT_FOLDER_NAME: '싸인패스 (Sign Pass)',
  SHEET_ID: '',                 // 비우면 ‘싸인패스 체결내역’ 스프레드시트를 자동 생성
  SHEET_NAME: '체결내역',
  CONTRACT_SHEET_NAME: '계약목록',
  SEAL_FILE_NAME: '인감.png',    // 폴더에 이 이름으로 법인인감을 올려두면 체결본에 찍힙니다
  NOTIFY_EMAIL: '',             // 체결 알림을 받을 메일 (비우면 발송 안 함)
  SITE_URL: 'https://aste3388.github.io/aste3388/signpass/',
  TZ: 'Asia/Seoul'
};

/* ------------------------------------------------------------------ 라우팅 */
function doGet(e) {
  try {
    var p = (e && e.parameter) || {};
    var action = p.action || 'ping';

    if (action === 'ping') {
      return json_({ ok: true, service: 'signpass', version: 2, time: nowText_(), rootFolder: rootFolder_().getName() });
    }
    if (action === 'getContract') {
      var row = findContract_(p.id);
      return json_(row ? { ok: true, contract: row } : { ok: false, error: 'contract not found', id: p.id });
    }
    if (action === 'list') {
      return json_({ ok: true, contracts: readContracts_() });
    }
    if (action === 'status') {
      var signed = findSigned_(p.id);
      return json_({ ok: true, contractId: p.id, signed: !!signed, record: signed || null });
    }
    return json_({ ok: false, error: 'unknown action', action: action });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var data = parsePayload_(e);
    var action = data.action || 'sign';
    if (action === 'saveContract') return json_(saveContract_(data));

    lock.waitLock(20000);
    return json_(saveSigned_(data));
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

/* ------------------------------------------------------------------ 서명 저장 */
function saveSigned_(d) {
  var need = ['contractId', 'eulName', 'signaturePngBase64', 'signedAt'];
  for (var i = 0; i < need.length; i++) {
    if (!d[need[i]]) throw new Error('missing field: ' + need[i]);
  }

  var root = rootFolder_();
  var stamp = String(d.signedAt || nowText_());
  var ymd = String(d.contractId || '').match(/(\d{8})/);
  var day = ymd ? ymd[1] : Utilities.formatDate(new Date(), CONFIG.TZ, 'yyyyMMdd');

  var folderName = day + '_' + clean_(d.store || '매장') + '_' + maskName_(d.eulName);
  var sub = getOrCreateFolder_(root, folderName);
  var base = clean_(d.contractId + '_' + d.eulName);

  /* 1) 서명 PNG ------------------------------------------------------- */
  var sigPng = null, sigUrl = '';
  var b64 = String(d.signaturePngBase64).replace(/^data:image\/png;base64,/, '');
  if (b64) {
    sigPng = Utilities.newBlob(Utilities.base64Decode(b64), 'image/png', '서명_' + base + '.png');
    sigUrl = sub.createFile(sigPng).getUrl();
  }

  /* 2) 체결본 HTML ---------------------------------------------------- */
  var sealData = sealDataUri_();
  var html = buildSignedHtml_(d, stamp, sealData);
  var htmlFile = sub.createFile(Utilities.newBlob(html, 'text/html', '체결본_' + base + '.html'));

  /* 3) PDF(가능하면) --------------------------------------------------- */
  var pdfUrl = '';
  try {
    if (typeof Drive !== 'undefined' && Drive.Files && Drive.Files.insert) {
      var pdf = Drive.Files.insert({ title: '체결본_' + base, mimeType: 'application/pdf' },
                                   Utilities.newBlob(html, 'text/html', 'x.html'), { convert: true });
      pdfUrl = 'https://drive.google.com/file/d/' + pdf.id + '/view';
      try { DriveApp.getFileById(pdf.id).moveTo(sub); } catch (ignore) {}
    }
  } catch (ignore) { /* Drive API(v2) 미사용 환경에서는 HTML만 저장 */ }

  /* 4) 시트 1행 ------------------------------------------------------- */
  var sh = sheet_(CONFIG.SHEET_NAME, SHEET_HEADERS_);
  sh.appendRow([
    stamp, d.contractId, d.docNo || '', d.title || '', d.store || '',
    d.eulName || '', d.eulBiz || '', d.eulBizNo || '', d.eulPhone || '', d.eulAddr || '',
    Number(d.supply) || '', Number(d.vat) || '', Number(d.total) || '',
    Number(d.deposit) || '', Number(d.balance) || '',
    sub.getUrl(), sigUrl || '', htmlFile.getUrl(), pdfUrl || '',
    String(d.userAgent || '').slice(0, 200), String(d.pageUrl || '')
  ]);

  if (CONFIG.NOTIFY_EMAIL) {
    try {
      MailApp.sendEmail({
        to: CONFIG.NOTIFY_EMAIL,
        subject: '[싸인패스] 체결 완료 · ' + (d.store || '') + ' · ' + d.eulName,
        body: (d.title || '') + '\n체결일시 ' + stamp + '\n서명자 ' + d.eulName + ' (' + (d.eulPhone || '') + ')\n'
              + '금액 ' + (d.total || '') + '원 (VAT 포함)\n폴더 ' + sub.getUrl()
      });
    } catch (ignore) {}
  }

  return {
    ok: true, saved: true, folder: folderName, folderUrl: sub.getUrl(),
    htmlUrl: htmlFile.getUrl(), pdfUrl: pdfUrl, signatureUrl: sigUrl, signedAt: stamp
  };
}

/* ------------------------------------------------------------------ 계약 등록 */
function saveContract_(d) {
  if (!d.id) throw new Error('missing field: id');
  var sh = sheet_(CONFIG.CONTRACT_SHEET_NAME, CONTRACT_HEADERS_);
  var rows = sh.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === String(d.id)) {
      return { ok: true, updated: true, id: d.id, link: CONFIG.SITE_URL + '?d=' + encodeContract_(d) };
    }
  }
  sh.appendRow([
    d.id, d.docNo || '', d.title || '', d.store || '',
    Number(d.total) || '', Number(d.deposit) || '', d.startDate || '', d.addr || '',
    d.contractText || '', nowText_()
  ]);
  return { ok: true, created: true, id: d.id, link: CONFIG.SITE_URL + '?d=' + encodeContract_(d) };
}

function encodeContract_(d) {
  var o = { i: d.id, s: d.store, n: d.title, b: '제주푸른바다 황금꽃게 보리밥', t: Number(d.total) || 0,
            d: Number(d.deposit) || 0, o: d.startDate || '', r: d.addr || '', x: d.extra || '', w: d.docNo || '',
            dt: Utilities.formatDate(new Date(), CONFIG.TZ, 'yyyy. M. d.') };
  return Utilities.base64EncodeWebSafe(Utilities.newBlob(JSON.stringify(o)).getBytes()).replace(/=+$/, '');
}

function readContracts_() {
  var sh = sheet_(CONFIG.CONTRACT_SHEET_NAME, CONTRACT_HEADERS_);
  var rows = sh.getDataRange().getValues();
  var out = [];
  for (var i = 1; i < rows.length; i++) {
    out.push({
      id: rows[i][0], docNo: rows[i][1], title: rows[i][2], store: rows[i][3],
      total: rows[i][4], deposit: rows[i][5], startDate: rows[i][6], addr: rows[i][7], createdAt: rows[i][9]
    });
  }
  return out;
}

function findContract_(id) {
  var list = readContracts_();
  for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(id)) return list[i];
  return null;
}

function findSigned_(id) {
  var sh = sheet_(CONFIG.SHEET_NAME, SHEET_HEADERS_);
  var rows = sh.getDataRange().getValues();
  for (var i = rows.length - 1; i >= 1; i--) {
    if (String(rows[i][1]) === String(id)) {
      return { signedAt: rows[i][0], eulName: rows[i][5], total: rows[i][12], folderUrl: rows[i][15] };
    }
  }
  return null;
}

/* ------------------------------------------------------------------ 체결본 HTML */
function buildSignedHtml_(d, stamp, sealData, folderTip) {
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  };
  var body = esc(d.contractText || '').replace(/\n/g, '<br/>');
  var seal = sealData
    ? '<img src="' + sealData + '" alt="인감" style="width:110px;height:auto" />'
    : '<span style="display:inline-block;padding:14px 10px;border:1px solid #bbb;border-radius:8px;color:#8C1D40;font-size:12px">유한회사 아성투에버<br/>법인인감</span>';

  return '<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"/>' +
    '<meta name="viewport" content="width=device-width,initial-scale=1"/>' +
    '<title>체결본 · ' + esc(d.title || '') + '</title>' +
    '<style>body{font-family:"Malgun Gothic","Apple SD Gothic Neo",sans-serif;margin:0;padding:28px 22px;color:#191C1A;background:#fff;line-height:1.7}' +
    '.wrap{max-width:820px;margin:0 auto}h1{font-size:20px;color:#1B4332;margin:0 0 4px}' +
    '.k{font-size:12px;color:#6B7671;margin:0 0 18px}' +
    '.meta{display:flex;flex-wrap:wrap;gap:8px 22px;font-size:12px;color:#3C4640;margin-bottom:18px;padding:12px 14px;background:#F1F5F2;border-radius:10px}' +
    '.text{font-size:11.5px;color:#3C4640;border:1px solid #E2E7E2;border-radius:10px;padding:16px;max-height:none}' +
    '.sign{display:flex;justify-content:space-between;align-items:flex-end;gap:20px;margin-top:26px;padding-top:18px;border-top:2px solid #1B4332}' +
    '.sign__box{text-align:center;font-size:11px;color:#6B7671}.sign img.sig{max-height:90px}' +
    '.foot{margin-top:22px;font-size:10px;color:#9AA49E;text-align:center}</style></head><body><div class="wrap">' +
    '<h1>' + esc(d.title || '전수창업 계약서') + '</h1>' +
    '<p class="k">문서번호 ' + esc(d.docNo || '') + ' · 체결일시 ' + esc(stamp) + ' · 전자서명 체결본</p>' +
    '<div class="meta"><span>서명자 <b>' + esc(d.eulName) + '</b></span>' +
    '<span>상호 ' + esc(d.eulBiz || '-') + '</span><span>사업자번호 ' + esc(d.eulBizNo || '-') + '</span>' +
    '<span>연락처 ' + esc(d.eulPhone) + '</span><span>주소 ' + esc(d.eulAddr) + '</span>' +
    '<span>계약금액 ' + Number(d.total || 0).toLocaleString() + '원 (VAT 포함)</span></div>' +
    '<div class="text">' + body + '</div>' +
    '<div class="sign"><div class="sign__box"><div>갑 · 계약 당사자</div><div>유한회사 아성투에버</div><div>대표이사 한성욱</div>' + seal + '</div>' +
    '<div class="sign__box"><div>을 · ' + esc(d.eulName) + '</div>' +
    (d.signaturePngBase64 ? '<img class="sig" src="' + d.signaturePngBase64 + '" alt="서명"/>' : '') +
    '<div>' + esc(stamp) + '</div></div></div>' +
    '<p class="foot">본 문서는 싸인패스(Sign Pass) 전자계약으로 체결되었으며 「전자문서 및 전자서명법」에 따른 효력을 가집니다.</p>' +
    '</div></body></html>';
}

/* ------------------------------------------------------------------ 유틸 */
var SHEET_HEADERS_ = ['체결일시', '계약ID', '문서번호', '계약명', '매장', '서명자', '상호', '사업자번호/생년월일',
  '연락처', '주소', '공급가액', '부가세', '합계', '착수금', '잔금', '폴더', '서명이미지', '체결본HTML', '체결본PDF', '접속환경', '페이지'];

var CONTRACT_HEADERS_ = ['계약ID', '문서번호', '계약명', '매장', '총액(VAT포함)', '착수금', '착수일', '주소', '본문', '등록일시'];

function parsePayload_(e) {
  if (!e) return {};
  if (e.parameter && e.parameter.payload) return JSON.parse(e.parameter.payload);
  if (e.postData && e.postData.contents) return JSON.parse(e.postData.contents);
  if (e.parameter) return e.parameter;
  return {};
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function rootFolder_() {
  try {
    return DriveApp.getFolderById(CONFIG.ROOT_FOLDER_ID);
  } catch (err) {
    var it = DriveApp.getFoldersByName(CONFIG.ROOT_FOLDER_NAME);
    if (it.hasNext()) return it.next();
    throw new Error('루트 폴더를 찾지 못했습니다: ' + CONFIG.ROOT_FOLDER_ID);
  }
}

function getOrCreateFolder_(parent, name) {
  var it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

function sheet_(name, headers) {
  var ss = spreadsheet_();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(headers);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#F1F5F2');
  }
  return sh;
}

function spreadsheet_() {
  var props = PropertiesService.getScriptProperties();
  if (CONFIG.SHEET_ID) return SpreadsheetApp.openById(CONFIG.SHEET_ID);
  var id = props.getProperty('SIGNPASS_SHEET_ID');
  if (id) {
    try { return SpreadsheetApp.openById(id); } catch (ignore) {}
  }
  var ss = SpreadsheetApp.create('싸인패스 체결내역');
  try { DriveApp.getFileById(ss.getId()).moveTo(rootFolder_()); } catch (ignore) {}
  props.setProperty('SIGNPASS_SHEET_ID', ss.getId());
  return ss;
}

function sealDataUri_() {
  try {
    var it = rootFolder_().getFilesByName(CONFIG.SEAL_FILE_NAME);
    if (it.hasNext()) {
      var f = it.next();
      return 'data:' + f.getMimeType() + ';base64,' + Utilities.base64Encode(f.getBlob().getBytes());
    }
  } catch (ignore) {}
  return '';
}

function clean_(s) {
  return String(s || '').replace(/[\\\/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40) || '무제';
}

function maskName_(name) {
  var n = String(name || '').trim();
  if (!n) return '서명자';
  return n.charAt(0) + new Array(Math.max(0, n.length - 1) + 1).join('O');
}

function nowText_() {
  return Utilities.formatDate(new Date(), CONFIG.TZ, 'yyyy-MM-dd HH:mm:ss') + ' (KST)';
}

/* ------------------------------------------------------------------ 점검용 */
/** 편집기에서 한 번 실행하면 폴더·시트·주소를 확인해 로그로 보여줍니다. */
function setup() {
  var root = rootFolder_();
  var ss = spreadsheet_();
  var sh = sheet_(CONFIG.SHEET_NAME, SHEET_HEADERS_);
  Logger.log('루트 폴더 : %s (%s)', root.getName(), root.getUrl());
  Logger.log('시트      : %s', ss.getUrl());
  Logger.log('체결내역  : %d행', sh.getLastRow());
  Logger.log('인감 파일 : %s', sealDataUri_() ? '있음' : '없음 → 폴더에 ' + CONFIG.SEAL_FILE_NAME + ' 으로 올려주세요');
  Logger.log('웹앱 주소 : 배포 후 /exec 주소를 싸인패스 [?admin=1] 화면에 입력하세요');
}
