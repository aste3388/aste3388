/**
 * ============================================================================
 *  아성 싸인패스 (Sign Pass) — Google Apps Script 백엔드
 *  ---------------------------------------------------------------------------
 *  하는 일
 *   1) 거래처 로그인 2중 잠금  : 휴대폰 번호 + PIN → 등록 이메일 6자리 OTP → 세션 토큰
 *   2) 메인 계정 + 다중 사업장 : 한 휴대폰 번호에 여러 매장(사업장) 등록·전환
 *   3) 계약 발송              : 아성투에버가 [휴대폰 번호 + 사업장] 지정 → 계약 레코드 생성
 *   4) 서명 이메일 OTP        : 체결 직전 본인 메일 6자리 인증
 *   5) 체결본·감사추적 보관    : 사업장 이름의 Drive 폴더에 서명원본·계약서·감사로그 저장
 *
 *  설치
 *   1. script.google.com → 새 프로젝트 → 이 파일 전체 붙여넣기
 *   2. 아래 CONFIG 를 채우기 (SHEET_ID, ADMIN_KEY, MAIL_FROM_NAME)
 *   3. [배포] → 새 배포 → 웹 앱 / 실행: 나 / 액세스: 모든 사용자
 *   4. 배포 URL(.../exec)을 signpass/js/api.js 의 CONFIG.gasUrl 에 넣고 커밋
 *
 *  보안
 *   - 사업장·계약서·OTP·체결 API 는 모두 세션 토큰이 있어야 응답합니다.
 *   - 세션 토큰은 이메일 OTP 통과 후에만 발급됩니다(비밀번호만으로는 불가).
 *   - 계약 발송(sendContract)은 ADMIN_KEY 가 일치해야만 동작합니다.
 *   - 실제 거래처 정보는 시트에만 저장되고, 공개 GitHub 소스에는 절대 넣지 않습니다.
 * ============================================================================
 */

var CONFIG = {
  SHEET_ID: '',                 // 비우면 이 스크립트가 붙은 스프레드시트를 사용
  ADMIN_KEY: '',                // 계약 발송용 관리자 키 (반드시 길게 설정)
  SITE_URL: 'https://aste3388.github.io/aste3388/signpass/',  // 싸인패스 화면 주소(메일 링크)
  MAIL_FROM_NAME: '유한회사 아성투에버 · 싸인패스',
  ROOT_FOLDER: '싸인패스 보관함',   // Drive 최상위 폴더
  OTP_TTL_MIN: 10,
  SESSION_HOURS: 12,
  MAX_OTP_ATTEMPTS: 5,
  MAX_PIN_FAILS: 5,
  LOCK_MIN: 10,
  ADMIN_EMAIL: ''               // 체결 사본을 받을 내부 메일(선택)
};

var SHEETS = {
  users: ['phone', 'name', 'email', 'salt', 'pinHash', 'createdAt', 'lastLoginAt', 'fails', 'lockUntil'],
  sites: ['siteId', 'phone', 'name', 'bizno', 'email', 'createdAt'],
  contracts: ['contractId', 'phone', 'siteName', 'title', 'status', 'sentAt', 'openedAt', 'completedAt', 'signerName', 'signerEmail', 'payloadJson', 'recordJson', 'hash', 'folderUrl'],
  pending: ['token', 'kind', 'phone', 'email', 'codeHash', 'expiresAt', 'attempts', 'createdAt'],
  sessions: ['token', 'phone', 'createdAt', 'expiresAt', 'ua'],
  signOtp: ['contractId', 'email', 'codeHash', 'issuedAt', 'expiresAt', 'attempts', 'verifiedAt'],
  audit: ['ts', 'contractId', 'phone', 'siteName', 'event', 'detail']
};

/* ------------------------------------------------------------------ 엔트리 */

function doGet(e) {
  return jsonOut({ ok: true, service: 'signpass', version: '1.0', ts: nowIso() });
}

