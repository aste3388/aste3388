/* ==========================================================================
   싸인패스 (Sign Pass) v2 — 모바일 전자계약 화면
   흐름 : 링크로 열기 → 계약서 확인 → 을 정보 입력 → 손가락 서명 → 동의 → 제출
          → GAS(구글 드라이브 싸인패스 폴더) 저장 / 미연결 시 로컬 테스트
   ========================================================================== */
(function () {
  "use strict";

  var SP = window.SignPass;
  var CO = SP.SUPPLIER;

  var LS = {
    gas: "signpass_v2_gas_url",
    records: "signpass_v2_records",
    customs: "signpass_v2_customs"
  };

  /* 드라이브 자동저장 기본 백엔드 — 2026-12-11 배포한 Apps Script 웹 앱
     (관리자 ?admin=1 화면에서 다른 주소를 넣으면 그 값이 우선) */
  var DEFAULT_GAS_URL = "https://script.google.com/macros/s/AKfycbw5VKsHFGmjWAKYR-orqBm-o09q2-S1k5MYRiaQwkPFvdz5YT_aFGf_d7rvKDWopzL_kQ/exec";

  /* 저장된 주소가 있으면 그 값(빈 값이면 로컬 테스트), 한 번도 저장한 적이 없으면 기본값을 씀 */
  function savedGasUrl() {
    try {
      var v = localStorage.getItem(LS.gas);
      return v === null ? DEFAULT_GAS_URL : v;
    } catch (e) { return DEFAULT_GAS_URL; }
  }

  var app = document.getElementById("app");
  var bar = document.getElementById("actionbar");
  var toastEl = document.getElementById("toast");
  var docNoEl = document.getElementById("docNo");
  var badgeEl = document.getElementById("statusBadge");

  var state = {
    view: "contract",
    contract: null,
    pad: null,
    record: null,
    result: null,
    busy: false,
    gasUrl: savedGasUrl()
  };

  /* ------------------------------------------------------------- helpers */
  function lsGet(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function lsJson(k, d) { try { return JSON.parse(localStorage.getItem(k) || d); } catch (e) { return JSON.parse(d); } }
  function lsPush(k, item) {
    var a = lsJson(k, "[]");
    a.unshift(item);
    lsSet(k, JSON.stringify(a.slice(0, 60)));
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function won(n) { return SP.won(n); }

  /** 계약별 갑 정보·브랜드 (관리자 화면에서 바꾼 값이 있으면 그것) */
  function supOf(c) { return (c && c.supplier) || SP.SUPPLIER; }
  function brandOf(c) { return (c && c.brand) || SP.BRAND; }

  function todayKst() {
    var d = new Date(Date.now() + 9 * 3600 * 1000);
    return d;
  }
  function stampKst() {
    var d = todayKst();
    var p = function (n) { return (n < 10 ? "0" : "") + n; };
    return d.getUTCFullYear() + "-" + p(d.getUTCMonth() + 1) + "-" + p(d.getUTCDate()) +
      " " + p(d.getUTCHours()) + ":" + p(d.getUTCMinutes()) + ":" + p(d.getUTCSeconds()) + " (KST)";
  }
  function ymdKst() {
    var d = todayKst();
    var p = function (n) { return (n < 10 ? "0" : "") + n; };
    return "" + d.getUTCFullYear() + p(d.getUTCMonth() + 1) + p(d.getUTCDate());
  }
  function dateKo(str) {
    var m = /(\d{4})\D+(\d{1,2})\D+(\d{1,2})/.exec(str || "");
    if (!m) return "";
    return m[1] + "년 " + Number(m[2]) + "월 " + Number(m[3]) + "일";
  }

  var toastTimer = null;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("show"); }, 2400);
  }

  function setBadge(kind, label) {
    badgeEl.className = "badge badge--" + kind;
    badgeEl.textContent = label;
  }

  function scrollToEl(el) {
    if (!el) return;
    var y = el.getBoundingClientRect().top + window.pageYOffset - 74;
    window.scrollTo({ top: y, behavior: "smooth" });
    el.classList.add("flash");
    setTimeout(function () { el.classList.remove("flash"); }, 1200);
  }

  function records() { return lsJson(LS.records, "[]"); }
  function recordFor(id) {
    var a = records();
    for (var i = 0; i < a.length; i++) if (a[i].contractId === id) return a[i];
    return null;
  }

  function baseUrl() {
    return location.origin + location.pathname;
  }

  /* ------------------------------------------------------------- routing */
  function boot() {
    var q = new URLSearchParams(location.search);
    var c = null;

    if (q.get("admin") === "1" || q.get("list") === "1") {
      state.view = "admin";
      renderAdmin();
      return;
    }
    if (q.get("c")) c = SP.getContract(q.get("c"));
    if (!c && q.get("d")) {
      try { c = SP.decode(q.get("d")); } catch (e) { c = null; }
    }
    if (!c) c = SP.getContract(SP.DEFAULT_ID);   // 기본 진입 = 1호(송산그린시티 새솔동본점)
    state.contract = c;
    renderContract(c);
  }

  /* ------------------------------------------------------------- 계약 화면 */
  function renderContract(c) {
    var signed = recordFor(c.id);
    docNoEl.textContent = c.docNo || "SIGN PASS";
    setBadge(signed ? "done" : "wait", signed ? "체결 완료" : "서명 대기");

    var h = [];
    h.push('<section class="doc">');
    h.push('<p class="doc__kicker">' + esc(c.kicker || "BRAND TRANSFER · OPENING CONSULTING AGREEMENT") + "</p>");
    h.push('<h1 class="doc__title">' + esc(c.title || "전수창업 계약서") + "</h1>");
    h.push('<p class="doc__sub">' + esc(c.subtitle || "") + "</p>");
    h.push('<div class="doc__rule"></div>');
    h.push('<div class="doc__meta">');
    h.push("<span>문서번호 <b>" + esc(c.docNo || "-") + "</b></span>");
    h.push("<span>작성일 <b>" + esc(c.written || "") + "</b></span>");
    h.push("<span>계약기간 <b>" + esc(c.period || "") + "</b></span>");
    h.push("</div>");
    h.push('<p class="doc__note">※ 브랜드의 공식 표기는 ‘' + esc(c.brand || SP.BRAND) + "’이며, 본 문서에서는 이를 그대로 사용한다.</p>");
    h.push('<p class="doc__note">※ 브랜드 자산(상표권·브랜드명·레시피·운영 노하우)은 개인사업자 「아성투에버 무역」(대표 한성욱, 413-20-02352)의 소유이며, 갑은 정당한 권한을 위임받아 본 전수창업을 수행한다.</p>');
    h.push("</section>");

    h.push(summaryCard(c));
    h.push(partiesCard(c));

    /* 계약서 전문 — 모바일에서는 제1조~제7조를 기본으로 모두 펼쳐 둡니다 */
    h.push('<section class="section" id="sec-clauses">');
    h.push('<div class="section__head"><h2 class="section__title">계약서 전문 <small>제1조 ~ 제7조</small></h2>' +
      '<button type="button" class="section__link" id="toggleAll">전체 접기</button></div>');
    h.push(clauseIndex(c));
    h.push('<div id="clauses">');
    SP.CLAUSES.forEach(function (cl) { h.push(clauseCard(c, cl)); });
    h.push("</div>");
    h.push(closingBlock(c));
    h.push("</section>");

    h.push(signBox(c));
    h.push(eulFormCard(c));
    h.push(padCard());
    h.push(consentCard());

    h.push('<p class="admin__foot no-print">' + esc(supOf(c).name) + " · 대표자 " + esc(supOf(c).ceo) + " · 사업자등록번호 " + esc(supOf(c).bizNo) +
      "<br/>문의 " + esc(supOf(c).tel) + " · " + esc(supOf(c).email) + "</p>");
    h.push('<p class="admin__foot no-print"><a href="?admin=1" style="color:#6B7671;text-decoration:underline">관리자 · 새 계약 링크 만들기</a></p>');

    app.innerHTML = h.join("");
    document.body.classList.remove("is-admin");

    /* 조항 접기/펼치기 — 기본은 전체 펼침 */
    var toggle = document.getElementById("toggleAll");
    toggle.addEventListener("click", function () {
      var all = app.querySelectorAll("#clauses details");
      var anyClosed = false;
      for (var i = 0; i < all.length; i++) if (!all[i].open) anyClosed = true;
      for (var j = 0; j < all.length; j++) all[j].open = anyClosed;
      toggle.textContent = anyClosed ? "전체 접기" : "전체 펼치기";
    });

    /* 조항 바로가기 (모바일 가로 스크롤 목차) */
    app.querySelectorAll("[data-clause]").forEach(function (b) {
      b.addEventListener("click", function () {
        var el = document.getElementById(b.getAttribute("data-clause"));
        if (el && !el.open) {
          el.open = true;
          toggle.textContent = "전체 접기";
        }
        scrollToEl(el);
      });
    });

    bindForm();
    state.pad = initPad(document.getElementById("padCanvas"));
    renderBar(c);
    updateBarState();
    if (signed) markSignedNotice(signed);
  }

  function summaryCard(c) {
    var pays = c.pays.map(function (p) {
      return '<div class="pay">' +
        '<div class="pay__l"><span class="pay__k">' + esc(p.label) + '</span>' +
        '<span class="pay__d">' + esc(p.due) + " · " + esc(p.desc) + "</span></div>" +
        '<div class="pay__v">' + won(p.total) + "원<small>VAT 포함</small></div></div>";
    }).join("");

    var chips = (c.scope || []).map(function (s, i) {
      return '<span class="chip' + (i ? " chip--burg" : "") + '">' + esc(s) + "</span>";
    }).join("");

    return '<section class="section"><div class="card sum">' +
      '<div class="sum__top">' +
      '<span class="sum__label">계 약 개 요</span>' +
      '<p class="sum__name">' + esc(c.brand || SP.BRAND) + "</p>" +
      '<p class="sum__store">' + esc(c.store || "") + " · 계약 당사자 " + esc(supOf(c).name) + "</p>" +
      "</div>" +
      '<div class="sum__amount"><div><span class="sum__amount-k">총 계약금액<small>VAT 포함</small></span></div>' +
      '<div class="sum__amount-v"><strong>' + won(c.total) + "원</strong><span>공급가 " + won(c.supply) + " + 부가세 " + won(c.vat) + "</span></div></div>" +
      '<div class="pays">' + pays + "</div>" +
      '<div class="sum__addr"><b>대상 매장</b><span>' + esc(c.addr || "-") + "</span></div>" +
      '<div class="chips">' + chips + "</div>" +
      "</div></section>";
  }

  function partyRow(k, v, empty) {
    return '<div class="party__row"><div class="party__k">' + k + '</div><div class="party__v' +
      (empty ? " party__v--empty" : "") + '">' + v + "</div></div>";
  }

  function partiesCard(c) {
    var S = supOf(c);
    var sameOwner = S.bizNo === SP.SUPPLIERS.trade.bizNo;
    return '<section class="section"><div class="card party">' +
      '<div class="party__head party__head--gap">갑 (계약 당사자 · 전수 수행)<span>갑</span></div>' +
      partyRow("상호", "<b>" + esc(S.name) + "</b>") +
      partyRow("지위", "계약 당사자 · 전수 수행<br/>브랜드 소유자의 권한 위임을 받은 사업자") +
      partyRow("대표자", esc(S.ceo)) +
      partyRow("사업자등록번호", esc(S.bizNo)) +
      (S.corpNo ? partyRow("법인등록번호", esc(S.corpNo)) : "") +
      partyRow("주소", esc(S.addr)) +
      partyRow("연락처", esc(S.tel) + " · " + esc(S.email)) +
      partyRow("입금계좌", esc(S.bank)) +
      partyRow("브랜드 소유자", sameOwner ? "갑과 동일 (개인사업자 아성투에버 무역 · 413-20-02352)"
        : "개인사업자 아성투에버 무역<br/>대표 한성욱 · 413-20-02352") +
      '<div class="party__head party__head--eul">을 (공급받는 자 · 점주)<span>서명자</span></div>' +
      '<div class="party__row"><div class="party__k">상호</div><div class="party__v party__v--empty" id="out-biz">미입력</div></div>' +
      '<div class="party__row"><div class="party__k">대표자 / 성명</div><div class="party__v party__v--empty" id="out-name">미입력</div></div>' +
      '<div class="party__row"><div class="party__k">사업자등록번호<br/>/ 생년월일</div><div class="party__v party__v--empty" id="out-bizno">미입력</div></div>' +
      '<div class="party__row"><div class="party__k">주소</div><div class="party__v party__v--empty" id="out-addr">미입력</div></div>' +
      '<div class="party__row"><div class="party__k">연락처</div><div class="party__v party__v--empty" id="out-phone">미입력</div></div>' +
      "</div></section>";
  }

  function clauseIndex(c) {
    var chips = SP.CLAUSES.map(function (cl, i) {
      return '<button type="button" data-clause="cl-' + (i + 1) + '">' + esc(cl.no) + " " + esc(cl.t) + "</button>";
    }).join("");
    return '<div class="clause__index" aria-label="조항 바로가기">' + chips + "</div>";
  }

  function clauseCard(c, cl) {
    var body = [];
    (cl.p || []).forEach(function (p) { body.push("<p>" + SP.rep(p, c) + "</p>"); });

    if (cl.table) {
      if (cl.table.num) {
        body.push('<div class="scope">');
        cl.table.rows.forEach(function (r, i) {
          body.push('<div class="scope__item"><span class="scope__n">' + (i + 1) + "</span>" +
            '<span class="scope__t">' + esc(r[0]) + "</span>" +
            '<p class="scope__d">' + SP.rep(esc(r[1]), c) + "</p></div>");
        });
        body.push("</div>");
      } else {
        body.push('<div class="tl">');
        cl.table.rows.forEach(function (r) {
          body.push('<div class="tl__item"><div class="tl__d">' + SP.rep(esc(r[0]), c) + "</div>" +
            '<p class="tl__k">' + SP.rep(esc(r[1]), c) + "</p>" +
            '<p class="tl__v">' + SP.rep(esc(r[2]), c) + "</p></div>");
        });
        body.push("</div>");
      }
    }
    if (cl.pay) body.push(payTable(c));
    if (cl.list) {
      body.push('<ol class="clause__list">' + cl.list.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ol>");
    }
    (cl.after || []).forEach(function (p) { body.push("<p>" + SP.rep(p, c) + "</p>"); });
    if (cl.no === "제7조" && c.extra) body.push("<p>⑥ 【특약 3】 " + esc(c.extra) + "</p>");

    return '<details class="clause" id="cl-' + (SP.CLAUSES.indexOf(cl) + 1) + '" open>' +
      '<summary class="clause__sum"><span class="clause__no">' + esc(cl.no) + "</span>" +
      '<span class="clause__t">' + esc(cl.t) + '</span><span class="clause__x"></span></summary>' +
      '<div class="clause__body">' + body.join("") + "</div></details>";
  }

  function payTable(c) {
    var rows = c.pays.map(function (p) {
      return '<div class="paytable__row"><div class="paytable__top">' +
        '<span class="paytable__k">' + esc(p.label) + "</span>" +
        '<span class="paytable__v">' + won(p.total) + "원</span></div>" +
        '<p class="paytable__d">' + esc(p.due) + " · " + esc(p.desc) + "</p>" +
        '<p class="paytable__s">공급가액 ' + won(p.supply) + "원 + 부가세 " + won(p.vat) + "원</p></div>";
    }).join("");
    return '<div class="paytable">' + rows +
      '<div class="paytable__total"><span>합계 (VAT 포함)</span><strong>' + won(c.total) + "원</strong></div>" +
      '<div class="paytable__total" style="background:#FCFDFC;color:#6B7671;font-weight:600">' +
      "<span>공급가액 " + won(c.supply) + "원 + 부가세 " + won(c.vat) + "원</span><span></span></div></div>";
  }

  function closingBlock(c) {
    var ko = dateKo(c.written) || dateKo(ymdKst().replace(/(\d{4})(\d{2})(\d{2})/, "$1-$2-$3"));
    return '<div class="closing"><p>' + esc(SP.CLOSING) + "</p>" +
      '<p class="closing__date">' + esc(ko) + "</p></div>";
  }

  function signBox(c) {
    var S = supOf(c);
    return '<section class="section"><div class="card signbox"><div class="signbox__grid">' +
      '<div class="signbox__cell"><div class="signbox__who signbox__who--gap">갑 · 계약 당사자</div>' +
      '<p class="signbox__name">' + esc(S.name) + "</p>" +
      '<p class="signbox__meta">대표자 ' + esc(S.ceo.replace(/\s*\(.*\)/, "")) + "<br/>" + esc(S.bizNo) + "</p>" +
      '<img class="seal" src="' + esc(S.seal || "assets/seal.png") + '" alt="' + esc(S.name) + ' 인감" />' +
      "</div>" +
      '<div class="signbox__cell"><div class="signbox__who signbox__who--eul">을 · 점주</div>' +
      '<p class="signbox__name" id="sign-name">—</p>' +
      '<p class="signbox__meta" id="sign-bizno">사업자등록번호 —</p>' +
      '<div class="signbox__pad" id="sign-pad"><span>손가락 서명</span></div>' +
      "</div></div>" +
      '<div class="signbox__note">' + esc(SP.CLOSING_NOTE) + "</div></div></section>";
  }

  function field(id, label, opts) {
    opts = opts || {};
    return '<div class="field"><label for="' + id + '">' + label +
      (opts.req ? '<span class="req">*</span>' : '<span class="opt">' + (opts.optText || "선택") + "</span>") + "</label>" +
      '<input id="' + id + '" name="' + id + '" type="' + (opts.type || "text") + '" ' +
      'inputmode="' + (opts.inputmode || "text") + '" autocomplete="' + (opts.ac || "off") + '" ' +
      'value="' + esc(opts.val || "") + '" ' +
      'placeholder="' + esc(opts.ph || "") + '" />' +
      (opts.hint ? '<p class="field__hint">' + opts.hint + "</p>" : "") + "</div>";
  }

  function eulFormCard() {
    return '<section class="section" id="sec-form"><div class="section__head">' +
      '<h2 class="section__title">을 정보 입력 <small>계약서에 그대로 기재됩니다</small></h2></div>' +
      '<div class="card form">' +
      field("f-name", "성함", { req: true, ph: "예) 홍길동", ac: "name" }) +
      '<div class="field--split">' +
      field("f-biz", "상호명", { ph: "예) 황금꽃게보리밥", ac: "organization" }) +
      field("f-bizno", "사업자번호 / 생년월일", { ph: "000-00-00000", inputmode: "numeric" }) +
      "</div>" +
      field("f-phone", "연락처", { req: true, type: "tel", inputmode: "tel", ph: "010-0000-0000", ac: "tel" }) +
      field("f-addr", "주소", { req: true, ph: "예) 경기도 화성시 …", ac: "street-address" }) +
      "</div></section>";
  }

  function padCard() {
    return '<section class="section" id="sec-pad"><div class="section__head">' +
      '<h2 class="section__title">손가락 서명 <small>아래 칸에 직접 서명해 주세요</small></h2></div>' +
      '<div class="card padbox">' +
      '<div class="padbox__head"><span class="padbox__title">서명<span class="req">*</span></span>' +
      '<button type="button" class="padbox__reset" id="padReset">다시 쓰기</button></div>' +
      '<div class="pad" id="pad"><canvas id="padCanvas"></canvas>' +
      '<div class="pad__hint"><b>손가락으로 서명해 주세요</b><span>서명이 끝나면 아래 [동의]에 체크하세요</span></div></div>' +
      '<p class="pad__line"><span>서명자 : <b id="pad-name">—</b></span><span>화면을 회전하면 다시 써 주세요</span></p>' +
      "</div></section>";
  }

  function consentCard() {
    return '<section class="section" id="sec-consent"><div class="card">' +
      '<div class="consent"><input type="checkbox" id="f-consent" />' +
      '<label for="f-consent">위 계약서의 <b>전문을 확인</b>하였고, 전자서명으로 체결하는 것에 <b>동의</b>합니다. ' +
      "본 동의는 「전자문서 및 전자서명법」에 따른 전자서명으로서 서면 서명과 동일한 효력을 가집니다.</label></div>" +
      "</div></section>";
  }

  /* ------------------------------------------------------------- 하단 바 */
  function renderBar(c) {
    bar.hidden = false;
    bar.innerHTML = '<div class="actionbar__inner">' +
      '<div class="actionbar__status" id="barStatus"></div>' +
      '<button type="button" class="btn btn--primary" id="btnSubmit">' +
      '<svg class="btn__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><path d="M2 2l7.586 7.586"/><circle cx="11" cy="11" r="2"/></svg>' +
      "서명 완료 및 제출</button></div>";
    document.getElementById("btnSubmit").addEventListener("click", onSubmit);
  }

  function eulValues() {
    var g = function (id) { var e = document.getElementById(id); return e ? e.value.trim() : ""; };
    return {
      name: g("f-name"), biz: g("f-biz"), bizno: g("f-bizno"),
      phone: g("f-phone"), addr: g("f-addr"),
      consent: !!(document.getElementById("f-consent") && document.getElementById("f-consent").checked),
      signed: !!(state.pad && state.pad.hasInk())
    };
  }

  function updateBarState() {
    var v = eulValues();
    var infoOk = v.name.length >= 2 && v.phone.replace(/\D/g, "").length >= 9 && v.addr.length >= 5;
    var st = document.getElementById("barStatus");
    if (!st) return;
    var dot = function (ok, label) {
      return '<span style="display:inline-flex;align-items:center;gap:4px;color:' + (ok ? "#2D6A4F" : "#9AA49E") + '">' +
        '<span style="width:5px;height:5px;border-radius:50%;background:' + (ok ? "#2D6A4F" : "#C6D0C9") + '"></span>' + label + "</span>";
    };
    st.innerHTML = dot(infoOk, "정보") + dot(v.signed, "서명") + dot(v.consent, "동의") +
      '<span style="color:#B0BAB4">' + (state.gasUrl ? "드라이브 저장" : "로컬 테스트") + "</span>";
  }

  function bindForm() {
    ["f-name", "f-biz", "f-bizno", "f-phone", "f-addr"].forEach(function (id) {
      var e = document.getElementById(id);
      if (!e) return;
      var sync = function () { syncEul(); updateBarState(); };
      e.addEventListener("input", sync);
      e.addEventListener("change", sync);
    });
    var cons = document.getElementById("f-consent");
    if (cons) cons.addEventListener("change", updateBarState);

    var reset = document.getElementById("padReset");
    if (reset) reset.addEventListener("click", function () {
      state.pad.clear();
      var sp = document.getElementById("sign-pad");
      if (sp) sp.innerHTML = "<span>손가락 서명</span>";
      updateBarState();
    });

    window.addEventListener("orientationchange", function () {
      setTimeout(function () { if (state.pad) state.pad.resize(); }, 260);
    });
  }

  function syncEul() {
    var v = eulValues();
    var set = function (id, val, empty) {
      var e = document.getElementById(id);
      if (!e) return;
      e.textContent = val || "미입력";
      e.classList.toggle("party__v--empty", !val);
    };
    set("out-biz", v.biz);
    set("out-name", v.name);
    set("out-bizno", v.bizno);
    set("out-addr", v.addr);
    set("out-phone", v.phone);

    var sn = document.getElementById("sign-name");
    if (sn) sn.textContent = v.name || "—";
    var sb = document.getElementById("sign-bizno");
    if (sb) sb.textContent = "사업자등록번호 " + (v.bizno || "—");
    var pn = document.getElementById("pad-name");
    if (pn) pn.textContent = v.name || "—";

    if (state.pad && state.pad.hasInk() && v.name) {
      var sp = document.getElementById("sign-pad");
      if (sp && !sp.querySelector("img")) {
        sp.innerHTML = '<img src="' + state.pad.dataUrl() + '" alt="을 서명" />';
      }
    }
  }

  function markSignedNotice(rec) {
    var box = document.getElementById("sec-consent");
    if (!box) return;
    var d = document.createElement("div");
    d.className = "notice notice--ok";
    d.innerHTML = "<span>이 계약은 <b>" + esc(rec.signedAt) + "</b>에 체결되었습니다. 같은 계약을 다시 제출하면 새 체결로 기록됩니다.</span>";
    box.appendChild(d);
  }

  /* ------------------------------------------------------------- 서명 패드 */
  function initPad(canvas) {
    var ctx = canvas.getContext("2d");
    var strokes = [];
    var cur = null;
    var drawing = false;
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    var W = 0, H = 0;

    function resize() {
      var t = document.getElementById("pad");
      if (!t) return;
      var r = t.getBoundingClientRect();
      W = Math.max(1, Math.round(r.width));
      H = Math.max(1, Math.round(r.height));
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineWidth = 2.8;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#161B18";
      redraw();
    }

    function pos(e) {
      var r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    function drawStroke(s) {
      if (!s.pts.length) return;
      ctx.beginPath();
      if (s.pts.length === 1) {
        ctx.arc(s.pts[0].x, s.pts[0].y, 1.4, 0, Math.PI * 2);
        ctx.fillStyle = "#161B18";
        ctx.fill();
        return;
      }
      ctx.moveTo(s.pts[0].x, s.pts[0].y);
      for (var i = 1; i < s.pts.length - 1; i++) {
        var mx = (s.pts[i].x + s.pts[i + 1].x) / 2;
        var my = (s.pts[i].y + s.pts[i + 1].y) / 2;
        ctx.quadraticCurveTo(s.pts[i].x, s.pts[i].y, mx, my);
      }
      var last = s.pts[s.pts.length - 1];
      ctx.lineTo(last.x, last.y);
      ctx.stroke();
    }

    function redraw() {
      ctx.clearRect(0, 0, W, H);
      strokes.forEach(drawStroke);
      document.getElementById("pad").classList.toggle("is-drawn", hasInk());
    }

    function hasInk() {
      var n = 0;
      strokes.forEach(function (s) { n += s.pts.length; });
      return n >= 2;
    }

    function down(e) {
      e.preventDefault();
      canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
      drawing = true;
      cur = { pts: [pos(e)] };
      strokes.push(cur);
      redraw();
      if (navigator.vibrate) navigator.vibrate(6);
    }
    function move(e) {
      if (!drawing || !cur) return;
      e.preventDefault();
      cur.pts.push(pos(e));
      redraw();
    }
    function up(e) {
      if (!drawing) return;
      drawing = false;
      cur = null;
      redraw();
      updateBarState();
      syncEul();
    }

    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    canvas.addEventListener("pointerleave", up);
    canvas.addEventListener("touchstart", function (e) { e.preventDefault(); }, { passive: false });

    resize();
    window.addEventListener("resize", function () { setTimeout(resize, 120); });

    return {
      hasInk: hasInk,
      clear: function () { strokes = []; redraw(); },
      resize: resize,
      dataUrl: function () {
        /* 잉크 영역만 잘라 투명 PNG로 */
        var minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
        strokes.forEach(function (s) {
          s.pts.forEach(function (p) {
            if (p.x < minX) minX = p.x;
            if (p.y < minY) minY = p.y;
            if (p.x > maxX) maxX = p.x;
            if (p.y > maxY) maxY = p.y;
          });
        });
        if (maxX < minX) return "";
        var pad = 12;
        minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
        maxX = Math.min(W, maxX + pad); maxY = Math.min(H, maxY + pad);
        var w = Math.max(1, maxX - minX), hh = Math.max(1, maxY - minY);
        var scale = Math.min(3, 620 / w);
        var out = document.createElement("canvas");
        out.width = Math.round(w * scale);
        out.height = Math.round(hh * scale);
        var octx = out.getContext("2d");
        octx.translate(-minX * scale, -minY * scale);
        octx.scale(scale, scale);
        octx.lineWidth = 2.8; octx.lineCap = "round"; octx.lineJoin = "round"; octx.strokeStyle = "#161B18";
        strokes.forEach(function (s) {
          if (!s.pts.length) return;
          if (s.pts.length === 1) {
            octx.beginPath(); octx.arc(s.pts[0].x, s.pts[0].y, 1.4, 0, Math.PI * 2);
            octx.fillStyle = "#161B18"; octx.fill(); return;
          }
          octx.beginPath();
          octx.moveTo(s.pts[0].x, s.pts[0].y);
          for (var i = 1; i < s.pts.length - 1; i++) {
            var mx = (s.pts[i].x + s.pts[i + 1].x) / 2;
            var my = (s.pts[i].y + s.pts[i + 1].y) / 2;
            octx.quadraticCurveTo(s.pts[i].x, s.pts[i].y, mx, my);
          }
          var l = s.pts[s.pts.length - 1];
          octx.lineTo(l.x, l.y);
          octx.stroke();
        });
        return out.toDataURL("image/png");
      }
    };
  }

  /* ------------------------------------------------------------- 제출 */
  function onSubmit() {
    if (state.busy) return;
    var v = eulValues();
    if (v.name.length < 2) return need("f-name", "성함을 입력해 주세요");
    if (v.phone.replace(/\D/g, "").length < 9) return need("f-phone", "연락처를 정확히 입력해 주세요");
    if (v.addr.length < 5) return need("f-addr", "주소를 입력해 주세요");
    if (!v.signed) return needPad("서명 패드에 손가락으로 서명해 주세요");
    if (!v.consent) return needConsent("계약 내용 확인 및 전자서명 동의에 체크해 주세요");

    var c = state.contract;
    var sig = state.pad.dataUrl();
    var rec = {
      action: "sign",
      contractId: c.id,
      docNo: c.docNo,
      title: c.shortName,
      store: c.store,
      eulName: v.name,
      eulBiz: v.biz,
      eulBizNo: v.bizno,
      eulPhone: v.phone,
      eulAddr: v.addr,
      supply: c.supply,
      vat: c.vat,
      total: c.total,
      deposit: c.deposit,
      balance: c.balance,
      signaturePngBase64: sig,
      signedAt: stampKst(),
      contractText: SP.contractText(c),
      userAgent: navigator.userAgent,
      pageUrl: location.href.split("?")[0]
    };

    state.busy = true;
    var btn = document.getElementById("btnSubmit");
    btn.disabled = true;
    btn.textContent = state.gasUrl ? "드라이브로 전송 중…" : "체결본 정리 중…";

    var after = function (extra) {
      state.busy = false;
      var full = Object.assign({}, rec, extra || {});
      lsPush(LS.records, { contractId: rec.contractId, signedAt: rec.signedAt, name: rec.eulName, where: full.where || "local" });
      state.record = full;
      showDone(full);
    };

    if (!state.gasUrl) {
      setTimeout(function () {
        after({ where: "local", folderUrl: "" });
      }, 420);
      return;
    }

    postGas(rec).then(function (res) {
      if (res && res.ok) after({ where: "drive", folderUrl: res.folderUrl || "", pdfUrl: res.pdfUrl || res.htmlUrl || "" });
      else after({ where: "drive-unconfirmed", error: (res && res.error) || "응답 확인 필요" });
    }).catch(function () {
      /* CORS로 응답을 못 받는 환경: no-cors 로 한 번 더 보내고 확인 필요로 안내 */
      fetch(state.gasUrl, { method: "POST", mode: "no-cors", body: formBody(rec) })
        .then(function () { after({ where: "drive-unconfirmed" }); })
        .catch(function (e) {
          state.busy = false;
          btn.disabled = false;
          btn.textContent = "서명 완료 및 제출";
          var box = document.getElementById("sec-consent");
          var d = document.createElement("div");
          d.className = "notice notice--err";
          d.innerHTML = "<span><b>전송에 실패했습니다.</b> 네트워크를 확인하고 다시 눌러 주세요. (입력한 내용은 그대로 남아 있습니다)</span>";
          box.appendChild(d);
          toast("전송 실패 · 다시 시도해 주세요");
        });
    });
  }

  function formBody(obj) {
    var b = new URLSearchParams();
    b.append("payload", JSON.stringify(obj));
    return b;
  }

  function postGas(obj) {
    return fetch(state.gasUrl, { method: "POST", body: formBody(obj) })
      .then(function (r) {
        return r.text().then(function (t) {
          var j = null;
          try { j = JSON.parse(t); } catch (e) { j = null; }
          if (!j) throw new Error("bad response");
          return j;
        });
      });
  }

  function need(id, msg) {
    toast(msg);
    var e = document.getElementById(id);
    scrollToEl(e || document.getElementById("sec-form"));
    if (e) setTimeout(function () { e.focus({ preventScroll: true }); }, 320);
  }
  function needPad(msg) {
    toast(msg);
    scrollToEl(document.getElementById("sec-pad"));
  }
  function needConsent(msg) {
    toast(msg);
    scrollToEl(document.getElementById("sec-consent"));
  }

  /* ------------------------------------------------------------- 체결 완료 */
  function hashShort(str) {
    var h1 = 0x811c9dc5, h2 = 0x1000193;
    for (var i = 0; i < str.length; i++) {
      h1 ^= str.charCodeAt(i); h1 = (h1 * 0x01000193) >>> 0;
      h2 = ((h2 << 5) + h2 + str.charCodeAt(i)) >>> 0;
    }
    return ("00000000" + h1.toString(16)).slice(-8) + ("00000000" + h2.toString(16)).slice(-8);
  }

  function showDone(rec) {
    bar.hidden = false;
    document.body.classList.add("is-done");
    docNoEl.textContent = rec.docNo || "SIGN PASS";
    setBadge("done", "체결 완료");

    var where = {
      drive: "구글 드라이브 ‘싸인패스’ 폴더에 저장되었습니다.",
      "drive-unconfirmed": "드라이브로 전송 요청을 보냈습니다. 드라이브 ‘싸인패스’ 폴더에서 확인해 주세요.",
      local: "이 브라우저에만 기록되었습니다 (GAS 미연결)."
    }[rec.where] || "체결이 기록되었습니다.";

    var subline = rec.where === "drive"
      ? "체결본·서명 이미지·기록이 함께 보관됩니다. 아래에서 인쇄하거나 PDF로 저장해 두세요."
      : "아래 [체결본 인쇄 · PDF 저장]으로 PDF를 저장해 두시면 됩니다.";

    var hash = hashShort(JSON.stringify(rec).slice(0, 4000));

    var whereShort = {
      drive: "구글 드라이브 · 싸인패스 폴더",
      "drive-unconfirmed": "드라이브 전송 요청 (확인 필요)",
      local: "로컬 테스트 · 드라이브 미저장"
    }[rec.where] || "-";

    var rows = [
      ["계약명", rec.title],
      ["문서번호", rec.docNo || "-"],
      ["서명자", rec.eulName + (rec.eulBiz ? " (" + rec.eulBiz + ")" : "")],
      ["연락처", rec.eulPhone],
      ["주소", rec.eulAddr],
      ["계약금액", won(rec.total) + "원 (VAT 포함)"],
      ["체결일시", rec.signedAt],
      ["보관", whereShort]
    ];

    var h = [];
    h.push('<div class="done">');
    h.push('<div class="done__mark"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></div>');
    h.push('<h1 class="done__title">체결이 완료되었습니다</h1>');
    h.push('<p class="done__sub">' + esc(where) + "<br/>" + esc(subline) + "</p>");
    h.push('<div class="card done__card"><dl style="margin:0">');
    rows.forEach(function (r) {
      h.push('<div class="done__row"><dt>' + r[0] + "</dt><dd>" + esc(r[1] || "-") + "</dd></div>");
    });
    h.push("</dl>");
    h.push('<div class="done__sign">' +
      '<div class="done__sign-l"><div class="signbox__who signbox__who--eul">을 · 서명</div>' +
      '<div style="font-size:12px;font-weight:700;margin-top:3px">' + esc(rec.eulName) + "</div></div>" +
      '<img class="sig" src="' + rec.signaturePngBase64 + '" alt="서명" />' +
      '<img class="seal" src="' + esc(supOf(state.contract).seal || "assets/seal.png") + '" alt="갑 인감" /></div>');
    h.push("</div>");
    h.push('<div class="done__actions no-print">');
    h.push('<button type="button" class="btn btn--ghost btn--sm" id="btnBack">계약서 다시 보기</button>');
    if (rec.folderUrl) h.push('<a class="btn btn--ghost btn--sm" href="' + esc(rec.folderUrl) + '" target="_blank" rel="noopener">드라이브 폴더 열기</a>');
    h.push("</div>");
    h.push('<p class="done__hash">문서 확인값 ' + hash + " · " + esc(rec.userAgent.slice(0, 70)) + "</p>");
    h.push("</div>");

    app.innerHTML = h.join("");
    window.scrollTo({ top: 0, behavior: "auto" });

    bar.hidden = false;
    bar.innerHTML = '<div class="actionbar__inner" style="display:grid;grid-template-columns:1fr 92px;gap:8px">' +
      '<button type="button" class="btn btn--primary" id="btnPrint">체결본 인쇄 · PDF 저장</button>' +
      '<a class="btn btn--ghost" href="' + esc(baseUrl()) + '">처음으로</a></div>';

    document.getElementById("btnPrint").addEventListener("click", printAll);
    document.getElementById("btnBack").addEventListener("click", function () {
      var c = state.contract;
      renderContract(c);
      window.scrollTo({ top: 0 });
    });
  }

  function preparePrint() {
    var all = app.querySelectorAll("#clauses details");
    for (var i = 0; i < all.length; i++) all[i].open = true;
    if (state.pad && state.pad.hasInk()) {
      var sp = document.getElementById("sign-pad");
      if (sp) sp.innerHTML = '<img src="' + state.pad.dataUrl() + '" alt="을 서명" />';
    }
    document.body.classList.add("printing");
  }

  function fillFromRecord(rec) {
    var map = { "f-name": rec.eulName, "f-biz": rec.eulBiz, "f-bizno": rec.eulBizNo, "f-phone": rec.eulPhone, "f-addr": rec.eulAddr };
    Object.keys(map).forEach(function (id) {
      var e = document.getElementById(id);
      if (e) e.value = map[id] || "";
    });
    syncEul();
    var sp = document.getElementById("sign-pad");
    if (sp && rec.signaturePngBase64) sp.innerHTML = '<img src="' + rec.signaturePngBase64 + '" alt="을 서명" />';
  }

  /** 체결본 인쇄 — 체결 완료 화면에서 누르면 계약서 전문 + 서명란을 다시 그려 인쇄합니다. */
  function printAll() {
    var wasDone = document.body.classList.contains("is-done");
    var rec = state.record;
    if (wasDone && rec) {
      document.body.classList.remove("is-done");
      renderContract(state.contract);
      fillFromRecord(rec);
      bar.hidden = true;
    }
    preparePrint();
    setTimeout(function () {
      window.print();
      setTimeout(function () {
        document.body.classList.remove("printing");
        if (wasDone && rec) showDone(rec);
      }, 500);
    }, 150);
  }

  /* ------------------------------------------------------------- 관리자 */
  function renderAdmin() {
    document.body.classList.add("is-admin");
    bar.hidden = true;
    docNoEl.textContent = "SIGN PASS · ADMIN";
    setBadge("local", "관리자");

    var one = SP.getContract(SP.DEFAULT_ID);
    var oneLink = baseUrl() + "?c=" + one.id;
    var customs = lsJson(LS.customs, "[]");

    var h = [];
    h.push('<section class="admin__head"><h1 class="admin__title">싸인패스 · 링크 관리</h1>' +
      '<p class="admin__sub">계약서 링크를 만들어 카카오톡·문자로 보내면, 점주가 로그인 없이 바로 열어 서명합니다.<br/>' +
      "서명이 끝나면 체결본이 드라이브 ‘싸인패스’ 폴더에 저장됩니다.</p></section>");

    /* 1호 계약 */
    h.push('<section class="section"><div class="section__head"><h2 class="section__title">1호 계약 <small>송산그린시티 새솔동본점 전수창업</small></h2></div>');
    h.push('<div class="card"><div class="list"><div class="list__item">' +
      '<div class="list__no">01</div><div class="list__body">' +
      '<div class="list__name">' + esc(one.shortName) + "</div>" +
      '<div class="list__meta">' + esc(one.docNo) + " · " + won(one.total) + "원 (VAT 포함) · 착수 " + esc(one.startDate) + "</div></div>" +
      '<button type="button" class="list__go" data-link="' + esc(oneLink) + '">링크 복사</button></div></div>' +
      '<div class="linkout" style="padding-top:0"><div class="linkout__btns">' +
      '<a class="btn btn--ghost btn--sm" href="?c=' + esc(one.id) + '">계약서 열기</a>' +
      '<button type="button" class="btn btn--sm kakao" data-share="' + esc(oneLink) + '" data-title="' + esc(one.shortName) + '">카카오톡으로 보내기</button>' +
      "</div></div></div></section>");

    /* 새 링크 만들기 */
    h.push('<section class="section"><div class="section__head"><h2 class="section__title">새 계약 링크 만들기 <small>브랜드·갑 정보·조항까지 폰에서 수정</small></h2></div>');
    h.push('<div class="card form">');
    h.push(field("a-brand", "브랜드명", { val: SP.BRAND, optText: "기본값", ph: SP.BRAND, hint: "기본값 그대로 두면 「" + esc(SP.BRAND) + "」으로 만듭니다." }));
    h.push(field("a-store", "매장명", { req: true, ph: "예) 송산그린시티 새솔동본점" }));
    h.push(field("a-name", "계약명", { ph: "비우면 자동으로 만듭니다", hint: "예) 수원 망포역점 · 제주푸른바다 황금꽃게 보리밥 전수창업 계약서" }));
    h.push('<div class="field--split">' +
      field("a-total", "총 계약금액 (VAT 포함)", { req: true, type: "text", inputmode: "numeric", ph: "4950000" }) +
      field("a-deposit", "1차 착수금 (VAT 포함)", { req: true, inputmode: "numeric", ph: "3300000" }) + "</div>");
    h.push('<div class="field--split">' +
      '<div class="field"><label for="a-start">착수일<span class="req">*</span></label>' +
      '<input id="a-start" type="date" value="2026-12-20" /></div>' +
      field("a-balance", "잔금 조건 (문구)", { ph: "전수 완료 시 (오픈 전)" }) + "</div>");
    h.push(field("a-addr", "대상 매장 주소", { req: true, ph: "경기도 …" }));

    /* 제1조 목적 문구 */
    h.push('<div class="field"><label for="a-purpose">제1조 목적 문구<span class="opt">비우면 표준</span></label>' +
      '<textarea id="a-purpose" rows="5" data-default="' + esc(SP.rep(SP.PURPOSE, { brand: SP.BRAND })) + '">' + esc(SP.rep(SP.PURPOSE, { brand: SP.BRAND })) + "</textarea>" +
      '<p class="field__hint">계약서 제1조 ①에 그대로 들어갑니다. 「" + esc(SP.BRAND) + "」 부분은 브랜드명을 바꾸면 함께 바뀝니다.</p></div>');
    h.push(field("a-extra", "특약 (선택)", { ph: "추가로 정할 사항이 있으면 적어 주세요", hint: "제7조 ⑥【특약 3】으로 들어갑니다." }));

    /* 갑(계약 당사자) 정보 — 접이식 */
    h.push('<details class="supbox" id="supBox"><summary>갑(계약 당사자) 정보 수정 <span>기본값: 유한회사 아성투에버</span></summary><div class="supbox__body">');
    h.push('<div class="field"><label for="a-sup-preset">사업자 선택</label><select id="a-sup-preset">' +
      '<option value="corp">유한회사 아성투에버 (법인 · 769-81-00734)</option>' +
      '<option value="trade">아성투에버 무역 (개인 · 413-20-02352)</option>' +
      '<option value="custom">직접 입력</option></select>' +
      '<p class="field__hint">사업자를 고르면 아래 값이 바뀝니다. 고친 값 그대로 계약서·서명란·체결본에 반영됩니다.</p></div>');
    h.push(field("a-sup-name", "상호", { val: SP.SUPPLIER.name, optText: "기본값" }));
    h.push('<div class="field--split">' +
      field("a-sup-ceo", "대표자", { val: SP.SUPPLIER.ceo, optText: "기본값" }) +
      field("a-sup-bizno", "사업자등록번호", { val: SP.SUPPLIER.bizNo, inputmode: "numeric", optText: "기본값" }) + "</div>");
    h.push(field("a-sup-bank", "입금 계좌 (예금주 포함)", { val: SP.SUPPLIER.bank, optText: "기본값" }));
    h.push(field("a-sup-addr", "주소", { val: SP.SUPPLIER.addr, optText: "기본값" }));
    h.push('<div class="field--split">' +
      field("a-sup-tel", "연락처", { val: SP.SUPPLIER.tel, type: "tel", inputmode: "tel", optText: "기본값" }) +
      field("a-sup-email", "이메일", { val: SP.SUPPLIER.email, type: "email", inputmode: "email", optText: "기본값" }) + "</div>");
    h.push('<p class="field__hint">브랜드 소유자(개인사업자 아성투에버 무역) 표기는 계약서에 고정입니다.</p>');
    h.push("</div></details>");

    h.push('<button type="button" class="btn btn--primary" id="btnMake" style="margin-top:4px">링크 만들기</button>');
    h.push("</div></section>");

    h.push('<div id="linkResult"></div>');

    /* 만든 링크 목록 */
    if (customs.length) {
      h.push('<section class="section"><div class="section__head"><h2 class="section__title">내가 만든 링크 <small>' + customs.length + "건</small></h2></div>");
      h.push('<div class="card"><div class="list">');
      customs.forEach(function (it, i) {
        h.push('<div class="list__item"><div class="list__no">' + (i + 2) + "</div>" +
          '<div class="list__body"><div class="list__name">' + esc(it.name) + "</div>" +
          '<div class="list__meta">' + esc(it.meta) + "</div></div>" +
          '<button type="button" class="list__go" data-link="' + esc(it.url) + '">링크 복사</button></div>');
      });
      h.push("</div></div></section>");
    }

    /* GAS 연결 */
    h.push('<section class="section"><div class="section__head"><h2 class="section__title">드라이브 저장 연결 (GAS)</h2></div>');
    h.push('<div class="card gasbox">' +
      '<div class="gasbox__row"><input id="a-gas" type="url" inputmode="url" placeholder="https://script.google.com/macros/s/…/exec" value="' + esc(state.gasUrl) + '" />' +
      '<button type="button" id="btnGas">저장</button></div>' +
      '<div class="gasbox__state" id="gasState">' + (state.gasUrl ? "연결됨 · 서명 완료 시 드라이브에 저장합니다" : "미연결 · 지금은 이 브라우저에만 기록됩니다") + "</div>" +
      "</div></section>");

    h.push('<p class="admin__foot">' + esc(CO.name) + " · 대표이사 " + esc(CO.ceo) + "<br/>이 화면은 대표님만 쓰는 화면입니다. 링크를 받은 점주에게는 계약서만 보입니다.</p>");

    app.innerHTML = h.join("");

    app.querySelectorAll("[data-link]").forEach(function (b) {
      b.addEventListener("click", function () { copy(b.getAttribute("data-link")); });
    });
    app.querySelectorAll("[data-share]").forEach(function (b) {
      b.addEventListener("click", function () {
        share(b.getAttribute("data-share"), b.getAttribute("data-title"));
      });
    });

    document.getElementById("btnMake").addEventListener("click", makeLink);
    var preset = document.getElementById("a-sup-preset");
    if (preset) preset.addEventListener("change", function () { applySupplierPreset(preset.value); });
    var brandInput = document.getElementById("a-brand");
    if (brandInput) brandInput.addEventListener("input", function () { refreshPurposeBrand(brandInput.value.trim() || SP.BRAND); });
    document.getElementById("btnGas").addEventListener("click", function () {
      var u = document.getElementById("a-gas").value.trim();
      state.gasUrl = u;
      lsSet(LS.gas, u);
      document.getElementById("gasState").textContent = u ? "연결됨 · 서명 완료 시 드라이브에 저장합니다" : "미연결 · 지금은 이 브라우저에만 기록됩니다";
      toast(u ? "GAS 주소를 저장했습니다" : "GAS 주소를 지웠습니다");
    });
  }

  /** 사업자 프리셋(법인 · 무역 · 직접 입력) 선택 시 갑 정보 칸을 채웁니다. */
  function applySupplierPreset(key) {
    if (key === "custom") return;
    var p = SP.SUPPLIERS[key];
    if (!p) return;
    var set = function (id, v) { var e = document.getElementById(id); if (e) e.value = v || ""; };
    set("a-sup-name", p.name);
    set("a-sup-ceo", p.ceo);
    set("a-sup-bizno", p.bizNo);
    set("a-sup-bank", p.bank);
    set("a-sup-addr", p.addr);
    set("a-sup-tel", p.tel);
    set("a-sup-email", p.email);
    toast(key === "trade" ? "아성투에버 무역으로 바꿨습니다" : "유한회사 아성투에버로 바꿨습니다");
  }

  /** 브랜드명을 고치면 제1조 목적 문구 안의 기본 브랜드명도 따라 바뀝니다(문구를 직접 고친 경우는 건드리지 않음). */
  function refreshPurposeBrand(brand) {
    var ta = document.getElementById("a-purpose");
    if (!ta) return;
    var prev = ta.getAttribute("data-default") || "";
    var next = SP.rep(SP.PURPOSE, { brand: brand });
    if (!prev || ta.value.trim() === prev.trim() || !ta.value.trim()) {
      ta.value = next;
      ta.setAttribute("data-default", next);
    }
  }

  /** 관리자 화면의 갑 정보 칸 → 계약 객체용 supplier */
  function readSupplier() {
    var g = function (id) { var e = document.getElementById(id); return e ? e.value.trim() : ""; };
    var sel = document.getElementById("a-sup-preset");
    var key = sel ? sel.value : "corp";
    var base = (key === "custom" ? SP.SUPPLIER : (SP.SUPPLIERS[key] || SP.SUPPLIER));
    return {
      name: g("a-sup-name") || base.name,
      ceo: g("a-sup-ceo") || base.ceo,
      bizNo: g("a-sup-bizno") || base.bizNo,
      corpNo: base.corpNo || "",
      addr: g("a-sup-addr") || base.addr,
      tel: g("a-sup-tel") || base.tel,
      email: g("a-sup-email") || base.email,
      bank: g("a-sup-bank") || base.bank
    };
  }

  function makeLink() {
    var g = function (id) { var e = document.getElementById(id); return e ? e.value.trim() : ""; };
    var store = g("a-store");
    var brand = g("a-brand") || SP.BRAND;
    var total = Number(g("a-total").replace(/[^\d]/g, ""));
    var deposit = Number(g("a-deposit").replace(/[^\d]/g, ""));
    var start = g("a-start");
    var addr = g("a-addr");
    if (!store) return toast("매장명을 입력해 주세요");
    if (!total) return toast("총 계약금액을 입력해 주세요");
    if (!deposit || deposit > total) return toast("1차 착수금을 확인해 주세요");
    if (!start) return toast("착수일을 입력해 주세요");
    if (!addr) return toast("대상 매장 주소를 입력해 주세요");

    var purposeEl = document.getElementById("a-purpose");
    var purpose = purposeEl ? purposeEl.value.trim() : "";
    var standard = SP.rep(SP.PURPOSE, { brand: brand }).trim();
    if (purpose === standard) purpose = "";          /* 표준 문구 그대로면 링크에 담지 않습니다 */
    var supplier = readSupplier();

    var ymd = start.replace(/-/g, "");
    var name = g("a-name") || (store + " · " + brand + " 전수창업 계약서");
    var v = SP.vatOf(total);
    var c = {
      id: "ct-" + ymd + "-" + Math.random().toString(36).slice(2, 6),
      docNo: "ASE-CT-" + ymd + "-" + String(lsJson(LS.customs, "[]").length + 2).padStart(2, "0"),
      store: store,
      shortName: name,
      brand: brand,
      total: total,
      supply: v.supply,
      vat: v.vat,
      deposit: deposit,
      balance: total - deposit,
      startDate: dateDot(start),
      balanceDue: g("a-balance") || "전수 완료 시 (오픈 전)",
      addr: addr,
      extra: g("a-extra"),
      purpose: purpose,
      supplier: supplier,
      written: dateDot(ymdKst().replace(/(\d{4})(\d{2})(\d{2})/, "$1-$2-$3")),
      dt: dateDot(ymdKst().replace(/(\d{4})(\d{2})(\d{2})/, "$1-$2-$3"))
    };
    var url = baseUrl() + "?d=" + SP.encode(c);

    lsPush(LS.customs, {
      name: name,
      meta: c.docNo + " · " + won(total) + "원 · 착수 " + c.startDate,
      url: url
    });

    var box = document.getElementById("linkResult");
    box.innerHTML = '<section class="section"><div class="section__head"><h2 class="section__title">링크가 만들어졌습니다</h2></div>' +
      '<div class="card linkout">' +
      '<div class="linkout__label">카톡·문자로 보낼 링크</div>' +
      '<div class="linkout__url" id="madeUrl">' + esc(url) + "</div>" +
      '<div class="linkout__btns">' +
      '<button type="button" class="btn btn--ghost btn--sm" id="copyMade">링크 복사</button>' +
      '<button type="button" class="btn btn--sm kakao" id="shareMade">카카오톡으로 보내기</button>' +
      "</div>" +
      '<div class="linkout__btns" style="margin-top:8px">' +
      '<a class="btn btn--ghost btn--sm" href="?d=' + esc(SP.encode(c)) + '">미리보기</a>' +
      '<button type="button" class="btn btn--ghost btn--sm" id="saveContract" ' + (state.gasUrl ? "" : "disabled") + ">" +
      (state.gasUrl ? "시트에 계약 등록" : "시트 등록은 GAS 연결 후") + "</button></div></div></section>";

    document.getElementById("copyMade").addEventListener("click", function () { copy(url); });
    document.getElementById("shareMade").addEventListener("click", function () { share(url, name); });
    document.getElementById("saveContract").addEventListener("click", function () {
      if (!state.gasUrl) return;
      postGas({ action: "saveContract", id: c.id, docNo: c.docNo, title: name, store: store, total: total, deposit: deposit, startDate: c.startDate, addr: addr, contractText: SP.contractText(c) })
        .then(function (r) { toast(r && r.ok ? "시트에 등록했습니다" : "등록 실패 · 잠시 후 다시"); })
        .catch(function () { toast("등록 요청 실패 · GAS 주소를 확인해 주세요"); });
    });
    toast("링크를 만들었습니다");
    scrollToEl(box);
  }

  function dateDot(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    if (!m) return iso || "";
    return m[1] + ". " + Number(m[2]) + ". " + Number(m[3]) + ".";
  }

  function copy(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast("링크를 복사했습니다"); },
        function () { fallbackCopy(text); });
    } else fallbackCopy(text);
  }
  function fallbackCopy(text) {
    var t = document.createElement("textarea");
    t.value = text;
    t.style.position = "fixed"; t.style.opacity = "0";
    document.body.appendChild(t);
    t.select();
    try { document.execCommand("copy"); toast("링크를 복사했습니다"); }
    catch (e) { toast("복사가 안 되면 링크를 길게 눌러 복사해 주세요"); }
    document.body.removeChild(t);
  }
  function share(url, title) {
    if (navigator.share) {
      navigator.share({ title: title || "싸인패스 전자계약", text: title || "", url: url }).catch(function () {});
    } else copy(url);
  }

  /* ------------------------------------------------------------- start */
  boot();
})();
