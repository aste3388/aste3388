/* ==========================================================================
   아성 싸인패스 (Sign Pass) — 화면/흐름
   계약서 열람 → 핵심 조항 체크 → 자필 숙지 타이핑 → 자필 서명 → 이메일 인증 → 체결
   ========================================================================== */
(function () {
  "use strict";

  var U = SP.utils;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var state = {
    view: "home",
    model: null,
    contractId: "",
    pendingCid: "",
    fromArchive: false,
    step: 1,
    ack: {},
    scrolled: false,
    typedOk: false,
    typedAt: 0,
    signature: { dataUrl: "", hasInk: false },
    signer: { name: "", phone: "", email: "" },
    otp: { sentAt: 0, issuedAt: 0, verifiedAt: 0, verified: false, email: "", attempts: 0 },
    events: [],
    startedAt: 0,
    completed: null,
    serverStatus: "",
    sites: [],
    currentSite: "",
    adminLink: ""
  };

  /* ------------------------------------------------------------ 날짜/포맷 */
  function kst(ms) {
    if (!ms) return "—";
    var d = new Date(ms);
    var p = function (n) { return ("0" + n).slice(-2); };
    var f = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
    var parts = {};
    f.formatToParts(d).forEach(function (x) { parts[x.type] = x.value; });
    return parts.year + ". " + parts.month + ". " + parts.day + ". " + p(parts.hour) + ":" + p(parts.minute) + ":" + p(parts.second);
  }
  function kstDate(ms) {
    var d = new Date(ms || Date.now());
    var f = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" });
    var parts = {};
    f.formatToParts(d).forEach(function (x) { parts[x.type] = x.value; });
    return parts.year + ". " + parts.month + ". " + parts.day + ".";
  }
  function kstShort(ms) {
    var s = kst(ms);
    var m = s.match(/^(\d{4})\. (\d{2})\. (\d{2})\. (\d{2}):(\d{2})/);
    return m ? (m[1] + "." + m[2] + "." + m[3] + " " + m[4] + ":" + m[5]) : s;
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }
  function nl2p(s) {
    return String(s || "").split("\n").map(function (line) { return "<p>" + esc(line) + "</p>"; }).join("");
  }
  function msg(el, text, type) {
    if (!el) return;
    el.textContent = text || "";
    el.className = "miniform__msg" + (type ? " is-" + type : "");
  }
  function event(label, detail) { state.events.push({ at: Date.now(), label: label, detail: detail || "" }); }

  /* --------------------------------------------------------------- 화면 전환 */
  function showView(name) {
    ["home", "inbox", "contract"].forEach(function (v) {
      var el = $("#view-" + v);
      if (el) el.hidden = (v !== name);
    });
    state.view = name;
    $("#hero").hidden = (name !== "home");
    $("#actionbar").hidden = (name !== "contract" || state.step === 5);
    window.scrollTo(0, name === "home" ? 0 : Math.max(0, $("#app").offsetTop - 20));
  }

  function refreshAccount() {
    var s = SP.session.get();
    var chip = $("#accountChip");
    if (s && s.user) {
      chip.hidden = false;
      $("#accountName").textContent = s.user.name + " · " + s.user.phone;
    } else {
      chip.hidden = true;
    }
  }

  /* ============================================================ 인증 컴포넌트 */
  function mountAuth(root, opts) {
    opts = opts || {};
    var kind = opts.kind || "login";
    var pending = null;

    root.innerHTML =
      '<form class="auth" novalidate>' +
        '<label class="field"><span class="field__label">휴대폰 번호 <em>아이디</em></span>' +
          '<input class="field__input auth__phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="010-0000-0000" value="' + esc(opts.phone || "") + '"' + (opts.lockPhone ? " readonly" : "") + ' /></label>' +
        '<label class="field"><span class="field__label">비밀번호(PIN) 숫자 4~6자리</span>' +
          '<input class="field__input auth__pin" type="password" inputmode="numeric" maxlength="6" autocomplete="current-password" placeholder="••••••" /></label>' +
        '<div class="auth__signup" hidden>' +
          '<label class="field"><span class="field__label">대표자 성명</span><input class="field__input auth__name" type="text" autocomplete="name" placeholder="예: 홍길동" /></label>' +
          '<label class="field"><span class="field__label">인증번호 받을 이메일</span><input class="field__input auth__email" type="email" inputmode="email" placeholder="name@example.com" />' +
          '<span class="field__help">로그인할 때마다 이 이메일로 6자리 인증번호가 발송됩니다.</span></div>' +
        '<button class="btn btn--primary btn--block auth__submit" type="submit">로그인</button>' +
        '<button class="linkbtn linkbtn--center auth__toggle" type="button">처음이신가요? 최초 1회 PIN 설정</button>' +
        '<p class="auth__notice">휴대폰 번호와 비밀번호를 입력해도 바로 열리지 않습니다. 등록된 이메일로 온 <b>6자리 인증번호</b>까지 확인해야 보관함이 열립니다.</p>' +
        '<div class="auth__otp" hidden>' +
          '<p class="auth__otp-title">이메일 인증</p>' +
          '<p class="auth__otp-to">인증번호를 <b class="auth__masked">—</b> 로 보냈습니다.</p>' +
          '<label class="field"><span class="field__label">인증번호 6자리</span><input class="field__input auth__code" type="text" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="______" /></label>' +
          '<p class="auth__demo" hidden>체험 모드 인증번호 <b class="auth__democode">------</b></p>' +
          '<button class="btn btn--primary btn--block auth__verify" type="button">인증하고 열기</button>' +
          '<p class="auth__otp-actions"><button class="linkbtn auth__resend" type="button">인증번호 다시 받기</button><span>·</span><button class="linkbtn auth__back" type="button">번호 다시 입력</button></p>' +
        '</div>' +
        '<p class="miniform__msg auth__msg" role="status" aria-live="polite"></p>' +
      '</form>';

    var form = $(".auth", root);
    var phoneEl = $(".auth__phone", root), pinEl = $(".auth__pin", root);
    var nameEl = $(".auth__name", root), emailEl = $(".auth__email", root);
    var signupBox = $(".auth__signup", root);
    var submitBtn = $(".auth__submit", root), toggleBtn = $(".auth__toggle", root);
    var otpBox = $(".auth__otp", root), codeEl = $(".auth__code", root);
    var msgEl = $(".auth__msg", root);
    var demoLine = $(".auth__demo", root);

    function applyKind() {
      if (kind === "signup") {
        signupBox.hidden = false;
        submitBtn.textContent = "가입하고 인증번호 받기";
        toggleBtn.textContent = "이미 계정이 있으신가요? 로그인";
      } else {
        signupBox.hidden = true;
        submitBtn.textContent = "로그인 · 인증번호 받기";
        toggleBtn.textContent = "처음이신가요? 최초 1회 PIN 설정";
      }
      if (opts.kind && opts.lockKind) toggleBtn.hidden = true;
    }
    applyKind();

    toggleBtn.addEventListener("click", function () {
      kind = kind === "login" ? "signup" : "login";
      applyKind();
      msg(msgEl, "");
    });

    function showOtp(res) {
      pending = res.pendingToken;
      otpBox.hidden = false;
      $(".auth__masked", root).textContent = res.emailMasked || "등록된 이메일";
      codeEl.value = "";
      codeEl.focus();
      if (res.demoCode) {
        demoLine.hidden = false;
        $(".auth__democode", root).textContent = res.demoCode;
      } else {
        demoLine.hidden = true;
      }
      form.classList.add("is-otp");
      submitBtn.hidden = true;
      toggleBtn.hidden = true;
      msg(msgEl, "이메일로 온 6자리 인증번호를 입력해 주세요.", "ok");
    }

    function start() {
      var phone = phoneEl.value, pin = pinEl.value;
      msg(msgEl, "확인 중…");
      var p = kind === "signup"
        ? SP.auth.signup({ phone: phone, pin: pin, name: nameEl.value, email: emailEl.value })
        : SP.auth.login({ phone: phone, pin: pin });
      p.then(function (res) { showOtp(res); })
        .catch(function (err) {
          if (kind === "signup" && err.code === "exists") {
            kind = "login"; applyKind();
            msg(msgEl, "이미 가입된 번호입니다. 비밀번호를 확인해 주세요.", "warn");
            return;
          }
          msg(msgEl, err.message || "인증을 시작하지 못했습니다.", "err");
        });
    }

    form.addEventListener("submit", function (e) { e.preventDefault(); start(); });
    submitBtn.addEventListener("click", function (e) { e.preventDefault(); start(); });

    function verify() {
      var code = codeEl.value.replace(/[^0-9]/g, "");
      msg(msgEl, "인증번호 확인 중…");
      SP.auth.verify({ pendingToken: pending, code: code }).then(function (res) {
        msg(msgEl, "인증되었습니다.", "ok");
        refreshAccount();
        if (opts.onDone) opts.onDone(res);
      }).catch(function (err) { msg(msgEl, err.message || "인증에 실패했습니다.", "err"); });
    }
    $(".auth__verify", root).addEventListener("click", verify);
    codeEl.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); verify(); } });
    $(".auth__resend", root).addEventListener("click", function () {
      if (kind === "signup") { kind = "login"; applyKind(); }
      start();
    });
    $(".auth__back", root).addEventListener("click", function () {
      otpBox.hidden = true;
      form.classList.remove("is-otp");
      submitBtn.hidden = false; toggleBtn.hidden = false;
      applyKind();
      msg(msgEl, "");
    });

    if (opts.autofocus) phoneEl.focus();
    return { start: start };
  }

  /* ============================================================ 보관함 */
  function renderSites(sites, current) {
    var tabs = $("#siteTabs");
    tabs.innerHTML = "";
    if (!sites.length) { $("#folderName").textContent = "사업장 없음"; return; }
    sites.forEach(function (s) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "sites__tab" + (s.name === current ? " is-active" : "");
      b.setAttribute("role", "tab");
      b.setAttribute("aria-selected", s.name === current ? "true" : "false");
      b.innerHTML = '<span class="sites__tab-name">' + esc(s.name) + "</span>" + (s.bizno ? '<span class="sites__tab-biz">' + esc(s.bizno) + "</span>" : "");
      b.addEventListener("click", function () { state.currentSite = s.name; renderSites(sites, s.name); renderContracts(); });
      tabs.appendChild(b);
    });
  }

  function renderContracts() {
    var list = $("#contractList");
    var rows = (state.contracts || []).filter(function (c) { return c.siteName === state.currentSite; });
    list.innerHTML = "";
    $("#folderName").textContent = state.currentSite || "사업장 선택";
    $("#folderCount").textContent = rows.length + "건";
    $("#inboxEmpty").hidden = rows.length > 0;
    rows.forEach(function (c) {
      var done = c.status === "completed";
      var el = document.createElement("button");
      el.type = "button";
      el.className = "ccard" + (done ? " is-done" : "");
      el.innerHTML =
        '<span class="ccard__state">' + (done ? "체결 완료" : "서명 대기") + "</span>" +
        '<span class="ccard__title">' + esc(c.title || "계약서") + "</span>" +
        '<span class="ccard__meta"><b>' + esc(c.id) + "</b><i aria-hidden='true'>·</i>" + (done ? "체결 " + esc(kstShort(c.completedAt)) : "보낸 날 " + esc(kstShort(c.sentAt))) + "</span>" +
        '<span class="ccard__go">' + (done ? "체결본 · 증명서 보기 →" : "확인하고 서명하기 →") + "</span>";
      el.addEventListener("click", function () { openById(c.id); });
      list.appendChild(el);
    });
  }

  function loadInbox(keepSite) {
    return SP.contracts.list().then(function (res) {
      state.contracts = (res.contracts || []).slice();
      state.sites = (res.sites || []).slice();
      // 계약서에만 존재하는 사업장 폴더도 탭으로 노출
      state.contracts.forEach(function (c) {
        if (c.siteName && !state.sites.some(function (s) { return s.name === c.siteName; })) state.sites.push({ name: c.siteName });
      });
      var s = SP.session.get();
      if (s && s.user) {
        $("#inboxName").textContent = s.user.name;
        $("#inboxPhone").textContent = s.user.phone;
        $("#inboxEmail").textContent = U.maskEmail(s.user.email);
        $("#inboxAdminBtn").hidden = false;
      }
      if (!state.currentSite || !keepSite) state.currentSite = state.sites.length ? state.sites[0].name : "";
      renderSites(state.sites, state.currentSite);
      renderContracts();
      showView("inbox");
    }).catch(function (err) {
      if (err.code === "session_expired" || err.code === "no_session" || err.code === "unauthorized") {
        SP.session.clear(); refreshAccount(); goHome();
        msg($("#homeAuth .auth__msg"), "로그인 유효 시간이 지났습니다. 다시 인증해 주세요.", "warn");
      } else {
        msg($("#inboxMsg"), err.message || "보관함을 불러오지 못했습니다.", "err");
      }
    });
  }

  /* ============================================================ 계약서 열기 */
  function openById(id) {
    state.pendingCid = id;
    state.contractId = id;
    state.fromArchive = true;
    state.events = []; state.startedAt = 0; state.ack = {}; state.completed = null;
    state.step = 1;
    showView("contract");
    setStep(1);
    if (!SP.session.get()) {
      mountGate("이 계약서를 열려면 계정 인증이 필요합니다.\n" + "휴대폰 번호와 PIN, 그리고 등록된 이메일 6자리 인증번호를 확인합니다.");
      $("#stepper").hidden = true;
      return;
    }
    $("#gate").hidden = true;
    $("#view-contract").classList.remove("is-gated");
    $("#stepper").hidden = false;
    fetchAndOpen(id);
  }

  function fetchAndOpen(id) {
    SP.contracts.get(id).then(function (res) {
      var c = res.contract;
      state.model = normalizeModel(c.payload || {});
      state.contractId = id;
      state.pendingCid = "";
      state.fromArchive = true;
      state.currentSite = c.siteName || "";
      if (c.status === "completed" && c.record) {
        state.model.no = c.record.no || state.model.no || id;
        state.events = (c.record.events || []).slice();
        renderStep1();
        renderDone(c.record, { saved: true });
        showView("contract");
        setStep(5);
        return;
      }
      startContract();
    }).catch(function (err) {
      alert(err.message || "계약서를 불러오지 못했습니다.");
      goInbox();
    });
  }

  function normalizeModel(m) {
    m.clauses = (m.clauses || []).map(function (c) { return { no: c.no || "", title: c.title || "", body: c.body || "", key: !!c.key }; });
    m.notices = m.notices || [];
    m.gab = m.gab || {};
    m.eul = m.eul || {};
    return m;
  }

  function mountGate(text) {
    $("#gate").hidden = false;
    $("#view-contract").classList.add("is-gated");
    $("#actionbar").hidden = true;
    $("#gateText").textContent = text || "휴대폰 번호와 이메일 인증으로 본인을 확인합니다.";
    $("#gateAuth").innerHTML = "";
    var phone = state.model && state.model.phone ? state.model.phone : "";
    mountAuth($("#gateAuth"), {
      kind: "login",
      phone: phone,
      lockPhone: !!phone,
      onDone: function (res) {
        if (state.model && state.model.phone && U.phoneDigits(res.user.phone) !== U.phoneDigits(state.model.phone)) {
          msg($("#gateAuth .auth__msg"), "이 계약서는 " + state.model.phone + " 계정으로만 열 수 있습니다.", "err");
          SP.auth.logout(); refreshAccount();
          return;
        }
        $("#gate").hidden = true;
        $("#view-contract").classList.remove("is-gated");
        $("#stepper").hidden = false;
        if (state.pendingCid) { fetchAndOpen(state.pendingCid); }
        else { startContract(); }
      }
    });
  }

  function openByPayload(model, cid) {
    state.model = normalizeModel(model);
    state.contractId = cid || model.cid || "";
    state.fromArchive = false;
    state.currentSite = model.site || "";
    state.events = []; state.startedAt = 0; state.ack = {}; state.completed = null;
    state.step = 1;
    showView("contract");
    setStep(1);
    if (!SP.session.get()) {
      $("#stepper").hidden = true;
      mountGate("계약서를 열려면 본인 확인이 필요합니다. " + (model.phone ? model.phone + " 계정으로 인증합니다." : "휴대폰 번호와 이메일 인증을 진행합니다."));
      return;
    }
    if (state.model.phone && U.phoneDigits(SP.session.get().user.phone) !== U.phoneDigits(state.model.phone)) {
      $("#stepper").hidden = true;
      mountGate("이 계약서는 " + state.model.phone + " 계정으로만 열 수 있습니다. 해당 번호로 인증해 주세요.");
      return;
    }
    $("#gate").hidden = true;
    $("#view-contract").classList.remove("is-gated");
    $("#stepper").hidden = false;
    startContract();
  }

  function startContract() {
    state.startedAt = state.startedAt || Date.now();
    if (!state.model.cid && state.contractId) state.model.cid = state.contractId;
    if (!state.model.no) {
      state.model.no = "SP-" + kstDate(Date.now()).replace(/[^0-9]/g, "").slice(0, 8) + "-" + U.randomToken(2).toUpperCase();
    }
    if (!state.events.length) event("계약서 열람", "계약번호 " + state.model.no);
    // 로그인 계정 정보로 서명자 기본값 채우기
    var s = SP.session.get();
    if (s && s.user) {
      if (!$("#signerName").value) $("#signerName").value = s.user.name || "";
      if (!$("#signerPhone").value) $("#signerPhone").value = s.user.phone || "";
      if (!$("#signerEmail").value) $("#signerEmail").value = (state.model.gab && state.model.gab.email && state.model.gab.email.indexOf("@") > 0 ? state.model.gab.email : (s.user.email || ""));
    }
    if (!$("#signerEmail").value && state.model.gab.email && state.model.gab.email.indexOf("@") > 0) $("#signerEmail").value = state.model.gab.email;
    state.ack = {};
    state.scrolled = false;
    state.signature = { dataUrl: "", hasInk: false };
    state.otp = { sentAt: 0, issuedAt: 0, verifiedAt: 0, verified: false, email: "", attempts: 0 };
    state.contentSeenAt = 0;
    setStep(1);
    renderStep1();
    refreshGates();
  }

  /* ============================================================ STEP 1 렌더 */
  function partyBlock(role, label, p, extra, isFinal) {
    var rows = [
      ["상호", p.name], ["대표자", p.ceo], ["사업자등록번호", p.bizno],
      ["주소", p.addr], ["연락처", p.tel], ["이메일", p.email]
    ].map(function (r) {
      return [r[0], isFinal && typeof r[1] === "string" && /^\[.*\]$/.test(r[1].trim()) ? "—" : r[1]];
    });
    return '<div class="party">' +
      '<div class="party__role"><span>' + esc(role) + "</span>" + esc(label) + "</div>" +
      '<dl class="party__list">' + rows.filter(function (r) { return r[1]; }).map(function (r) {
        return "<div><dt>" + esc(r[0]) + "</dt><dd>" + esc(r[1]) + "</dd></div>";
      }).join("") + (extra || "") + "</dl></div>";
  }

  function renderStep1() {
    var m = state.model;
    $("#docTitle").textContent = U.fillPlaceholders(m.title, m);
    $("#docNo").textContent = m.no ? "계약번호 " + m.no : "계약번호 발급 전";
    $("#docVer").textContent = m.ver || "표준 기본 양식 v1.0";
    $("#docDate").textContent = m.date ? m.date : "계약일 " + kstDate(Date.now()).replace(/\.$/, "");

    $("#docParties").innerHTML =
      partyBlock("갑", "의뢰인 (매장·점주)", m.gab) +
      partyBlock("을", "대행사 (서비스 제공자)", m.eul, m.eul.staff ? '<div><dt>담당</dt><dd>' + esc(m.eul.staff) + "</dd></div>" : "");

    $("#docSummary").innerHTML =
      '<p class="doc__summary-title">계약 내용 요약</p><dl class="summary">' +
      U.summaryRows(m).map(function (r) {
        return "<div><dt>" + esc(r.k) + "</dt><dd>" + esc(U.fillPlaceholders(r.v, m)) + "</dd></div>";
      }).join("") + "</dl>";

    var ackList = [];
    $("#docClauses").innerHTML = m.clauses.map(function (c, i) {
      var id = "clause-" + i;
      var ackId = "ack-" + i;
      if (c.key) ackList.push({ i: i, no: c.no, title: c.title, label: "위 " + c.no + " 내용을 정확히 숙지하였음" });
      return '<article class="clause' + (c.key ? " clause--key" : "") + '" id="' + id + '">' +
        '<header class="clause__head"><span class="clause__no">' + esc(c.no) + "</span><h4>" + esc(c.title) + "</h4>" +
        (c.key ? '<span class="clause__badge">핵심</span>' : "") + "</header>" +
        '<div class="clause__body">' + nl2p(U.fillPlaceholders(c.body, m)) + "</div>" +
        (c.key ? '<label class="ackrow" for="' + ackId + '"><input type="checkbox" id="' + ackId + '" data-ack="' + i + '"' + (state.ack[i] ? " checked" : "") + ' /><span>' + esc("위 " + c.no + " 내용을 정확히 숙지하였음") + "</span></label>" : "") +
        "</article>";
    }).join("");

    var special = (m.special || "").trim();
    if (special) {
      ackList.push({ i: "sp", no: "특약", title: "특약사항", label: "위 특약사항 내용을 정확히 숙지하였음" });
      $("#docSpecial").innerHTML = '<article class="clause clause--key clause--special" id="clause-sp">' +
        '<header class="clause__head"><span class="clause__no">특약</span><h4>특약사항</h4><span class="clause__badge">핵심</span></header>' +
        '<div class="clause__body">' + nl2p(U.fillPlaceholders(special, m)) + "</div>" +
        '<label class="ackrow" for="ack-sp"><input type="checkbox" id="ack-sp" data-ack="sp"' + (state.ack.sp ? " checked" : "") + ' /><span>위 특약사항 내용을 정확히 숙지하였음</span></label>' +
        "</article>";
    } else {
      $("#docSpecial").innerHTML = "";
    }

    $("#docNotices").innerHTML = m.notices.length ?
      '<div class="notices"><p class="notices__title">■ 싸인패스 핵심 고지 사항 <span>(필독 · 분쟁 예방 조항)</span></p><ol class="notices__list">' +
      m.notices.map(function (n) {
        return "<li><b>" + esc(n.title) + "</b><p>" + esc(U.fillPlaceholders(n.body, m)) + "</p></li>";
      }).join("") + "</ol></div>" : "";

    state.ackList = ackList;
    renderAckPanel();
    $$("#docClauses input[data-ack], #docSpecial input[data-ack]").forEach(function (cb) {
      cb.addEventListener("change", function () {
            state.ack[cb.getAttribute("data-ack")] = cb.checked;
        if (cb.checked) event("핵심 조항 숙지 확인", (state.ackList.filter(function (x) { return String(x.i) === cb.getAttribute("data-ack"); })[0] || {}).label || "");
        renderAckPanel();
        refreshGates();
      });
    });
    updateScroll();
  }

  function renderAckPanel() {
    var list = state.ackList || [];
    var done = list.filter(function (a) { return state.ack[a.i]; }).length;
    $("#ackCount").textContent = done + " / " + list.length + " 확인";
    $("#ackList").innerHTML = list.map(function (a) {
      var ok = !!state.ack[a.i];
      return '<li class="' + (ok ? "is-done" : "") + '"><button type="button" data-jump="clause-' + a.i + '"><span class="ackpanel__mark">' + (ok ? "✓" : "○") + "</span>" +
        "<span>" + esc(a.label) + "</span></button></li>";
    }).join("");
    $$("#ackList button").forEach(function (b) {
      b.addEventListener("click", function () {
        var t = document.getElementById(b.getAttribute("data-jump"));
        if (t) t.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    });
    var left = list.length - done;
    $("#ackHint").textContent = left > 0 ? "핵심 조항 " + left + "개가 아직 확인되지 않았습니다." : "핵심 조항을 모두 확인하셨습니다.";
    $("#ackHint").className = "ackpanel__hint" + (left === 0 ? " is-ok" : "");
  }

  function updateScroll() {
    var sheet = $("#docSheet");
    if (!sheet || !sheet.offsetHeight) return;
    var rect = sheet.getBoundingClientRect();
    if (rect.height < 200) return;
    var total = rect.height - window.innerHeight * 0.5;
    var seen = (window.innerHeight * 0.6) - rect.top;
    var pct = Math.max(0, Math.min(100, Math.round((seen / Math.max(total, 1)) * 100)));
    $("#scrollFill").style.width = pct + "%";
    if (pct >= 97 || (document.getElementById("docEnd").getBoundingClientRect().top < window.innerHeight - 30)) {
      if (!state.scrolled && state.step === 1) { state.scrolled = true; state.contentSeenAt = Date.now(); event("계약서 전문 확인 완료", "스크롤 100%"); }
    }
    $("#scrollText").textContent = state.scrolled ? "계약서 전문을 끝까지 확인하셨습니다." : "계약서를 아래로 내려 전문을 확인해 주세요 (" + pct + "%)";
    $("#scrollState").className = "scrollstate" + (state.scrolled ? " is-done" : "");
    refreshGates();
  }

  /* ============================================================ 단계 이동 */
  function setStep(n) {
    state.step = n;
    $$(".panel").forEach(function (p) { p.classList.toggle("is-active", Number(p.getAttribute("data-step")) === n); });
    $$(".stepper__item").forEach(function (s) {
      var v = Number(s.getAttribute("data-step"));
      s.classList.toggle("is-active", v === n);
      s.classList.toggle("is-done", v < n);
    });
    $("#actionbar").hidden = (state.view !== "contract" || n === 5);
    var hints = {
      1: "계약서 전문을 확인하고 핵심 조항을 체크해 주세요.",
      2: "확인 문구를 한 글자씩 직접 타이핑해 주세요.",
      3: "성명·연락처·이메일을 확인하고 자필로 서명해 주세요.",
      4: "이메일 인증번호를 확인한 뒤 최종 체결해 주세요."
    };
    $("#actionbarHint").textContent = hints[n] || "";
    $("#btnBack").hidden = n <= 1;
    $("#btnNext").textContent = n === 4 ? "체결 단계로" : "다음 단계";
    $("#btnNext").hidden = n === 4;
    refreshGates();
    var target = $("#panel-" + n);
    if (target) window.scrollTo({ top: target.offsetTop - 90, behavior: "smooth" });
    if (n === 3) setTimeout(pad.resize, 60);
  }

  function refreshGates() {
    if (state.step === 1) {
      var list = state.ackList || [];
      var all = list.every(function (a) { return !!state.ack[a.i]; });
      $("#btnNext").disabled = !(all && state.scrolled);
    }
    if (state.step === 2) {
      $("#btnNext").disabled = !state.typedOk;
    }
    if (state.step === 3) {
      var ok = $("#signerName").value.trim().length >= 2 &&
        U.phoneDigits($("#signerPhone").value).length >= 10 &&
        /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test($("#signerEmail").value.trim()) &&
        state.signature.hasInk;
      $("#btnNext").disabled = !ok;
      $("#finalFolderName").textContent = (state.currentSite || (state.model && state.model.site) || "해당 사업장") + " 폴더";
    }
    if (state.step === 4) {
      $("#otpEmail").textContent = $("#signerEmail").value.trim() || "—";
      $("#otpInput").disabled = !state.otp.sentAt;
      $("#otpVerify").disabled = !state.otp.sentAt || state.otp.verified;
      $("#finalize").disabled = !state.otp.verified;
      renderFinalChecks();
    }
  }

  $("#btnNext").addEventListener("click", function () {
    if (this.disabled) return;
    var n = state.step;
    if (n === 1) {
      if (!state.scrolled) { state.scrolled = true; }
      event("1단계 완료", "핵심 조항 " + (state.ackList || []).length + "개 확인");
      setStep(2);
      $("#phraseInput").focus();
    } else if (n === 2) {
      event("자필 숙지 문구 입력", $("#phraseInput").value.trim());
      state.typedAt = Date.now();
      setStep(3);
    } else if (n === 3) {
      state.signer = { name: $("#signerName").value.trim(), phone: U.normalizePhone($("#signerPhone").value), email: $("#signerEmail").value.trim() };
      state.otp.email = state.signer.email;
      event("자필 서명 등록", state.signer.name + " · " + state.signature.dataUrl.length + " bytes");
      setStep(4);
    } else if (n === 4) {
      $("#otpInput").focus();
    }
  });
  $("#btnBack").addEventListener("click", function () {
    if (state.step > 1) setStep(state.step - 1);
  });

  /* ============================================================ STEP 2 */
  var PHRASE = (SP.DEFAULT_CONTRACT && SP.DEFAULT_CONTRACT.phrase) || "위 내용을 정확히 이해하고 숙지하였음";
  function initPhrase() {
    $("#phraseTarget").textContent = PHRASE;
    $("#phraseLen").textContent = PHRASE.length;
    var input = $("#phraseInput");
    $("#phraseStatus").textContent = "0 / " + PHRASE.length + "자";

    function update() {
      var v = input.value;
      var ok = v.trim() === PHRASE;
      state.typedOk = ok;
      var idx = 0;
      while (idx < v.length && idx < PHRASE.length && v[idx] === PHRASE[idx]) idx++;
      if (!v.length) $("#phraseStatus").textContent = "0 / " + PHRASE.length + "자";
      else if (ok) $("#phraseStatus").textContent = "✓ 문구가 정확히 일치합니다 (" + PHRASE.length + " / " + PHRASE.length + "자)";
      else $("#phraseStatus").textContent = idx + "자까지 일치 · " + (PHRASE.length - v.length > 0 ? (PHRASE.length - v.length) + "자 남음" : "문구를 다시 확인해 주세요");
      $("#phraseStatus").className = "status" + (ok ? " is-ok" : v.length ? " is-warn" : "");
      refreshGates();
    }
    input.addEventListener("input", update);
    ["paste", "drop"].forEach(function (t) {
      input.addEventListener(t, function (e) {
        e.preventDefault();
        $("#pasteWarn").hidden = false;
        setTimeout(function () { $("#pasteWarn").hidden = true; }, 2600);
      });
    });
    input.addEventListener("beforeinput", function (e) {
      if (e.inputType === "insertFromPaste" || e.inputType === "insertFromDrop") {
        e.preventDefault();
        $("#pasteWarn").hidden = false;
        setTimeout(function () { $("#pasteWarn").hidden = true; }, 2600);
      }
    });
    input.addEventListener("copy", function (e) { e.preventDefault(); });
  }

  /* ============================================================ STEP 3 : 서명 패드 */
  function SignaturePad(canvas) {
    var self = this;
    var ctx = canvas.getContext("2d");
    var strokes = [], current = null, drawing = false;
    var dpr = 1;

    function setup() {
      var rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 3);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(dpr, dpr);
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.strokeStyle = "#10261f";
      ctx.lineWidth = 2.2;
      redraw();
    }
    function redraw() {
      var rect = canvas.getBoundingClientRect();
      ctx.clearRect(0, 0, rect.width, rect.height);
      strokes.forEach(function (stroke) {
        if (!stroke.length) return;
        ctx.beginPath();
        ctx.moveTo(stroke[0].x, stroke[0].y);
        for (var i = 1; i < stroke.length; i++) {
          var p0 = stroke[i - 1], p1 = stroke[i];
          var mx = (p0.x + p1.x) / 2, my = (p0.y + p1.y) / 2;
          ctx.quadraticCurveTo(p0.x, p0.y, mx, my);
        }
        var last = stroke[stroke.length - 1];
        ctx.lineTo(last.x, last.y);
        ctx.stroke();
      });
    }
    function pos(e) {
      var r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top, t: Date.now(), p: e.pressure || 0.5 };
    }
    canvas.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      drawing = true;
      canvas.setPointerCapture(e.pointerId);
      current = [pos(e)];
      strokes.push(current);
      ctx.beginPath();
      ctx.moveTo(current[0].x, current[0].y);
      $("#signPlaceholder").hidden = true;
      $("#signPreview").hidden = true;
    });
    canvas.addEventListener("pointermove", function (e) {
      if (!drawing) return;
      e.preventDefault();
      var p = pos(e);
      current.push(p);
      var prev = current[current.length - 2];
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    });
    function end(e) {
      if (!drawing) return;
      drawing = false;
      try { canvas.releasePointerCapture(e.pointerId); } catch (err) {}
      self.update();
    }
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
    canvas.addEventListener("pointerleave", function (e) { if (drawing) end(e); });

    this.resize = setup;
    this.clear = function () { strokes = []; setup(); self.update(); };
    this.undo = function () { strokes.pop(); redraw(); self.update(); };
    this.isEmpty = function () { return strokes.length === 0; };
    this.update = function () {
      var has = strokes.some(function (s) { return s.length > 2; });
      state.signature.hasInk = has;
      $("#signStatus").textContent = has ? "서명이 입력되었습니다." : "서명 전";
      $("#signStatus").className = "signpad__status" + (has ? " is-ok" : "");
      $("#signPreview").hidden = !has;
      if (has) {
        state.signature.dataUrl = self.toDataURL();
        $("#signPreviewImg").src = state.signature.dataUrl;
        $("#signPreviewName").textContent = ($("#signerName").value.trim() || "○○○") + " (서명)";
      }
      refreshGates();
    };
    this.toDataURL = function () {
      // 잉크 영역만 잘라 투명 PNG 로 내보냅니다.
      var rect = canvas.getBoundingClientRect();
      var w = Math.round(rect.width * dpr), h = Math.round(rect.height * dpr);
      var src = ctx.getImageData(0, 0, w, h);
      var minX = w, minY = h, maxX = 0, maxY = 0, found = false;
      for (var y = 0; y < h; y += 2) {
        for (var x = 0; x < w; x += 2) {
          if (src.data[(y * w + x) * 4 + 3] > 20) {
            found = true;
            if (x < minX) minX = x; if (x > maxX) maxX = x;
            if (y < minY) minY = y; if (y > maxY) maxY = y;
          }
        }
      }
      if (!found) return "";
      var pad = Math.round(10 * dpr);
      minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
      maxX = Math.min(w, maxX + pad); maxY = Math.min(h, maxY + pad);
      var out = document.createElement("canvas");
      out.width = maxX - minX; out.height = maxY - minY;
      var octx = out.getContext("2d");
      octx.putImageData(src, -minX, -minY);
      return out.toDataURL("image/png");
    };
    setup();
  }
  var pad = null;

  function initSigner() {
    $("#signerName").addEventListener("input", function () {
      $("#signPreviewName").textContent = (this.value.trim() || "○○○") + " (서명)";
      refreshGates();
    });
    $("#signerPhone").addEventListener("input", function () {
      var d = this.value.replace(/[^0-9]/g, "").slice(0, 11);
      if (d.length >= 7) this.value = d.slice(0, 3) + "-" + d.slice(3, d.length > 10 ? 7 : 6) + "-" + (d.length > 10 ? d.slice(7) : d.slice(6));
      else this.value = d;
      refreshGates();
    });
    $("#signerEmail").addEventListener("input", refreshGates);
    $("#signClear").addEventListener("click", function () { pad.clear(); });
    $("#signUndo").addEventListener("click", function () { pad.undo(); });
  }

  /* ============================================================ STEP 4 : OTP */
  function initOtp() {
    $("#otpSend").addEventListener("click", function () {
      var email = $("#signerEmail").value.trim();
      var btn = this;
      btn.disabled = true;
      $("#otpLog").textContent = "인증번호를 발송하고 있습니다…";
      SP.otp.send({
        contractId: state.contractId || (state.model && state.model.no) || "",
        email: email, name: $("#signerName").value.trim(), title: state.model ? state.model.title : ""
      }).then(function (res) {
        state.otp.sentAt = res.sentAt || Date.now();
        state.otp.issuedAt = state.otp.sentAt;
        state.otp.email = email;
        state.otp.attempts = 0;
        state.otp.verified = false;
        event("이메일 인증번호 발송", U.maskEmail(email));
        $("#otpInput").value = "";
        $("#otpLog").textContent = "인증번호를 발송했습니다. 메일함(스팸함 포함)을 확인해 주세요.";
        if (res.demoCode) {
          $("#otpDemo").hidden = false;
          $("#otpDemoCode").textContent = res.demoCode;
        } else {
          $("#otpDemo").hidden = true;
        }
        startOtpTimer();
        refreshGates();
      }).catch(function (err) {
        $("#otpLog").textContent = err.message || "발송에 실패했습니다.";
      }).then(function () { btn.disabled = false; });
    });

    $("#otpInput").addEventListener("input", function () {
      this.value = this.value.replace(/[^0-9]/g, "").slice(0, 6);
      refreshGates();
      if (this.value.length === 6) verifyOtp();
    });

    $("#otpVerify").addEventListener("click", verifyOtp);

    $("#otpEditEmail").addEventListener("click", function () { setStep(3); $("#signerEmail").focus(); });
  }

  function verifyOtp() {
    var code = $("#otpInput").value.replace(/[^0-9]/g, "");
    if (code.length !== 6) { $("#otpLog").textContent = "6자리 인증번호를 입력해 주세요."; return; }
    $("#otpLog").textContent = "확인 중…";
    SP.otp.verify({
      contractId: state.contractId || (state.model && state.model.no) || "",
      email: $("#signerEmail").value.trim(), code: code
    }).then(function (res) {
      state.otp.verified = true;
      state.otp.verifiedAt = res.verifiedAt || Date.now();
      state.otp.issuedAt = res.issuedAt || state.otp.issuedAt;
      $("#otpLog").textContent = "이메일 인증이 완료되었습니다. 아래 ‘전자계약 체결’ 버튼을 눌러 주세요.";
      $("#otpDemo").hidden = true;
      event("이메일 인증번호 일치", U.maskEmail(state.otp.email) + " · 인증 " + kst(state.otp.verifiedAt));
      refreshGates();
      $("#finalize").scrollIntoView({ behavior: "smooth", block: "center" });
    }).catch(function (err) {
      state.otp.attempts++;
      $("#otpLog").textContent = err.message || "인증번호가 일치하지 않습니다.";
      $("#otpInput").focus();
      $("#otpInput").select();
    });
  }

  var otpTimer = null;
  function startOtpTimer() {
    clearInterval(otpTimer);
    otpTimer = setInterval(function () {
      var left = 10 * 60 * 1000 - (Date.now() - state.otp.sentAt);
      if (left <= 0 || state.otp.verified) {
        clearInterval(otpTimer);
        $("#otpTimer").textContent = state.otp.verified ? "인증 완료" : "유효시간 만료";
        return;
      }
      var m = Math.floor(left / 60000), s = Math.floor((left % 60000) / 1000);
      $("#otpTimer").textContent = m + ":" + ("0" + s).slice(-2);
    }, 500);
  }

  function renderFinalChecks() {
    var items = [
      { ok: (state.ackList || []).length > 0 && (state.ackList || []).every(function (a) { return !!state.ack[a.i]; }), t: "핵심 조항 숙지 확인" },
      { ok: state.typedOk, t: "자필 숙지 문구 입력" },
      { ok: state.signature.hasInk && $("#signerName").value.trim().length >= 2, t: "성명 입력 및 자필 서명" },
      { ok: state.otp.verified, t: "이메일 6자리 인증" }
    ];
    $("#finalChecks").innerHTML = items.map(function (i) {
      return '<li class="' + (i.ok ? "is-ok" : "") + '"><span>' + (i.ok ? "✓" : "○") + "</span>" + i.t + "</li>";
    }).join("");
    var all = items.every(function (i) { return i.ok; });
    $("#finalState").className = "finalbox__state" + (all ? " is-ready" : "");
    $("#finalState").querySelector("p").textContent = all ? "모든 확인이 끝났습니다. 아래 버튼을 누르면 계약이 체결됩니다." : "① 핵심 조항 확인 · ② 자필 숙지 · ③ 자필 서명 · ④ 이메일 인증을 모두 마치면 체결 버튼이 열립니다.";
  }

  /* ============================================================ 체결 */
  $("#finalize").addEventListener("click", function () {
    var btn = this;
    btn.disabled = true;
    btn.textContent = "체결 처리 중…";
    state.signer = { name: $("#signerName").value.trim(), phone: U.normalizePhone($("#signerPhone").value), email: $("#signerEmail").value.trim() };
    var now = Date.now();
    var no = state.model.no || ("SP-" + kstDate(now).replace(/[^0-9]/g, "").slice(0, 8) + "-" + U.randomToken(2).toUpperCase());
    var site = state.currentSite || state.model.site || state.model.gab.name || "미지정 사업장";
    var checks = (state.ackList || []).map(function (a) {
      return { clause: a.no, label: a.label, checked: !!state.ack[a.i] };
    });
    var record = {
      version: 1,
      no: no,
      cid: state.contractId || state.model.cid || "",
      title: state.model.title,
      site: site,
      phone: state.model.phone || (SP.session.get() ? SP.session.get().user.phone : ""),
      signer: state.signer,
      typedPhrase: $("#phraseInput").value.trim(),
      typedAt: state.typedAt,
      keyChecks: checks,
      otp: { email: state.otp.email || state.signer.email, issuedAt: state.otp.issuedAt, verifiedAt: state.otp.verifiedAt, method: SP.isLive() ? "email" : "email(체험모드)" },
      signature: state.signature.dataUrl,
      events: state.events.slice(),
      ua: navigator.userAgent,
      platform: navigator.platform || "",
      screen: (window.screen ? window.screen.width + "x" + window.screen.height : ""),
      viewport: window.innerWidth + "x" + window.innerHeight,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      language: navigator.language,
      startedAt: state.startedAt,
      completedAtMs: now,
      completedAt: kst(now)
    };
    event("전자계약 체결", "계약번호 " + no);
    record.events = state.events.slice();
    var body = JSON.stringify(Object.assign({}, record, { hash: "" }));
    U.sha256hex(body).then(function (hash) {
      record.hash = hash;
      return SP.complete({ contractId: state.contractId || record.cid || record.no, payload: state.model, record: record });
    }).then(function (res) {
      state.serverStatus = res && res.server === "demo" ? "체험 모드: 이 브라우저에만 저장되었습니다(서버 기록 없음)." : "서버에 저장되었습니다. 보관 폴더: " + site;
      if (res && res.server === "demo") state.completedLocal = true;
      renderDone(record, { saved: true });
      setStep(5);
      btn.textContent = "전자계약 체결";
    }).catch(function (err) {
      // 서버 저장에 실패해도 체결본 자체는 화면에 남기고, 실패 사실을 명확히 표시합니다.
      state.serverStatus = "서버 저장 실패: " + (err.message || "알 수 없는 오류") + " — 체결본은 인쇄·JSON으로 보관해 주세요.";
      if (!record.hash) record.hash = "";
      renderDone(record, { saved: false });
      setStep(5);
      btn.textContent = "전자계약 체결";
    });
  });

  function renderDone(record, opt) {
    state.completed = record;
    state.completedSaved = !!(opt && opt.saved);
    var m = state.model;
    m.no = record.no;
    $("#doneSub").textContent = record.title + " · " + record.site + " 폴더에 보관되었습니다.";
    $("#doneNo").textContent = record.no;
    $("#doneAt").textContent = record.completedAt;
    $("#doneSigner").textContent = record.signer.name + " (" + record.signer.email + ")";
    $("#doneOtp").textContent = record.otp && record.otp.verifiedAt ? "완료 · " + kst(record.otp.verifiedAt) : "완료";
    $("#doneFolder").textContent = "보관함 / " + record.site;
    $("#doneServer").textContent = state.serverStatus || "";

    // 체결본
    $("#fdTitle").textContent = U.fillPlaceholders(m.title, m);
    $("#fdNo").textContent = "계약번호 " + record.no;
    $("#fdAt").textContent = record.completedAt;
    $("#fdParties").innerHTML =
      partyBlock("갑", "의뢰인 (매장·점주)", m.gab, "", true) +
      partyBlock("을", "대행사 (서비스 제공자)", m.eul, m.eul.staff ? '<div><dt>담당</dt><dd>' + esc(m.eul.staff) + "</dd></div>" : "", true);
    $("#fdSummary").innerHTML = '<p class="doc__summary-title">계약 내용 요약</p><dl class="summary">' +
      U.summaryRows(m).map(function (r) { return "<div><dt>" + esc(r.k) + "</dt><dd>" + esc(U.fillPlaceholders(r.v, m)) + "</dd></div>"; }).join("") + "</dl>";
    $("#fdClauses").innerHTML = m.clauses.map(function (c) {
      return '<article class="clause' + (c.key ? " clause--key" : "") + '">' +
        '<header class="clause__head"><span class="clause__no">' + esc(c.no) + "</span><h4>" + esc(c.title) + "</h4></header>" +
        '<div class="clause__body">' + nl2p(U.fillPlaceholders(c.body, m)) + "</div></article>";
    }).join("");
    $("#fdSpecial").innerHTML = (m.special || "").trim() ? '<article class="clause clause--special"><header class="clause__head"><span class="clause__no">특약</span><h4>특약사항</h4></header><div class="clause__body">' + nl2p(U.fillPlaceholders(m.special, m)) + "</div></article>" : "";
    $("#fdNotices").innerHTML = m.notices.length ? '<div class="notices"><p class="notices__title">■ 싸인패스 핵심 고지 사항 <span>(필독 · 분쟁 예방 조항)</span></p><ol class="notices__list">' +
      m.notices.map(function (n) { return "<li><b>" + esc(n.title) + "</b><p>" + esc(U.fillPlaceholders(n.body, m)) + "</p></li>"; }).join("") + "</ol></div>" : "";

    $("#fdSignBlock").innerHTML =
      '<div class="signblock__grid">' +
        '<div class="signblock__cell"><p class="signblock__role">갑 · 의뢰인</p>' +
          '<p class="signblock__name">' + esc(m.gab.name) + "</p>" +
          "<p>대표자 : " + esc(m.gab.ceo) + "</p>" +
          (m.gab.tel ? "<p>연락처 : " + esc(m.gab.tel) + "</p>" : "") +
          '<div class="signblock__sign"><img src="' + record.signature + '" alt="' + esc(record.signer.name) + ' 자필 서명" /><span>' + esc(record.signer.name) + " (서명)</span></div>" +
          '<p class="signblock__date">' + record.completedAt.slice(0, 12) + "</p></div>" +
        '<div class="signblock__cell"><p class="signblock__role">을 · 대행사</p>' +
          "<p class=\"signblock__name\">유한회사 아성투에버</p>" +
          "<p>대표이사 : 한성욱 (인)</p>" +
          "<p>담당 : 김가온 대리</p>" +
          '<div class="signblock__sign signblock__sign--stamp"><span>한성욱 (인)</span></div>' +
          '<p class="signblock__date">' + record.completedAt.slice(0, 12) + "</p></div>" +
      "</div>" +
      '<div class="signblock__phrase"><b>자필 확인</b> : “' + esc(record.typedPhrase) + '” — ' + esc(record.signer.name) + " 직접 입력 · " + esc(kst(record.typedAt)) + "</div>" +
      '<div class="signblock__email"><b>이메일 인증 완료</b> : ' + esc(record.otp.email) + " · " + esc(kst(record.otp.verifiedAt)) + "</div>";

    // 감사추적
    $("#auditRows").innerHTML = (record.events || []).map(function (e, i) {
      return "<tr><td>" + (i + 1) + "</td><td><b>" + esc(e.label) + "</b>" + (e.detail ? "<span>" + esc(e.detail) + "</span>" : "") + "</td><td>" + esc(kst(e.at)) + "</td></tr>";
    }).join("");
    var facts = [
      ["계약번호", record.no],
      ["보관 폴더", "보관함 / " + record.site],
      ["계약서", record.title],
      ["서명자", record.signer.name],
      ["연락처", record.signer.phone],
      ["이메일", record.signer.email],
      ["핵심 조항 확인", (record.keyChecks || []).length + "개 · " + (record.keyChecks || []).filter(function (c) { return c.checked; }).length + "개 확인"],
      ["자필 문구", record.typedPhrase],
      ["이메일 인증", "발송 " + kst(record.otp.issuedAt) + " · 일치 " + kst(record.otp.verifiedAt)],
      ["접속 기기", record.ua],
      ["화면 / 뷰포트", record.screen + " / " + record.viewport],
      ["시간대 / 언어", record.timezone + " / " + record.language],
      ["체결일시", record.completedAt + " (KST)"]
    ];
    $("#auditFacts").innerHTML = facts.map(function (f) { return "<div><dt>" + esc(f[0]) + "</dt><dd>" + esc(f[1] || "—") + "</dd></div>"; }).join("");
    $("#auditHash").textContent = record.hash || "—";
    $("#auditCaution").innerHTML = "본 기록은 자체 수집 증거로, 서명 의사·시점을 확인하는 보조 자료입니다. 법적 효력은 사안별로 판단될 수 있으며, 고액·분쟁 소지가 큰 계약에는 본인인증·시점확인(TSA)이 포함된 전문 전자서명 서비스를 함께 쓰시길 권합니다." +
      (record.hash ? "" : " <b>(무결성 해시는 보안 컨텍스트(https)에서 생성됩니다.)</b>");
  }

  /* ------------------------------------------------ 완료 화면 액션 */
  $("#btnPrint").addEventListener("click", function () { window.print(); });
  $("#btnJson").addEventListener("click", function () {
    if (!state.completed) return;
    var blob = new Blob([JSON.stringify(state.completed, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = state.completed.no + "_체결기록.json";
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
  });
  $("#btnCopy").addEventListener("click", function () {
    var r = state.completed; if (!r) return;
    var lines = [
      "■ " + r.title + " — 전자계약 체결 확인",
      "계약번호: " + r.no,
      "체결일시: " + r.completedAt + " (KST)",
      "보관 폴더: 보관함 / " + r.site,
      "서명자: " + r.signer.name + " / " + r.signer.phone + " / " + r.signer.email,
      "자필 확인 문구: \"" + r.typedPhrase + "\"",
      "이메일 인증: " + kst(r.otp.issuedAt) + " 발송 → " + kst(r.otp.verifiedAt) + " 일치",
      "핵심 조항 확인: " + (r.keyChecks || []).map(function (c) { return c.clause; }).join(", "),
      "SHA-256: " + (r.hash || "-"),
      "",
      "[기록]"
    ].concat((r.events || []).map(function (e) { return "- " + kst(e.at) + "  " + e.label + (e.detail ? " (" + e.detail + ")" : ""); }));
    var text = lines.join("\n");
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () {
      $("#btnCopy").textContent = "복사되었습니다";
      setTimeout(function () { $("#btnCopy").textContent = "증명서 텍스트 복사"; }, 1800);
    }).catch(function () {
      window.prompt("아래 내용을 복사해 주세요", text);
    });
  });
  $("#btnInbox").addEventListener("click", goInbox);
  $("#btnRestart").addEventListener("click", function () {
    location.href = location.pathname;
  });
  $("#backToInbox").addEventListener("click", goInbox);

  /* ============================================================ 보관함 이동 */
  function goInbox() {
    if (!SP.session.get()) { goHome(); return; }
    state.step = 1;
    loadInbox(true);
  }
  function goHome() {
    showView("home");
    state.model = null; state.contractId = ""; state.pendingCid = ""; state.events = [];
    $("#stepper").hidden = false;
    $("#gate").hidden = true;
  }

  /* ============================================================ 관리자 모드 */
  function openAdmin() {
    $("#adminPanel").hidden = false;
    $("#actionbar").hidden = true;
    $("#view-home").hidden = true;
    $("#hero").hidden = true;
    $("#app").hidden = true;
    window.scrollTo({ top: 0 });
    fillAdminDefaults();
  }
  function closeAdmin() {
    $("#adminPanel").hidden = true;
    $("#app").hidden = false;
    location.href = location.pathname;
  }

  function adminModel() {
    var m = U.clone(SP.DEFAULT_CONTRACT);
    m.title = $("#admTitle").value.trim() || m.title;
    m.no = $("#admNo").value.trim();
    m.date = $("#admDate").value || "";
    m.period = $("#admPeriod").value.trim() || "[계약기간]";
    m.amount = $("#admAmount").value.replace(/[^0-9]/g, "") || "[계약금액]";
    m.phone = U.normalizePhone($("#admPhone").value);
    m.site = $("#admSiteName").value.trim();
    m.siteNo = $("#admGabBiz").value.trim();
    m.gab = {
      name: $("#admSiteName").value.trim() || "[상호명]",
      ceo: $("#admGabCeo").value.trim() || "[대표자명]",
      bizno: $("#admGabBiz").value.trim() || "[사업자번호]",
      addr: $("#admGabAddr").value.trim() || "[주소]",
      tel: $("#admGabTel").value.trim() || "[연락처]",
      email: $("#admGabEmail").value.trim() || "[이메일]"
    };
    m.special = $("#admSpecial").value.trim();
    var rows = $$("#admClauses .admclause");
    if (rows.length) {
      m.clauses = rows.map(function (row, i) {
        return {
          no: $(".admclause__no", row).value.trim() || ("제" + (i + 1) + "조"),
          title: $(".admclause__title", row).value.trim(),
          body: $(".admclause__body", row).value,
          key: $(".admclause__key", row).checked
        };
      });
    }
    return m;
  }

  function fillAdminDefaults() {
    var d = SP.DEFAULT_CONTRACT;
    if (!$("#admTitle").value) $("#admTitle").value = d.title;
    if (!$("#admSiteName").value) $("#admSiteName").value = "(주)샘플푸드";
    if (!$("#admGabCeo").value) $("#admGabCeo").value = "홍길동";
    if (!$("#admGabEmail").value) $("#admGabEmail").value = "sample@example.com";
    if (!$("#admDate").value) $("#admDate").value = new Date().toISOString().slice(0, 10);
    if (!$("#admClauses").children.length) {
      $("#admClauses").innerHTML = d.clauses.map(function (c, i) {
        return '<div class="admclause">' +
          '<div class="admclause__row"><input class="field__input admclause__no" type="text" value="' + esc(c.no) + '" aria-label="조항 번호" />' +
          '<input class="field__input admclause__title" type="text" value="' + esc(c.title) + '" aria-label="조항 제목" />' +
          '<label class="admclause__keywrap"><input class="admclause__key" type="checkbox"' + (c.key ? " checked" : "") + ' /> 핵심</label></div>' +
          '<textarea class="field__input field__textarea admclause__body" rows="3" aria-label="조항 본문">' + esc(c.body) + "</textarea></div>";
      }).join("");
    }
  }

  $("#adminBuild").addEventListener("click", function () {
    var m = adminModel();
    if (!m.phone || U.phoneDigits(m.phone).length < 10) { alert("받는 분 휴대폰 번호를 입력해 주세요."); return; }
    if (!m.site) { alert("대상 사업장(매장명)을 입력해 주세요."); return; }
    var link = SP.links.forPayload(m);
    $("#admLink").value = link;
    $("#admJson").value = JSON.stringify(m, null, 2);
    $("#adminPreview").disabled = false; $("#adminCopyLink").disabled = false; $("#adminCopyJson").disabled = false;
    $("#adminPreview").dataset.link = link;
  });

  $("#adminSend").addEventListener("click", function () {
    var m = adminModel();
    if (!m.phone || U.phoneDigits(m.phone).length < 10) { alert("받는 분 휴대폰 번호를 입력해 주세요."); return; }
    if (!m.site) { alert("대상 사업장(매장명)을 입력해 주세요."); return; }
    var btn = this; btn.disabled = true; btn.textContent = "발송 중…";
    SP.contracts.send({
      phone: m.phone, siteName: m.site, siteBiz: $("#admGabBiz").value.trim(), siteEmail: $("#admGabEmail").value.trim(),
      payload: m, adminKey: $("#admKey").value || SP.CONFIG.adminKey
    }).then(function (res) {
      var link = SP.isLive() ? SP.links.forId(res.id) : res.link;
      $("#admLink").value = link;
      $("#admJson").value = JSON.stringify(m, null, 2);
      $("#adminPreview").dataset.link = link;
      $("#adminPreview").disabled = false; $("#adminCopyLink").disabled = false; $("#adminCopyJson").disabled = false;
      alert("계약서를 발송했습니다.\n계약번호: " + res.id + "\n보관 폴더: " + m.site + "\n\n" + link);
    }).catch(function (err) { alert(err.message || "발송하지 못했습니다."); })
      .then(function () { btn.disabled = false; btn.textContent = "서버로 발송 (짧은 링크)"; });
  });

  $("#adminPreview").addEventListener("click", function () {
    var link = this.dataset.link; if (link) window.open(link, "_blank");
  });
  $("#adminCopyLink").addEventListener("click", function () {
    var v = $("#admLink").value; if (!v) return;
    (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(function () { alert("링크를 복사했습니다."); })
      .catch(function () { $("#admLink").select(); document.execCommand("copy"); });
  });
  $("#adminCopyJson").addEventListener("click", function () {
    var v = $("#admJson").value; if (!v) return;
    (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(function () { alert("JSON을 복사했습니다."); })
      .catch(function () { $("#admJson").select(); document.execCommand("copy"); });
  });
  $("#adminReset").addEventListener("click", function () { location.href = location.pathname + "?admin=1"; });
  $("#adminClose").addEventListener("click", closeAdmin);
  $("#homeAdminBtn").addEventListener("click", openAdmin);
  $("#inboxAdminBtn").addEventListener("click", openAdmin);

  /* ============================================================ 초기화 */
  function init() {
    $("#modeBadge").textContent = SP.modeLabel();
    $("#modeBadge").className = "header__badge" + (SP.isLive() ? " is-live" : "");
    $("#demoNote").hidden = SP.isLive();
    refreshAccount();

    pad = new SignaturePad($("#signCanvas"));
    initSigner();
    initOtp();
    initPhrase();

    $("#accountChip").addEventListener("click", goInbox);
    $("#inboxLogout").addEventListener("click", function () {
      SP.auth.logout(); refreshAccount(); goHome();
    });

    $("#siteAddBtn").addEventListener("click", function () {
      $("#siteAddForm").hidden = false;
      $("#siteName").focus();
    });
    $("#siteAddCancel").addEventListener("click", function () { $("#siteAddForm").hidden = true; });
    $("#siteAddSave").addEventListener("click", function () {
      var btn = this; btn.disabled = true;
      SP.sites.add({ name: $("#siteName").value, bizno: $("#siteBiz").value, email: $("#siteEmail").value })
        .then(function () {
          $("#siteAddForm").hidden = true;
          $("#siteName").value = ""; $("#siteBiz").value = ""; $("#siteEmail").value = "";
          return loadInbox(true);
        })
        .catch(function (err) { alert(err.message || "사업장을 저장하지 못했습니다."); })
        .then(function () { btn.disabled = false; });
    });

    $("#homeLinkForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var raw = $("#homeLinkUrl").value.trim();
      if (!raw) return;
      try {
        var url = new URL(raw, location.href);
        var q = url.searchParams;
        if (q.get("c") || q.get("data")) { location.href = url.toString(); return; }
        if (q.get("cid") || q.get("id")) { location.href = url.toString(); return; }
        if (/^SP-[A-Z0-9-]+$/i.test(raw)) { location.href = location.pathname + "?cid=" + encodeURIComponent(raw); return; }
        msg($("#homeLinkMsg"), "싸인패스 계약서 링크가 아닙니다. 링크 전체를 붙여 넣어 주세요.", "err");
      } catch (err) {
        msg($("#homeLinkMsg"), "링크 형식을 확인해 주세요.", "err");
      }
    });

    // 홈 로그인
    mountAuth($("#homeAuth"), {
      kind: "login",
      onDone: function () { loadInbox(); }
    });

    // URL 분기
    var q = new URLSearchParams(location.search);
    if (q.get("admin") === "1") { openAdmin(); return; }

    var cRaw = q.get("c") || q.get("data");
    var cid = q.get("cid") || q.get("id");
    if (cRaw) {
      try {
        var model = U.decodeContract(cRaw);
        openByPayload(model, cid || model.cid);
      } catch (err) {
        alert(err.message || "계약서 링크를 읽을 수 없습니다.");
        goHome();
      }
      return;
    }
    if (cid) { openById(cid); return; }

    if (SP.session.get()) loadInbox();
    else showView("home");
  }

  window.addEventListener("scroll", function () { if (state.view === "contract" && state.step === 1) updateScroll(); }, { passive: true });
  window.addEventListener("resize", function () {
    if (pad && state.view === "contract") pad.resize();
    if (state.step === 1) updateScroll();
  });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