function doPost(e) {
  var body = {};
  try {
    if (e && e.postData && e.postData.contents) body = JSON.parse(e.postData.contents);
    else body = e.parameter || {};
  } catch (err) {
    return jsonOut({ ok: false, code: 'bad_request', message: '요청 형식을 읽을 수 없습니다.' });
  }

  var action = body.action;
  try {
    switch (action) {
      case 'ping': return jsonOut({ ok: true, ts: nowIso() });
      case 'signupStart': return jsonOut(apiSignupStart(body));
      case 'loginStart': return jsonOut(apiLoginStart(body));
      case 'loginVerify': return jsonOut(apiLoginVerify(body));
      case 'logout': return jsonOut(apiLogout(body));
      case 'listSites': return jsonOut(apiListSites(body));
      case 'addSite': return jsonOut(apiAddSite(body));
      case 'listContracts': return jsonOut(apiListContracts(body));
      case 'getContract': return jsonOut(apiGetContract(body));
      case 'sendContract': return jsonOut(apiSendContract(body));
      case 'otpSend': return jsonOut(apiOtpSend(body));
      case 'otpVerify': return jsonOut(apiOtpVerify(body));
      case 'complete': return jsonOut(apiComplete(body));
      default: return jsonOut({ ok: false, code: 'unknown_action', message: '알 수 없는 요청입니다.' });
    }
  } catch (err) {
    return jsonOut({ ok: false, code: err.code || 'server_error', message: err.message || '서버 오류가 발생했습니다.' });
  }
}

/* -------------------------------------------------------------- 인증 (2중) */

function apiSignupStart(b) {
  var phone = normPhone(b.phone);
  var digits = digitsOf(phone);
  var pin = String(b.pin || '');
  var name = String(b.name || '').trim();
  var email = String(b.email || '').trim();

  if (digits.length < 10) throw fail('invalid_phone', '휴대폰 번호를 정확히 입력해 주세요.');
  if (!/^[0-9]{4,6}$/.test(pin)) throw fail('invalid_pin', '비밀번호(PIN)는 숫자 4~6자리로 입력해 주세요.');
  if (name.length < 1) throw fail('invalid_name', '대표자 성명을 입력해 주세요.');
  if (!isEmail(email)) throw fail('invalid_email', '인증번호를 받을 이메일을 정확히 입력해 주세요.');

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var rows = readRows('users');
    var exists = rows.filter(function (r) { return r.phone === digits; })[0];
    if (exists) throw fail('exists', '이미 등록된 번호입니다. 로그인해 주세요.');

    var salt = randomToken(8);
    append('users', [digits, name, email, salt, hash(salt + ':' + pin), nowIso(), '', 0, '']);
    return issueLoginOtp(digits, email, 'signup');
  } finally { lock.releaseLock(); }
}

function apiLoginStart(b) {
  var phone = normPhone(b.phone);
  var digits = digitsOf(phone);
  var pin = String(b.pin || '');
  if (digits.length < 10) throw fail('invalid_phone', '휴대폰 번호를 정확히 입력해 주세요.');
  if (!/^[0-9]{4,6}$/.test(pin)) throw fail('invalid_pin', '비밀번호(PIN)를 입력해 주세요.');

  var user = findRow('users', 'phone', digits);
  if (!user) throw fail('no_account', '등록된 번호가 아닙니다. 처음이시면 최초 1회 PIN 설정으로 가입해 주세요.');
  if (user.lockUntil && new Date(user.lockUntil).getTime() > Date.now()) {
    throw fail('locked', '입력 횟수를 초과했습니다. ' + CONFIG.LOCK_MIN + '분 후 다시 시도해 주세요.');
  }
  if (hash(user.salt + ':' + pin) !== String(user.pinHash)) {
    var fails = Number(user.fails || 0) + 1;
    var patch = { fails: fails };
    if (fails >= CONFIG.MAX_PIN_FAILS) { patch.lockUntil = new Date(Date.now() + CONFIG.LOCK_MIN * 60000).toISOString(); patch.fails = 0; }
    updateRow('users', 'phone', digits, patch);
    throw fail('bad_pin', '비밀번호가 일치하지 않습니다.');
  }
  updateRow('users', 'phone', digits, { fails: 0, lastLoginAt: nowIso(), lockUntil: '' });
  return issueLoginOtp(digits, user.email, 'login');
}

