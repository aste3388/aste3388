/* ==========================================================================
   아성 싸인패스 (Sign Pass) — API 계층
   --------------------------------------------------------------------------
   · 실서비스  : Google Apps Script 웹앱(CONFIG.gasUrl)과 통신합니다.
   · 체험 모드 : 서버가 없을 때 이 브라우저(localStorage)에서만 흐름을 재현합니다.
                 실제 거래처 정보·계약 데이터는 코드에 넣지 않습니다(샘플 1건은 가상).
   · 보안 원칙 : 휴대폰 번호 + PIN 만으로는 열리지 않고, 등록 이메일 OTP까지
                 통과해야 세션 토큰이 발급됩니다. 사업장·계약서는 그 토큰으로만 조회합니다.
   ========================================================================== */
(function (global) {
  "use strict";

  var CONFIG = {
    gasUrl: "",          // 예: "https://script.google.com/macros/s/AKfy.../exec"
    adminKey: "",        // 기본 관리자 키(비워 두면 관리자 화면에서 입력)
    otpTtlMin: 10,
    sessionHours: 12,
    tz: "Asia/Seoul"
  };

  /* ---------------------------------------------------------------- 기본 계약서
     아성투에버 통합 마케팅 대행 계약서 (표준 기본 양식 v1.0)
     금색 [ ] 항목은 체결 전에 확정 기재합니다. 상대방 정보는 절대 하드코딩하지 않습니다. */
  var DEFAULT_CONTRACT = {
    v: 1,
    title: "아성투에버 통합 마케팅 대행 계약서",
    ver: "표준 기본 양식 v1.0",
    no: "",
    date: "",
    phone: "",
    site: "",
    siteNo: "",
    period: "[계약기간]",
    amount: "[계약금액]",
    gab: {
      name: "[상호명]",
      ceo: "[대표자명]",
      bizno: "[사업자번호]",
      addr: "[주소]",
      tel: "[연락처]",
      email: "[이메일]"
    },
    eul: {
      name: "유한회사 아성투에버",
      ceo: "한성욱",
      bizno: "769-81-00734",
      addr: "인천광역시 연수구 컨벤시아대로 165, 26층 브이514호 (송도동, 포스코타워-송도)",
      tel: "010-2829-2837",
      email: "aste3388@naver.com",
      staff: "피클(Pickle) 마케팅 지원 사업부 김가온 대리"
    },
    clauses: [
      { no: "제1조", title: "목적", key: false, body: "본 계약은 갑이 운영하는 매장([상호명])의 통합 마케팅 대행과 관련하여 갑과 을의 권리·의무를 정함을 목적으로 한다." },
      { no: "제2조", title: "과업 범위", key: true, body: "① 을이 수행하는 과업은 다음 각 호와 같다.\n1. 네이버 플레이스 광고 최적화 세팅 후 광고 실행(광고 집행비는 갑 부담, 실비 별도)\n2. 리뷰노트 등 체험단 모집 및 신청 블로거 품질 지수 검수·보고\n3. 점주 피클(Pickle) 연동 OSMU 1일 1메인 홍보 실행(메인 블로그 1건을 인스타그램 릴스·네이버 클립·스레드·당근 비즈프로필로 변환 발행)\n② 각 호의 세부 내용·제공량·일정은 별도 「통합 마케팅 실행 계획서」(2페이지)에 따르며, 변경은 당사자의 서면 합의로 한다." },
      { no: "제3조", title: "대금 지급", key: true, body: "① 갑은 을에게 월 대행료 금 [계약금액]원(부가가치세 별도)을 매월 서비스 개시일 전일까지 선불로 지급한다.\n② 입금 계좌: NH농협은행 355-0053-2515-23(예금주 유한회사 아성투에버).\n③ 부가가치세는 을이 세금계산서를 발행하여 정산한다.\n④ 지급이 7일 이상 지체된 때에는 을은 최고 후 서비스 제공을 중단할 수 있으며, 그 기간의 대행료는 감액하지 않는다." },
      { no: "제4조", title: "갑의 협조", key: false, body: "① 갑은 네이버 스마트플레이스 관리자 권한, 메뉴·가격·영업시간 등 매장 정보와 사진·영상 자료를 을에게 제공한다.\n② 갑은 점주 본인 피클(Pickle) 설치·가입, 양측 피클 연락처 등록 및 계정 연동(보안 카드 저장)에 협조한다.\n③ 갑은 체험단의 방문에 응대하고 을이 안내한 제공 메뉴와 방문 가능 시간을 준수한다.\n④ 갑의 자료 제공·승인 지연 시 일정은 그 기간만큼 순연된다." },
      { no: "제5조", title: "비밀유지", key: false, body: "당사자는 계약 이행 중 알게 된 상대방의 영업비밀·고객정보·계약조건을 제3자에게 공개하거나 목적 외로 사용하지 않으며, 이 의무는 계약 종료 후 3년간 존속한다. 법령에 따라 공개가 요구되는 경우에는 미리 상대방에게 통지한다." },
      { no: "제6조", title: "성과 미보장 및 면책", key: true, body: "① 을은 매출·방문자 수·검색 순위·리뷰 수 등 특정 성과를 보장하지 아니한다. 성과는 플랫폼 정책과 알고리즘, 경쟁 매장, 상권 및 갑의 운영에 따라 달라진다.\n② 을은 선량한 관리자의 주의의무로 과업을 수행하며 고의·중과실이 없는 한 책임을 지지 아니한다.\n③ 광고 집행비, 체험단 제공 메뉴·식사, 인쇄·우편 등 실비는 갑이 부담한다." },
      { no: "제7조", title: "중도 해지 및 환불", key: true, body: "① 어느 당사자든 상대방에게 30일 전 서면으로 통지하여 본 계약을 해지할 수 있다.\n② 이미 착수·제공된 용역분의 대행료는 환불되지 아니하며, 선불 대행료 중 잔여 기간분은 일할 계산하여 해지일로부터 7영업일 내 정산·환불한다.\n③ 갑의 귀책사유(자료 미제공·계정 연동 거부 등)로 과업이 진행되지 못한 기간은 환불 대상에서 제외한다." },
      { no: "제8조", title: "기타", key: false, body: "① 당사자는 「정보통신망법」·「표시광고법」 및 플랫폼 정책을 준수하고 허위·과장 후기와 대가성 미표시 행위를 하지 아니한다.\n② 정하지 아니한 사항은 관계 법령과 상관례에 따르며, 분쟁은 을 본점 소재지를 관할하는 법원에 제기한다.\n③ 본 계약서는 2부를 작성하여 각 1부씩 보관하고, 서명·날인한 때부터 효력이 발생한다." }
    ],
    notices: [
      { title: "광고비 실비 별도", body: "네이버 플레이스 광고(CPC) 집행비는 월 대행료에 포함되지 않으며 갑이 별도 부담합니다. 월 광고 예산과 결제 수단은 착수 전에 확정합니다." },
      { title: "순위·성과 미보장", body: "플랫폼 정책·알고리즘 변경, 경쟁 매장, 상권 변화에 따라 노출·순위·매출은 달라지며, 을은 특정 순위·매출·리뷰 수를 보장하지 않습니다(제6조)." },
      { title: "점주 계정 연동 협조 의무", body: "갑은 점주 본인 피클 설치 및 양측 피클 연락처 등록, 스마트플레이스 관리자 권한 위임, 계정 연동에 협조해야 하며, 미협조로 인한 지연·미집행은 을의 책임이 아닙니다." },
      { title: "중도 해지·환불 기준", body: "30일 전 서면 통지로 해지할 수 있고, 착수·제공 완료된 용역분은 환불되지 않으며 잔여 기간분만 일할 계산하여 정산합니다(제7조)." }
    ],
    special: "",
    phrase: "위 내용을 정확히 이해하고 숙지하였음",
    cid: ""
  };

  /* ------------------------------------------------------------------ 유틸 */
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function canon(v) {
    if (Array.isArray(v)) return v.map(canon);
    if (v && typeof v === "object") { var o = {}; Object.keys(v).sort().forEach(function (k) { o[k] = canon(v[k]); }); return o; }
    return v;
  }
  function same(a, b) { return JSON.stringify(canon(a)) === JSON.stringify(canon(b)); }

  function normalizePhone(v) {
    var d = String(v || "").replace(/[^0-9]/g, "");
    if (d.length === 11) return d.slice(0, 3) + "-" + d.slice(3, 7) + "-" + d.slice(7);
    if (d.length === 10) return d.slice(0, 3) + "-" + d.slice(3, 6) + "-" + d.slice(6);
    return String(v || "").trim();
  }
  function phoneDigits(v) { return String(v || "").replace(/[^0-9]/g, ""); }

  function maskEmail(e) {
    e = String(e || "");
    var at = e.indexOf("@");
    if (at < 1) return e || "—";
    var id = e.slice(0, at), dom = e.slice(at + 1);
    var head = id.slice(0, Math.min(2, id.length));
    return head + new Array(Math.max(2, id.length - head.length + 1)).join("*") + "@" + dom;
  }

  function randomCode() {
    var a = new Uint32Array(1);
    (global.crypto || global.msCrypto).getRandomValues(a);
    return String(a[0] % 1000000).padStart(6, "0");
  }
  function randomToken(len) {
    var bytes = new Uint8Array(len || 24);
    (global.crypto || global.msCrypto).getRandomValues(bytes);
    return Array.prototype.map.call(bytes, function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
  }
  function b64urlEncode(str) {
    var bytes = new TextEncoder().encode(str), bin = "";
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function b64urlDecode(s) {
    s = String(s || "").replace(/-/g, "+").replace(/_/g, "/");
    while (s.length % 4) s += "=";
    var bin = atob(s), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  function sha256hex(str) {
    if (!global.crypto || !global.crypto.subtle) return Promise.resolve(simpleHash(str));
    return global.crypto.subtle.digest("SHA-256", new TextEncoder().encode(str)).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
    });
  }
  function simpleHash(str) { // crypto.subtle 이 없는 환경(http)용 대체 해시 — 증거용으로는 부적합
    var h1 = 0x811c9dc5, h2 = 0x1000193;
    for (var i = 0; i < str.length; i++) {
      h1 ^= str.charCodeAt(i); h1 = (h1 * 0x01000193) >>> 0;
      h2 = ((h2 << 5) + h2 + str.charCodeAt(i)) >>> 0;
    }
    return ("00000000" + h1.toString(16)).slice(-8) + ("00000000" + h2.toString(16)).slice(-8);
  }

  function SPError(code, message) {
    var e = new Error(message || code);
    e.code = code || "error";
    return e;
  }

  /* -------------------------------------------------------------- 계약 코덱 */
  function fillPlaceholders(text, m) {
    if (!text) return "";
    var map = {
      "[상호명]": m.gab && m.gab.name ? m.gab.name : "",
      "[대표자명]": m.gab && m.gab.ceo ? m.gab.ceo : "",
      "[사업자번호]": m.gab && m.gab.bizno ? m.gab.bizno : "",
      "[주소]": m.gab && m.gab.addr ? m.gab.addr : "",
      "[연락처]": m.gab && m.gab.tel ? m.gab.tel : "",
      "[이메일]": m.gab && m.gab.email ? m.gab.email : "",
      "[계약기간]": m.period || "",
      "[계약금액]": amountText(m.amount)
    };
    return String(text).replace(/\[(상호명|대표자명|사업자번호|주소|연락처|이메일|계약기간|계약금액)\]/g, function (k) { return map[k] != null ? map[k] : k; });
  }

  function amountText(v) {
    var d = String(v == null ? "" : v).replace(/[^0-9]/g, "");
    return d ? Number(d).toLocaleString("ko-KR") : String(v || "");
  }

  function summaryRows(m) {
    return [
      { k: "계약 형태", v: "통합 마케팅 대행 계약 (월 단위) · 매장 1개 기준" },
      { k: "계약 기간", v: (m.period || "[계약기간]") + " · 만료 30일 전 통지 없으면 1개월 자동 연장" },
      { k: "월 대행료", v: "금 " + amountText(m.amount) + "원 (부가가치세 별도) · 부가세 포함 시 별도 협의" },
      { k: "입금 계좌", v: "NH농협은행 355-0053-2515-23 · 예금주 유한회사 아성투에버" },
      { k: "과업 범위", v: "① 플레이스 광고 최적화 세팅 후 광고 실행(월 광고비 실비 별도) ② 리뷰노트 체험단 모집·블로그 품질 지수 검수 ③ 점주 피클 연동 OSMU 1일 1메인 홍보 실행" },
      { k: "별도 실비", v: "플레이스 광고 집행비(CPC), 체험단 제공 메뉴·식사, 인쇄·우편 등 실비는 갑 부담" }
    ];
  }

  function expandContract(obj) { // 짧은 키 → 표준 모델
    var m = clone(DEFAULT_CONTRACT);
    if (!obj || typeof obj !== "object") return m;
    if (obj.clauses) { m = Object.assign(m, clone(obj)); return normalize(m); }
    if (obj.t) m.title = obj.t;
    if (obj.n) m.no = obj.n;
    if (obj.d) m.date = obj.d;
    if (obj.p) m.phone = obj.p;
    if (obj.s) m.site = obj.s;
    if (obj.sn) m.siteNo = obj.sn;
    if (obj.per) m.period = obj.per;
    if (obj.amt) m.amount = obj.amt;
    if (obj.vv) m.ver = obj.vv;
    if (obj.g) Object.keys(obj.g).forEach(function (k) { if (k in m.gab) m.gab[k] = obj.g[k]; });
    if (obj.e) Object.keys(obj.e).forEach(function (k) { if (k in m.eul) m.eul[k] = obj.e[k]; });
    if (obj.cl && obj.cl.length) m.clauses = obj.cl.map(function (c) { return { no: c.no || c.n || "", title: c.title || c.t || "", body: c.body || c.b || "", key: !!(c.key != null ? c.key : c.k) }; });
    if (obj.nt && obj.nt.length) m.notices = obj.nt.map(function (x) { return { title: x.title || x.t || "", body: x.body || x.b || "" }; });
    if (obj.sp) m.special = obj.sp;
    if (obj.cid) m.cid = obj.cid;
    return normalize(m);
  }

  function normalize(m) {
    var d = DEFAULT_CONTRACT;
    if (!Array.isArray(m.clauses) || !m.clauses.length) m.clauses = clone(d.clauses);
    m.clauses.forEach(function (c) { c.key = !!c.key; });
    if (!Array.isArray(m.notices)) m.notices = clone(d.notices);
    m.gab = Object.assign({}, d.gab, m.gab || {});
    m.eul = Object.assign({}, d.eul, m.eul || {});
    if (!m.phrase) m.phrase = d.phrase;
    return m;
  }

  function compactContract(m) {
    var d = DEFAULT_CONTRACT, o = {};
    if (m.title !== d.title) o.t = m.title;
    if (m.no) o.n = m.no;
    if (m.date) o.d = m.date;
    if (m.phone) o.p = m.phone;
    if (m.site) o.s = m.site;
    if (m.siteNo) o.sn = m.siteNo;
    if (m.period && m.period !== d.period) o.per = m.period;
    if (m.amount && m.amount !== d.amount) o.amt = String(m.amount);
    if (m.ver && m.ver !== d.ver) o.vv = m.ver;
    var g = {};
    Object.keys(d.gab).forEach(function (k) { if ((m.gab[k] || "") !== (d.gab[k] || "")) g[k] = m.gab[k]; });
    if (Object.keys(g).length) o.g = g;
    var e = {};
    Object.keys(d.eul).forEach(function (k) { if ((m.eul[k] || "") !== (d.eul[k] || "")) e[k] = m.eul[k]; });
    if (Object.keys(e).length) o.e = e;
    if (!same(m.clauses, d.clauses)) o.cl = m.clauses;
    if (!same(m.notices, d.notices)) o.nt = m.notices;
    if (m.special) o.sp = m.special;
    if (m.cid) o.cid = m.cid;
    return o;
  }

  function encodeContract(m) { return b64urlEncode(JSON.stringify(compactContract(m))); }

  function decodeContract(s) {
    if (!s) return normalize(clone(DEFAULT_CONTRACT));
    s = String(s).trim();
    var json;
    if (s.charAt(0) === "{") json = s;
    else { try { json = b64urlDecode(s); } catch (e) { json = decodeURIComponent(s); } }
    try { return expandContract(JSON.parse(json)); }
    catch (e) { throw SPError("bad_link", "계약서 링크를 읽을 수 없습니다. 링크가 잘리지 않았는지 확인해 주세요."); }
  }

  /* --------------------------------------------------------------- 저장소 */
  var LSK = "signpass.v2";
  function loadDB() {
    try {
      var raw = localStorage.getItem(LSK);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return { users: {}, sites: [], contracts: [], pending: {}, sessions: {}, otp: {} };
  }
  function saveDB(db) { localStorage.setItem(LSK, JSON.stringify(db)); }
  function cleanup(db) {
    var now = Date.now();
    Object.keys(db.pending).forEach(function (t) { if (db.pending[t].exp < now) delete db.pending[t]; });
    Object.keys(db.sessions).forEach(function (t) { if (db.sessions[t].exp < now) delete db.sessions[t]; });
  }

  /* ------------------------------------------------------------ 세션 보관 */
  var SESSION_KEY = "signpass.session.v2";
  function getSession() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch (e) { return null; }
  }
  function setSession(s) { localStorage.setItem(SESSION_KEY, JSON.stringify(s)); }
  function clearSession() { localStorage.removeItem(SESSION_KEY); }

  /* ---------------------------------------------------------------- 전송 */
  function gas(action, data) {
    if (!CONFIG.gasUrl) return Promise.reject(SPError("no_server", "서버가 연결되지 않았습니다."));
    var ctrl = new AbortController(), timer = setTimeout(function () { ctrl.abort(); }, 25000);
    return fetch(CONFIG.gasUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(Object.assign({ action: action }, data || {})),
      redirect: "follow",
      signal: ctrl.signal
    }).then(function (res) {
      clearTimeout(timer);
      if (!res.ok) throw SPError("http_" + res.status, "서버 응답 오류(" + res.status + ")입니다. 잠시 후 다시 시도해 주세요.");
      return res.text();
    }).then(function (txt) {
      var j;
      try { j = JSON.parse(txt); }
      catch (e) { throw SPError("bad_response", "서버 응답을 해석할 수 없습니다. Apps Script 배포 설정(액세스: 모든 사용자)을 확인해 주세요."); }
      if (!j.ok) throw SPError(j.code || "error", j.message || "요청을 처리하지 못했습니다.");
      return j;
    }).catch(function (err) {
      clearTimeout(timer);
      if (err && err.name === "AbortError") throw SPError("timeout", "서버 응답이 지연되고 있습니다. 잠시 후 다시 시도해 주세요.");
      throw err;
    });
  }

  function isLive() { return !!CONFIG.gasUrl; }
  function guard(fn) { try { return Promise.resolve(fn()); } catch (e) { return Promise.reject(e); } }

  /* ================================ 인증 (2중 잠금) ================================
     [1단계] 휴대폰 번호 + PIN  →  등록 이메일로 6자리 OTP 발송 (pendingToken)
     [2단계] OTP 일치          →  세션 토큰 발급 → 그때부터 사업장/계약서 조회 가능 */
  function authStart(kind, opt) {
    var phone = normalizePhone(opt.phone);
    var digits = phoneDigits(phone);
    if (digits.length < 10) return Promise.reject(SPError("invalid_phone", "휴대폰 번호를 정확히 입력해 주세요."));
    var pin = String(opt.pin || "");
    if (!/^[0-9]{4,6}$/.test(pin)) return Promise.reject(SPError("invalid_pin", "비밀번호(PIN)는 숫자 4~6자리로 입력해 주세요."));

    if (isLive()) {
      return gas(kind === "signup" ? "signupStart" : "loginStart", {
        phone: phone, digits: digits, pin: pin, name: opt.name || "", email: opt.email || "", ua: navigator.userAgent
      });
    }

    /* ---- 체험 모드 ---- */
    var db = loadDB(); cleanup(db);
    var u = db.users[digits];
    if (kind === "signup") {
      if (u) return Promise.reject(SPError("exists", "이미 등록된 번호입니다. 로그인해 주세요."));
      var email = String(opt.email || "").trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return Promise.reject(SPError("invalid_email", "인증번호를 받을 이메일을 정확히 입력해 주세요."));
      if (!opt.name) return Promise.reject(SPError("invalid_name", "대표자 성명을 입력해 주세요."));
      u = db.users[digits] = { phone: phone, name: opt.name.trim(), email: email, salt: randomToken(8), createdAt: Date.now(), fails: 0 };
    } else {
      if (!u) return Promise.reject(SPError("no_account", "등록된 번호가 아닙니다. 처음이시면 ‘최초 1회 PIN 설정’으로 가입해 주세요."));
      if (u.lockUntil && u.lockUntil > Date.now()) return Promise.reject(SPError("locked", "입력 횟수를 초과했습니다. 잠시 후 다시 시도해 주세요."));
    }
    var pinHash = simpleHash(u.salt + ":" + pin);
    if (kind === "signup") {
      u.pinHash = pinHash;
    } else if (pinHash !== u.pinHash) {
      u.fails = (u.fails || 0) + 1;
      if (u.fails >= 5) { u.lockUntil = Date.now() + 10 * 60 * 1000; u.fails = 0; }
      saveDB(db);
      return Promise.reject(SPError("bad_pin", "비밀번호가 일치하지 않습니다."));
    }
    var token = randomToken(16), code = randomCode();
    db.pending[token] = { kind: kind, phone: phone, digits: digits, codeHash: simpleHash(code), exp: Date.now() + CONFIG.otpTtlMin * 60 * 1000, attempts: 0 };
    u.fails = 0;
    saveDB(db);
    return Promise.resolve({ ok: true, pendingToken: token, emailMasked: maskEmail(u.email), demoCode: code });
  }

  function authVerify(opt) {
    var token = opt.pendingToken, code = String(opt.code || "").replace(/[^0-9]/g, "");
    if (!token) return Promise.reject(SPError("no_pending", "인증을 다시 시작해 주세요."));
    if (code.length !== 6) return Promise.reject(SPError("invalid_code", "6자리 인증번호를 입력해 주세요."));

    if (isLive()) {
      return gas("loginVerify", { pendingToken: token, code: code, ua: navigator.userAgent }).then(function (r) {
        setSession({ token: r.token, user: r.user, exp: r.expiresAt || (Date.now() + CONFIG.sessionHours * 3600 * 1000) });
        return r;
      });
    }

    var db = loadDB(); cleanup(db);
    var p = db.pending[token];
    if (!p) return Promise.reject(SPError("expired", "인증 시간이 지났습니다. 인증번호를 다시 받아 주세요."));
    p.attempts = (p.attempts || 0) + 1;
    if (p.attempts > 5) { delete db.pending[token]; saveDB(db); return Promise.reject(SPError("too_many", "입력 횟수를 초과했습니다. 처음부터 다시 시도해 주세요.")); }
    if (simpleHash(code) !== p.codeHash) { saveDB(db); return Promise.reject(SPError("bad_code", "인증번호가 일치하지 않습니다. (" + p.attempts + "/5)")); }
    delete db.pending[token];
    var u = db.users[p.digits];
    if (!u) { saveDB(db); return Promise.reject(SPError("no_account", "계정을 찾을 수 없습니다.")); }
    var st = randomToken(24), exp = Date.now() + CONFIG.sessionHours * 3600 * 1000;
    db.sessions[st] = { phone: u.phone, digits: p.digits, exp: exp, ua: navigator.userAgent, at: Date.now() };
    u.lastLoginAt = Date.now();
    saveDB(db);
    var sess = { token: st, user: { phone: u.phone, name: u.name, email: u.email }, exp: exp };
    setSession(sess);
    return Promise.resolve({ ok: true, token: st, user: sess.user, expiresAt: exp, sites: demoListSites(db, p.digits) });
  }

  function demoListSites(db, digits) {
    return db.sites.filter(function (s) { return s.digits === digits; }).map(function (s) { return { id: s.id, name: s.name, bizno: s.bizno, email: s.email }; });
  }

  function requireSession() {
    var s = getSession();
    if (!s || !s.token) throw SPError("no_session", "로그인이 필요합니다.");
    if (s.exp && s.exp < Date.now()) { clearSession(); throw SPError("session_expired", "로그인 유효 시간이 지났습니다. 다시 인증해 주세요."); }
    return s;
  }

  /* ================================ 사업장 ================================ */
  function listSites() {
    return guard(function () {
      if (isLive()) return gas("listSites", { token: requireSession().token });
      var s = getSession(); if (!s) return [];
      var db = loadDB();
      return demoListSites(db, phoneDigits(s.user.phone));
    });
  }

  function addSite(site) {
    var name = String(site.name || "").trim();
    if (!name) return Promise.reject(SPError("invalid_site", "사업장(매장명)을 입력해 주세요."));
    if (isLive()) return guard(function () { return gas("addSite", { token: requireSession().token, name: name, bizno: site.bizno || "", email: site.email || "" }); });
    var s, db, digits;
    try { s = requireSession(); db = loadDB(); digits = phoneDigits(s.user.phone); } catch (e) { return Promise.reject(e); }
    if (db.sites.some(function (x) { return x.digits === digits && x.name === name; })) return Promise.reject(SPError("exists_site", "이미 등록된 사업장입니다."));
    db.sites.push({ id: "site_" + randomToken(5), digits: digits, phone: s.user.phone, name: name, bizno: site.bizno || "", email: site.email || "", createdAt: Date.now() });
    saveDB(db);
    return Promise.resolve({ ok: true, sites: demoListSites(db, digits) });
  }

  /* ================================ 계약서 ================================ */
  function listContracts() {
    if (isLive()) return guard(function () { return gas("listContracts", { token: requireSession().token }); });
    var s, db, digits;
    try { s = requireSession(); db = loadDB(); digits = phoneDigits(s.user.phone); } catch (e) { return Promise.reject(e); }
    var rows = db.contracts.filter(function (c) { return c.digits === digits; }).map(function (c) {
      return { id: c.id, siteId: c.siteId, siteName: c.siteName, title: c.payload.title, status: c.status, sentAt: c.sentAt, completedAt: c.completedAt, signerName: c.record && c.record.signer ? c.record.signer.name : "" };
    }).sort(function (a, b) { return (b.sentAt || 0) - (a.sentAt || 0); });
    return Promise.resolve({ ok: true, contracts: rows, sites: demoListSites(db, digits) });
  }

  function getContract(id) {
    if (isLive()) return guard(function () { return gas("getContract", { token: requireSession().token, id: id }); });
    var s, db, digits;
    try { s = requireSession(); db = loadDB(); digits = phoneDigits(s.user.phone); } catch (e) { return Promise.reject(e); }
    var c = db.contracts.filter(function (x) { return x.id === id && x.digits === digits; })[0];
    if (!c) return Promise.reject(SPError("not_found", "계약서를 찾을 수 없습니다."));
    c.openedAt = c.openedAt || Date.now();
    saveDB(db);
    return Promise.resolve({ ok: true, contract: { id: c.id, siteName: c.siteName, status: c.status, payload: c.payload, record: c.record || null, sentAt: c.sentAt } });
  }

  function sendContract(opt) {
    var phone = normalizePhone(opt.phone), siteName = String(opt.siteName || "").trim();
    if (phoneDigits(phone).length < 10) return Promise.reject(SPError("invalid_phone", "받는 분 휴대폰 번호를 정확히 입력해 주세요."));
    if (!siteName) return Promise.reject(SPError("invalid_site", "대상 사업장(매장명)을 입력해 주세요."));
    var payload = clone(opt.payload);
    payload.phone = phone; payload.site = siteName;
    if (opt.siteBiz) payload.siteNo = opt.siteBiz;
    if (!payload.gab.name || payload.gab.name === "[상호명]") payload.gab.name = siteName;
    if (!payload.gab.email) payload.gab.email = opt.siteEmail || "";
    if (!payload.gab.tel) payload.gab.tel = phone;

    if (isLive()) {
      return gas("sendContract", {
        token: (getSession() || {}).token || "",
        adminKey: opt.adminKey || CONFIG.adminKey,
        phone: phone, siteName: siteName, siteBiz: opt.siteBiz || "", siteEmail: opt.siteEmail || "",
        payload: payload
      });
    }

    var db = loadDB();
    var digits = phoneDigits(phone);
    var site = db.sites.filter(function (x) { return x.digits === digits && x.name === siteName; })[0];
    if (!site) {
      site = { id: "site_" + randomToken(5), digits: digits, phone: phone, name: siteName, bizno: opt.siteBiz || "", email: opt.siteEmail || "", createdAt: Date.now() };
      db.sites.push(site);
    }
    var id = payload.no || ("SP-" + new Date().toISOString().slice(0, 10).replace(/-/g, "") + "-" + randomToken(2).toUpperCase());
    payload.no = id; payload.cid = id; payload.site = siteName; payload.phone = phone;
    db.contracts = db.contracts.filter(function (c) { return c.id !== id; });
    db.contracts.push({ id: id, digits: digits, phone: phone, siteId: site.id, siteName: siteName, payload: payload, status: "sent", sentAt: Date.now(), record: null });
    saveDB(db);
    return Promise.resolve({ ok: true, id: id, link: linkFor(payload), mode: "demo" });
  }

  function linkFor(payload) {
    var u = new URL(global.location.href);
    u.search = "";
    u.hash = "";
    u.pathname = u.pathname.replace(/[^/]*$/, "");
    u.searchParams.set("c", encodeContract(payload));
    return u.toString();
  }
  function shortLink(cid) {
    var u = new URL(global.location.href);
    u.search = ""; u.hash = "";
    u.pathname = u.pathname.replace(/[^/]*$/, "");
    u.searchParams.set("cid", cid);
    return u.toString();
  }

  /* ============================== 서명 이메일 OTP ============================== */
  function otpSend(opt) {
    var email = String(opt.email || "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return Promise.reject(SPError("invalid_email", "인증번호를 받을 이메일을 정확히 입력해 주세요."));
    if (isLive()) return guard(function () { return gas("otpSend", { token: requireSession().token, contractId: opt.contractId || "", email: email, name: opt.name || "", title: opt.title || "" }); });

    var db = loadDB(); cleanup(db);
    var key = (opt.contractId || "local") + "|" + email.toLowerCase();
    var code = randomCode();
    db.otp[key] = { codeHash: simpleHash(code), exp: Date.now() + CONFIG.otpTtlMin * 60 * 1000, attempts: 0, issuedAt: Date.now() };
    saveDB(db);
    return Promise.resolve({ ok: true, demoCode: code, sentAt: Date.now(), emailMasked: maskEmail(email) });
  }

  function otpVerify(opt) {
    var email = String(opt.email || "").trim().toLowerCase();
    var code = String(opt.code || "").replace(/[^0-9]/g, "");
    if (isLive()) return guard(function () { return gas("otpVerify", { token: requireSession().token, contractId: opt.contractId || "", email: email, code: code }); });

    var db = loadDB(); cleanup(db);
    var key = (opt.contractId || "local") + "|" + email;
    var rec = db.otp[key];
    if (!rec) return Promise.reject(SPError("no_code", "인증번호를 먼저 발송해 주세요."));
    if (rec.exp < Date.now()) return Promise.reject(SPError("expired_code", "인증번호 유효 시간이 지났습니다. 다시 발송해 주세요."));
    rec.attempts = (rec.attempts || 0) + 1;
    if (rec.attempts > 5) { delete db.otp[key]; saveDB(db); return Promise.reject(SPError("too_many", "입력 횟수를 초과했습니다. 인증번호를 다시 발송해 주세요.")); }
    if (simpleHash(code) !== rec.codeHash) { saveDB(db); return Promise.reject(SPError("bad_code", "인증번호가 일치하지 않습니다. (" + rec.attempts + "/5)")); }
    rec.verifiedAt = Date.now();
    saveDB(db);
    return Promise.resolve({ ok: true, verifiedAt: rec.verifiedAt, issuedAt: rec.issuedAt });
  }

  /* ================================ 체결 ================================ */
  function complete(opt) {
    var record = opt.record;
    if (isLive()) return guard(function () { return gas("complete", { token: requireSession().token, contractId: opt.contractId || record.cid || "", payload: opt.payload, record: record }); });

    var db = loadDB(), s = getSession();
    var digits = s ? phoneDigits(s.user.phone) : phoneDigits(record.phone);
    var c = db.contracts.filter(function (x) { return x.id === (opt.contractId || record.cid); })[0];
    if (c) {
      c.status = "completed"; c.completedAt = record.completedAtMs; c.record = record;
    } else {
      db.contracts.push({ id: record.no, digits: digits, phone: record.phone, siteId: "", siteName: record.site, payload: opt.payload, status: "completed", sentAt: record.completedAtMs, completedAt: record.completedAtMs, record: record });
    }
    saveDB(db);
    return Promise.resolve({ ok: true, record: record, folder: record.site, savedAt: record.completedAtMs, server: "demo" });
  }

  /* ---------------------------------------------------------------- 공개 */
  global.SP = {
    CONFIG: CONFIG,
    DEFAULT_CONTRACT: DEFAULT_CONTRACT,
    isLive: isLive,
    modeLabel: function () { return isLive() ? "실서비스" : "체험 모드"; },
    utils: {
      normalizePhone: normalizePhone, phoneDigits: phoneDigits, maskEmail: maskEmail,
      sha256hex: sha256hex, randomToken: randomToken, randomCode: randomCode,
      encodeContract: encodeContract, decodeContract: decodeContract,
      fillPlaceholders: fillPlaceholders, summaryRows: summaryRows, amountText: amountText,
      clone: clone, SPError: SPError
    },
    session: { get: getSession, set: setSession, clear: clearSession, require: requireSession },
    auth: {
      login: function (o) { return authStart("login", o); },
      signup: function (o) { return authStart("signup", o); },
      verify: authVerify,
      logout: function () { clearSession(); }
    },
    sites: { list: listSites, add: addSite },
    contracts: { list: listContracts, get: getContract, send: sendContract },
    otp: { send: otpSend, verify: otpVerify },
    complete: complete,
    links: { forPayload: linkFor, forId: shortLink },
    demo: {
      reset: function () { localStorage.removeItem(LSK); localStorage.removeItem(SESSION_KEY); },
      dump: function () { return loadDB(); }
    }
  };
})(window);