function issueLoginOtp(digits, email, kind) {
  var token = randomToken(24);
  var code = randomCode();
  var exp = new Date(Date.now() + CONFIG.OTP_TTL_MIN * 60000).toISOString();
  append('pending', [token, kind, digits, email, hash(token + ':' + code), exp, 0, nowIso()]);
  sendMail(email,
    '[아성투에버] 싸인패스 로그인 인증번호 ' + code,
    mailShell('로그인 인증번호',
      '<p style="font-size:15px;color:#35463f;line-height:1.7">요청하신 싸인패스 로그인 인증번호입니다. 아래 숫자를 화면에 입력해 주세요.</p>' +
      '<p style="margin:22px 0;font-size:34px;font-weight:800;letter-spacing:10px;color:#0d2b22">' + code + '</p>' +
      '<p style="font-size:13px;color:#5d6b64">유효시간 ' + CONFIG.OTP_TTL_MIN + '분 · 본인이 요청하지 않았다면 이 메일을 무시하시고 비밀번호를 변경해 주세요.</p>'));
  return { ok: true, pendingToken: token, emailMasked: maskEmail(email), expiresAt: exp };
}

function apiLoginVerify(b) {
  var token = String(b.pendingToken || '');
  var code = String(b.code || '').replace(/[^0-9]/g, '');
  if (!token) throw fail('no_pending', '인증을 다시 시작해 주세요.');
  if (code.length !== 6) throw fail('invalid_code', '6자리 인증번호를 입력해 주세요.');

  var row = findRow('pending', 'token', token);
  if (!row) throw fail('expired', '인증 시간이 지났습니다. 인증번호를 다시 받아 주세요.');
  if (new Date(row.expiresAt).getTime() < Date.now()) { deleteRow('pending', 'token', token); throw fail('expired', '인증 시간이 지났습니다. 인증번호를 다시 받아 주세요.'); }

  var attempts = Number(row.attempts || 0) + 1;
  if (attempts > CONFIG.MAX_OTP_ATTEMPTS) { deleteRow('pending', 'token', token); throw fail('too_many', '입력 횟수를 초과했습니다. 처음부터 다시 시도해 주세요.'); }
  if (hash(token + ':' + code) !== String(row.codeHash)) {
    updateRow('pending', 'token', token, { attempts: attempts });
    throw fail('bad_code', '인증번호가 일치하지 않습니다. (' + attempts + '/' + CONFIG.MAX_OTP_ATTEMPTS + ')');
  }
  deleteRow('pending', 'token', token);

  var session = randomToken(32);
  var exp = new Date(Date.now() + CONFIG.SESSION_HOURS * 3600000).toISOString();
  append('sessions', [session, row.phone, nowIso(), exp, String(b.ua || '').slice(0, 300)]);
  var user = findRow('users', 'phone', row.phone) || {};
  return {
    ok: true, token: session, expiresAt: exp,
    user: { phone: normPhone(row.phone), name: user.name || '', email: user.email || '' }
  };
}

function apiLogout(b) {
  var token = String(b.token || '');
  if (token) deleteRow('sessions', 'token', token);
  return { ok: true };
}

/** 세션 검증 — 이 함수를 통과해야 사업장·계약서·OTP API 가 응답합니다. */
function requireSession(b) {
  var token = String(b.token || '');
  if (!token) throw fail('unauthorized', '로그인이 필요합니다.');
  var row = findRow('sessions', 'token', token);
  if (!row) throw fail('unauthorized', '로그인 정보가 없습니다. 다시 인증해 주세요.');
  if (new Date(row.expiresAt).getTime() < Date.now()) {
    deleteRow('sessions', 'token', token);
    throw fail('session_expired', '로그인 유효 시간이 지났습니다. 다시 인증해 주세요.');
  }
  return row;
}

/* ----------------------------------------------------------------- 사업장 */

function apiListSites(b) {
  var s = requireSession(b);
  var sites = readRows('sites').filter(function (r) { return r.phone === s.phone; })
    .map(function (r) { return { id: r.siteId, name: r.name, bizno: r.bizno, email: r.email }; });
  return { ok: true, sites: sites };
}

function apiAddSite(b) {
  var s = requireSession(b);
  var name = String(b.name || '').trim();
  if (!name) throw fail('invalid_site', '사업장(매장명)을 입력해 주세요.');
  var exists = readRows('sites').filter(function (r) { return r.phone === s.phone && r.name === name; })[0];
  if (exists) throw fail('exists_site', '이미 등록된 사업장입니다.');
  var site = { id: 'S' + randomToken(4).toUpperCase(), phone: s.phone, name: name, bizno: String(b.bizno || ''), email: String(b.email || '') };
  append('sites', [site.id, site.phone, site.name, site.bizno, site.email, nowIso()]);
  return { ok: true, sites: apiListSites(b).sites };
}

/* ----------------------------------------------------------------- 계약서 */

function apiListContracts(b) {
  var s = requireSession(b);
  var rows = readRows('contracts').filter(function (r) { return r.phone === s.phone; })
    .map(function (r) {
      var payload = parseJson(r.payloadJson, {});
      return {
        id: r.contractId, siteName: r.siteName, title: payload.title || r.title || '계약서',
        status: r.status, sentAt: msOf(r.sentAt), completedAt: msOf(r.completedAt),
        signerName: r.signerName || ''
      };
    })
    .sort(function (a, b2) { return (b2.sentAt || 0) - (a.sentAt || 0); });
  var sites = apiListSites(b).sites;
  rows.forEach(function (r) {
    if (!sites.some(function (x) { return x.name === r.siteName; })) sites.push({ id: r.siteId, name: r.siteName });
  });
  return { ok: true, contracts: rows, sites: sites };
}

function apiGetContract(b) {
  var s = requireSession(b);
  var id = String(b.id || '');
  var row = findRow('contracts', 'contractId', id);
  if (!row) throw fail('not_found', '계약서를 찾을 수 없습니다.');
  if (row.phone !== s.phone) throw fail('forbidden', '이 계약서를 열 권한이 없습니다.');
  if (!row.openedAt) updateRow('contracts', 'contractId', id, { openedAt: nowIso() });
  logAudit(id, s.phone, row.siteName, '계약서 열람', 'by ' + maskPhone(s.phone));
  return {
    ok: true,
    contract: {
      id: row.contractId, siteName: row.siteName, status: row.status,
      payload: parseJson(row.payloadJson, {}),
      record: row.recordJson ? parseJson(row.recordJson, null) : null,
      sentAt: msOf(row.sentAt)
    }
  };
}

function apiSendContract(b) {
  if (!CONFIG.ADMIN_KEY) throw fail('admin_not_configured', '서버에 ADMIN_KEY 가 설정되지 않았습니다.');
  if (String(b.adminKey || '') !== CONFIG.ADMIN_KEY) throw fail('forbidden', '관리자 키가 일치하지 않습니다.');

  var phone = normPhone(b.phone), digits = digitsOf(phone);
  var siteName = String(b.siteName || '').trim();
  if (digits.length < 10) throw fail('invalid_phone', '받는 분 휴대폰 번호를 정확히 입력해 주세요.');
  if (!siteName) throw fail('invalid_site', '대상 사업장(매장명)을 입력해 주세요.');

  var payload = b.payload || {};
  payload.phone = phone; payload.site = siteName;
  if (!payload.no) payload.no = 'SP-' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyyMMdd') + '-' + randomToken(2).toUpperCase();
  payload.cid = payload.no;
  if (!payload.gab) payload.gab = {};
  if (!payload.gab.name || payload.gab.name === '[상호명]') payload.gab.name = siteName;
  if (!payload.gab.email && b.siteEmail) payload.gab.email = b.siteEmail;
  if (!payload.gab.tel) payload.gab.tel = phone;

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var site = readRows('sites').filter(function (r) { return r.phone === digits && r.name === siteName; })[0];
    if (!site) {
      append('sites', ['S' + randomToken(4).toUpperCase(), digits, siteName, String(b.siteBiz || ''), String(b.siteEmail || ''), nowIso()]);
    }
    append('contracts', [payload.no, digits, siteName, payload.title || '계약서', 'sent', nowIso(), '', '', '', '', JSON.stringify(payload), '', '', '']);
    logAudit(payload.no, digits, siteName, '계약서 발송', 'by admin');
  } finally { lock.releaseLock(); }

  var link = siteUrl() + '?cid=' + encodeURIComponent(payload.no);
  var to = String(b.siteEmail || (payload.gab && payload.gab.email) || '');
  if (isEmail(to)) {
    sendMail(to,
      '[아성투에버] ' + (payload.title || '계약서') + ' 도착 — 싸인패스',
      mailShell('전자계약서가 도착했습니다',
        '<p style="font-size:15px;color:#35463f;line-height:1.7"><b>' + esc(siteName) + '</b> 앞으로 아래 계약서가 발송되었습니다.</p>' +
        '<p style="font-size:13px;color:#5d6b64;margin-top:6px">계약번호 ' + esc(payload.no) + '</p>' +
        '<p style="margin:22px 0"><a href="' + link + '" style="display:inline-block;background:#0d2b22;color:#fff;text-decoration:none;padding:13px 26px;border-radius:999px;font-weight:700">계약서 확인하고 서명하기</a></p>' +
        '<p style="font-size:12px;color:#8b948d">휴대폰 번호(' + esc(phone) + ')로 로그인한 뒤 이메일 인증을 거쳐 서명합니다. 본인 계약이 아니라면 무시해 주세요.</p>'));
  }
  return { ok: true, id: payload.no, link: link };
}

/* ------------------------------------------------------------ 서명 이메일 OTP */

function apiOtpSend(b) {
  var s = requireSession(b);
  var email = String(b.email || '').trim().toLowerCase();
  var contractId = String(b.contractId || '');
  if (!isEmail(email)) throw fail('invalid_email', '인증번호를 받을 이메일을 정확히 입력해 주세요.');
  if (!contractId) throw fail('invalid_contract', '계약번호가 없습니다. 화면을 새로고침해 주세요.');

  var code = randomCode();
  var exp = new Date(Date.now() + CONFIG.OTP_TTL_MIN * 60000).toISOString();
  var old = readRows('signOtp').filter(function (r) { return r.contractId === contractId && r.email === email; });
  old.forEach(function (r) { deleteRow('signOtp', 'contractId', r.contractId, 'email', r.email); });
  append('signOtp', [contractId, email, hash(contractId + ':' + email + ':' + code), nowIso(), exp, 0, '']);
  logAudit(contractId, s.phone, '', '서명 인증번호 발송', maskEmail(email));

  sendMail(email,
    '[아성투에버] 싸인패스 서명 인증번호 ' + code,
    mailShell('전자계약 서명 인증번호',
      '<p style="font-size:15px;color:#35463f;line-height:1.7">' + esc(String(b.name || '')) + '님, 계약서 <b>' + esc(String(b.title || '')) + '</b>의 서명 인증번호입니다.</p>' +
      '<p style="margin:22px 0;font-size:34px;font-weight:800;letter-spacing:10px;color:#0d2b22">' + code + '</p>' +
      '<p style="font-size:13px;color:#5d6b64">유효시간 ' + CONFIG.OTP_TTL_MIN + '분 · 본인이 서명하지 않았다면 이 메일을 무시해 주세요.</p>'));

  return { ok: true, sentAt: Date.now(), expiresAt: exp, emailMasked: maskEmail(email) };
}

function apiOtpVerify(b) {
  var s = requireSession(b);
  var email = String(b.email || '').trim().toLowerCase();
  var contractId = String(b.contractId || '');
  var code = String(b.code || '').replace(/[^0-9]/g, '');
  var row = findRow('signOtp', 'contractId', contractId, 'email', email);
  if (!row) throw fail('no_code', '인증번호를 먼저 발송해 주세요.');
  if (new Date(row.expiresAt).getTime() < Date.now()) throw fail('expired_code', '인증번호 유효 시간이 지났습니다. 다시 발송해 주세요.');

  var attempts = Number(row.attempts || 0) + 1;
  if (attempts > CONFIG.MAX_OTP_ATTEMPTS) {
    deleteRow('signOtp', 'contractId', contractId, 'email', email);
    throw fail('too_many', '입력 횟수를 초과했습니다. 인증번호를 다시 발송해 주세요.');
  }
  if (hash(contractId + ':' + email + ':' + code) !== String(row.codeHash)) {
    updateRow('signOtp', 'contractId', contractId, { attempts: attempts }, 'email', email);
    throw fail('bad_code', '인증번호가 일치하지 않습니다. (' + attempts + '/' + CONFIG.MAX_OTP_ATTEMPTS + ')');
  }
  var at = nowIso();
  updateRow('signOtp', 'contractId', contractId, { verifiedAt: at }, 'email', email);
  logAudit(contractId, s.phone, '', '서명 인증번호 일치', maskEmail(email));
  return { ok: true, verifiedAt: msOf(at), issuedAt: msOf(row.issuedAt) };
}

/* ------------------------------------------------------------------ 체결 */

function apiComplete(b) {
  var s = requireSession(b);
  var record = b.record || {};
  var contractId = String(b.contractId || record.cid || record.no || '');
  if (!contractId) throw fail('invalid_contract', '계약번호가 없습니다.');
  if (!record.signer || !record.signer.name) throw fail('invalid_signer', '서명자 정보가 없습니다.');
  if (!record.signature || String(record.signature).indexOf('data:image/') !== 0) throw fail('invalid_signature', '자필 서명 이미지가 없습니다.');

  var email = String((record.otp && record.otp.email) || record.signer.email || '').toLowerCase();
  var otpRow = findRow('signOtp', 'contractId', contractId, 'email', email);
  if (!otpRow || !otpRow.verifiedAt) throw fail('otp_required', '이메일 인증을 마친 뒤 체결할 수 있습니다.');

  var row = findRow('contracts', 'contractId', contractId);
  if (row && row.phone !== s.phone) throw fail('forbidden', '이 계약서를 체결할 권한이 없습니다.');

  var siteName = row ? row.siteName : String(record.site || (b.payload && b.payload.site) || '미지정 사업장');
  record.site = siteName;
  record.no = contractId;
  record.phone = record.phone || normPhone(s.phone);

  var payload = row ? parseJson(row.payloadJson, {}) : (b.payload || {});
  var files = saveToDrive(siteName, contractId, payload, record);

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (row) {
      updateRow('contracts', 'contractId', contractId, {
        status: 'completed', completedAt: record.completedAt || nowIso(),
        signerName: record.signer.name, signerEmail: email,
        title: record.title || row.title, recordJson: JSON.stringify(record),
        hash: record.hash || '', folderUrl: files.folderUrl
      });
    } else {
      append('contracts', [contractId, normPhone(s.phone), siteName, record.title || '계약서', 'completed', nowIso(), nowIso(), record.completedAt || nowIso(),
        record.signer.name, email, JSON.stringify(payload), JSON.stringify(record), record.hash || '', files.folderUrl]);
    }
    logAudit(contractId, s.phone, siteName, '전자계약 체결', 'hash ' + String(record.hash || '').slice(0, 16) + '…');
    append('audit', [nowIso(), contractId, normPhone(s.phone), siteName, '보관 폴더 저장', files.folderUrl]);
  } finally { lock.releaseLock(); }

  // 사본 메일 (서명자 + 내부)
  var summary = '계약번호 ' + contractId + ' · ' + (record.title || '계약서') + ' · 체결 ' + (record.completedAt || nowIso());
  if (isEmail(email)) {
    sendMail(email, '[아성투에버] 전자계약 체결 완료 — ' + contractId,
      mailShell('전자계약이 체결되었습니다',
        '<p style="font-size:15px;color:#35463f;line-height:1.7">' + esc(record.signer.name) + '님의 전자서명이 완료되었습니다.</p>' +
        '<p style="font-size:13px;color:#5d6b64;margin-top:10px">' + esc(summary) + '</p>' +
        '<p style="font-size:12px;color:#8b948d;margin-top:12px">보관 폴더: ' + esc(siteName) + ' · 감사추적 해시 ' + esc(String(record.hash || '').slice(0, 32)) + '…</p>'));
  }
  if (CONFIG.ADMIN_EMAIL && isEmail(CONFIG.ADMIN_EMAIL)) {
    sendMail(CONFIG.ADMIN_EMAIL, '[싸인패스] 체결 — ' + siteName + ' / ' + contractId,
      mailShell('체결 알림',
        '<p style="font-size:14px;color:#35463f;line-height:1.8">' + esc(summary) + '<br/>서명자 ' + esc(record.signer.name) + ' · ' + esc(email) + '<br/>드라이브: ' + esc(files.folderUrl) + '</p>'));
  }

  return { ok: true, record: record, site: siteName, folderUrl: files.folderUrl, savedAt: Date.now(), server: 'live' };
}

/* --------------------------------------------------------------- Drive 보관 */

function saveToDrive(siteName, contractId, payload, record) {
  var root = getOrCreateFolder(CONFIG.ROOT_FOLDER, DriveApp.getRootFolder());
  var folder = getOrCreateFolder(safeName(siteName), root);
  var safeId = safeName(contractId);

  var sig = String(record.signature || '');
  var base64 = sig.indexOf(',') >= 0 ? sig.split(',')[1] : sig;
  if (base64) {
    var blob = Utilities.newBlob(Utilities.base64Decode(base64), 'image/png', safeId + '_자필서명.png');
    folder.createFile(blob);
  }
  folder.createFile(Utilities.newBlob(buildContractHtml(payload, record), 'text/html', safeId + '_계약서.html'));
  folder.createFile(Utilities.newBlob(JSON.stringify(record, null, 2), 'application/json', safeId + '_감사추적.json'));
  return { folderUrl: folder.getUrl(), folderName: folder.getName() };
}

function buildContractHtml(payload, record) {
  var m = payload || {};
  var parties =
    '<h3>갑 · 의뢰인</h3><p>' + esc((m.gab && m.gab.name) || '') + ' / 대표 ' + esc((m.gab && m.gab.ceo) || '') + ' / ' + esc((m.gab && m.gab.bizno) || '') + '</p>' +
    '<h3>을 · 대행사</h3><p>유한회사 아성투에버 / 대표이사 한성욱 / 769-81-00734</p>';
  var clauses = (m.clauses || []).map(function (c) {
    return '<section><h4>' + esc(c.no) + ' ' + esc(c.title) + '</h4><p style="white-space:pre-line">' + esc(c.body) + '</p></section>';
  }).join('');
  var events = (record.events || []).map(function (e) {
    return '<tr><td>' + esc(e.label) + '</td><td>' + esc(new Date(e.at).toISOString()) + '</td><td>' + esc(e.detail || '') + '</td></tr>';
  }).join('');
  return '<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>' + esc(record.no) + ' ' + esc(record.title) + '</title>' +
    '<style>body{font-family:"Malgun Gothic",sans-serif;max-width:820px;margin:40px auto;padding:0 28px;color:#16241f;line-height:1.7}' +
    'h1{font-size:22px;border-bottom:2px solid #0d2b22;padding-bottom:12px}h3{font-size:14px;margin:18px 0 4px;color:#a8853f}' +
    'h4{font-size:13.5px;margin:14px 0 4px}p{font-size:12.5px;margin:0 0 6px}section{border-bottom:1px dashed #ddd;padding-bottom:8px}' +
    'table{width:100%;border-collapse:collapse;font-size:11.5px;margin-top:12px}td{border-bottom:1px solid #eee;padding:6px 4px;vertical-align:top}' +
    '.sig{max-height:90px;border:1px solid #eee;margin-top:6px}.hash{font-family:monospace;font-size:10px;word-break:break-all;background:#f8f6f1;padding:8px}</style></head><body>' +
    '<h1>' + esc(record.title || '계약서') + '</h1>' +
    '<p>계약번호 ' + esc(record.no) + ' · 체결 ' + esc(record.completedAt || '') + ' (KST)</p>' +
    parties + clauses +
    '<h3>자필 확인</h3><p>“' + esc(record.typedPhrase || '') + '” — ' + esc(record.signer.name) + ' 직접 입력</p>' +
    '<p><img class="sig" src="' + esc(String(record.signature || '').slice(0, 400000)) + '" alt="자필 서명"></p>' +
    '<p>' + esc(record.signer.name) + ' (서명) · ' + esc(record.signer.email) + '</p>' +
    '<h3>감사추적</h3><table>' + events + '</table>' +
    '<p class="hash">SHA-256 ' + esc(record.hash || '') + '</p>' +
    '</body></html>';
}

/* -------------------------------------------------------------------- 공통 */

function ss() { return CONFIG.SHEET_ID ? SpreadsheetApp.openById(CONFIG.SHEET_ID) : SpreadsheetApp.getActiveSpreadsheet(); }

function sheetOf(name) {
  var s = ss();
  var sh = s.getSheetByName(name);
  if (!sh) {
    sh = s.insertSheet(name);
    sh.appendRow(SHEETS[name]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function readRows(name) {
  var sh = sheetOf(name);
  var values = sh.getDataRange().getValues();
  if (values.length < 2) return [];
  var head = values[0];
  return values.slice(1).filter(function (r) { return r.join('') !== ''; }).map(function (r) {
    var o = {};
    head.forEach(function (h, i) { o[h] = r[i]; });
    return o;
  });
}

function append(name, row) { sheetOf(name).appendRow(row); }

function findRow(name, key, value, key2, value2) {
  var head = sheetOf(name).getRange(1, 1, 1, sheetOf(name).getLastColumn()).getValues()[0];
  var rows = readRows(name);
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][key]) === String(value) && (key2 === undefined || String(rows[i][key2]) === String(value2))) {
      rows[i].__row = i + 2; rows[i].__head = head; return rows[i];
    }
  }
  return null;
}

function updateRow(name, key, value, patch, key2, value2) {
  var row = findRow(name, key, value, key2, value2);
  if (!row) return false;
  var head = row.__head;
  var range = sheetOf(name).getRange(row.__row, 1, 1, head.length);
  var current = range.getValues()[0];
  Object.keys(patch).forEach(function (k) {
    var idx = head.indexOf(k);
    if (idx >= 0) current[idx] = patch[k];
  });
  range.setValues([current]);
  return true;
}

function deleteRow(name, key, value, key2, value2) {
  var row = findRow(name, key, value, key2, value2);
  if (!row) return false;
  sheetOf(name).deleteRow(row.__row);
  return true;
}

function logAudit(contractId, phone, siteName, eventName, detail) {
  try { append('audit', [nowIso(), contractId, phone || '', siteName || '', eventName, detail || '']); } catch (e) {}
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function fail(code, message) { var e = new Error(message); e.code = code; return e; }

function nowIso() { return new Date().toISOString(); }
function msOf(v) { if (!v) return 0; var t = new Date(v).getTime(); return isNaN(t) ? 0 : t; }

function digitsOf(v) { return String(v || '').replace(/[^0-9]/g, ''); }
function normPhone(v) {
  var d = digitsOf(v);
  if (d.length === 11) return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7);
  if (d.length === 10) return d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6);
  return String(v || '');
}
function maskPhone(v) { var d = digitsOf(v); return d.length >= 7 ? d.slice(0, 3) + '-****-' + d.slice(-4) : '***'; }
function maskEmail(e) {
  e = String(e || ''); var at = e.indexOf('@');
  if (at < 1) return e;
  return e.slice(0, Math.min(2, at)) + '****' + e.slice(at);
}
function isEmail(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(e || '')); }

function hash(str) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(str), Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 0xFF).toString(16)).slice(-2); }).join('');
}
function randomToken(len) {
  var s = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  return s.slice(0, len || 24);
}
function randomCode() {
  var h = Utilities.getUuid().replace(/-/g, '');
  var n = parseInt(h.slice(0, 8), 16) % 1000000;
  return ('000000' + n).slice(-6);
}
function parseJson(s, fallback) { try { return JSON.parse(s); } catch (e) { return fallback; } }

function safeName(s) { return String(s || '미지정').replace(/[\\/:*?"<>|]/g, '_').slice(0, 80); }

function getOrCreateFolder(name, parent) {
  var it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

function siteUrl() {
  var u = String(CONFIG.SITE_URL || '');
  if (!u) { try { u = ScriptApp.getService().getUrl() || ''; } catch (e) { u = ''; } }
  return u;
}

function sendMail(to, subject, html) {
  try {
    MailApp.sendEmail({ to: to, subject: subject, htmlBody: html, name: CONFIG.MAIL_FROM_NAME });
  } catch (e) {
    logAudit('', '', '', '메일 발송 실패', to + ' / ' + e.message);
    throw fail('mail_failed', '메일 발송에 실패했습니다: ' + e.message);
  }
}

function mailShell(title, body) {
  return '<div style="font-family:\'Malgun Gothic\',sans-serif;background:#f8f6f1;padding:28px">' +
    '<div style="max-width:520px;margin:0 auto;background:#fff;border:1px solid #e3ded2;border-radius:14px;overflow:hidden">' +
    '<div style="background:#0d2b22;color:#e3cfa3;padding:18px 24px;font-size:12px;letter-spacing:3px;font-weight:700">ASUNG TWOEVER · SIGN PASS</div>' +
    '<div style="padding:26px 24px">' +
    '<h2 style="margin:0 0 14px;font-size:18px;color:#0d2b22">' + title + '</h2>' + body +
    '</div><div style="padding:14px 24px;background:#fbf9f3;color:#8b948d;font-size:11px">유한회사 아성투에버 · 대표이사 한성욱 · 010-2829-2837</div>' +
    '</div></div>';
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
  });
}

/* ------------------------------------------------------- 최초 1회 준비(선택) */

/** 스프레드시트에 필요한 시트를 미리 만들고 ADMIN_KEY 상태를 확인합니다. */
function setup() {
  Object.keys(SHEETS).forEach(function (n) { sheetOf(n); });
  var s = ss();
  s.setSpreadsheetTimeZone('Asia/Seoul');
  Logger.log('시트 준비 완료: ' + s.getUrl());
  Logger.log('ADMIN_KEY 설정됨: ' + (!!CONFIG.ADMIN_KEY));
}
