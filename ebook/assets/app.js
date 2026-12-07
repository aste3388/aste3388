/* ============================================================
   장마키 아카데미 · 공식 웹 전자북 — app.js
   제1권 네이버 플레이스 / 로그인 · 리더 · 마스터 관리자
   ============================================================ */
(function () {
  'use strict';

  var DATA = window.EBOOK_DATA;
  var BOOK = DATA.book;
  var PARTS = DATA.parts;

  var MASTER_CODE = 'JMK-MASTER-2026';
  var K = {
    codes: 'jmk_ebook_codes_v1',
    session: 'jmk_ebook_session_v1',
    pos: 'jmk_ebook_pos_v1',
    gas: 'jmk_ebook_gas_v1',
    seeded: 'jmk_ebook_seed_v1'
  };

  var TIERS = [
    { id: '24h', label: '당일(24h)', ms: 864e5, short: '당일 24시간', badge: 'day' },
    { id: '3d', label: '3일 과정', ms: 3 * 864e5, short: '3일 과정', badge: 'on' },
    { id: '7d', label: '7일 복습', ms: 7 * 864e5, short: '7일 복습', badge: 'on' },
    { id: '30d', label: '30일', ms: 30 * 864e5, short: '30일', badge: 'on' },
    { id: 'forever', label: '영구 무제한', ms: null, short: '영구 무제한', badge: 'on' }
  ];

  var VOLS = [
    { id: 'all', label: '1~6권 전체 열람' },
    { id: 'vol1', label: '1권만 열람 (맛보기)' }
  ];

  var CURRICULUM = [
    { no: '1', name: '네이버 플레이스' },
    { no: '2', name: '네이버 블로그' },
    { no: '3', name: '인스타 · 스레드' },
    { no: '4', name: '당근 비즈프로필' },
    { no: '5', name: '카카오맵 · 카톡' },
    { no: '6', name: '구글 · 유튜브' }
  ];

  var app = document.getElementById('app');
  var modalHost = document.getElementById('modalHost');
  var toastEl = document.getElementById('toast');

  var S = {
    view: 'login',
    page: 0,
    err: '',
    filter: 'all',
    tier: 'forever',
    vols: 'all',
    drawer: false,
    session: null
  };

  var PAGES = [];

  /* ---------------- 무코드 직통 링크(?open=1) ----------------
     기본 주소는 그대로 고유 패스워드 로그인.
     ?open=1 로 들어오면 코드 없이 곧바로 1권 리더를 연다(체험 세션, 저장하지 않음). */
  var GUEST_SESSION = {
    role: 'guest', code: 'GUEST', name: '체험 열람', store: '',
    tier: 'forever', vols: 'vol1', expiresAt: null, guest: true
  };
  function isDirectLink() {
    try {
      var q = new URLSearchParams(location.search);
      if (!q.has('open')) return false;
      var v = (q.get('open') || '').toLowerCase();
      return v === '' || v === '1' || v === 'vol1' || v === 'true' || v === 'yes' || v === 'on';
    } catch (e) {
      return /[?&]open(=([^&]*))?(&|$)/.test(location.search);
    }
  }
  function clearDirectLink() {
    try {
      if (window.history && history.replaceState) history.replaceState(null, '', location.pathname);
    } catch (e) {}
  }

  /* ---------------- 유틸 ---------------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function read(key, fallback) {
    try {
      var v = localStorage.getItem(key);
      return v ? JSON.parse(v) : fallback;
    } catch (e) { return fallback; }
  }
  function write(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }
  function tierOf(id) {
    for (var i = 0; i < TIERS.length; i++) if (TIERS[i].id === id) return TIERS[i];
    return TIERS[4];
  }
  function volsLabel(id) {
    return id === 'vol1' ? '1권' : '1~6권';
  }
  function fmtDate(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d)) return '';
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '.' + p(d.getMonth() + 1) + '.' + p(d.getDate());
  }
  function fmtDateTime(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d)) return '';
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return fmtDate(iso) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function statusOf(c) {
    if (c.blocked) return { id: 'blocked', label: '정지', cls: 'block' };
    if (c.expiresAt && Date.now() > Date.parse(c.expiresAt)) return { id: 'expired', label: '만료', cls: 'exp' };
    if (!c.expiresAt) return { id: 'forever', label: '영구', cls: 'on' };
    return { id: 'active', label: '사용중', cls: 'on' };
  }
  function remainText(c) {
    if (c.blocked) return '관리자 정지 상태';
    if (!c.expiresAt) return '열람 기간 제한 없음';
    var left = Date.parse(c.expiresAt) - Date.now();
    if (left <= 0) return fmtDateTime(c.expiresAt) + ' 만료';
    var days = Math.floor(left / 864e5);
    var hours = Math.floor((left % 864e5) / 36e5);
    if (days >= 1) return 'D-' + days + '일 남음 · ' + fmtDateTime(c.expiresAt) + '까지';
    return '약 ' + Math.max(1, hours) + '시간 남음 · ' + fmtDateTime(c.expiresAt) + '까지';
  }
  function toast(msg, ms) {
    toastEl.textContent = msg;
    toastEl.classList.add('on');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { toastEl.classList.remove('on'); }, ms || 2200);
  }
  function closeModal() { modalHost.innerHTML = ''; }
  function openModal(html) {
    modalHost.innerHTML = '<div class="modal-bg" data-act="modal-bg"><div class="modal">' + html + '</div></div>';
  }

  /* ---------------- 코드 저장소 ---------------- */
  function loadCodes() { return read(K.codes, []); }
  function saveCodes(list) { write(K.codes, list); }
  function ensureSeed() {
    if (localStorage.getItem(K.seeded)) return;
    var now = Date.now();
    var seed = [
      {
        code: 'JMK-2612-8492', name: '홍길동', store: '테스트 매장 (샘플)',
        tier: 'forever', vols: 'all', issuedAt: new Date(now - 3600e3).toISOString(),
        expiresAt: null, blocked: false, memo: '대표님 테스트용 기본 코드'
      },
      {
        code: 'JMK-2612-3319', name: '김점주', store: '샘플 식당',
        tier: '7d', vols: 'all', issuedAt: new Date(now).toISOString(),
        expiresAt: new Date(now + 7 * 864e5).toISOString(), blocked: false, memo: '기간제 샘플'
      },
      {
        code: 'JMK-2612-5104', name: '이수강', store: '',
        tier: '24h', vols: 'vol1', issuedAt: new Date(now).toISOString(),
        expiresAt: new Date(now + 864e5).toISOString(), blocked: false, memo: '당일 · 1권 맛보기 샘플'
      }
    ];
    saveCodes(seed);
    localStorage.setItem(K.seeded, '1');
  }
  function newCode() {
    var d = new Date();
    var yy = String(d.getFullYear()).slice(2);
    var mm = ('0' + (d.getMonth() + 1)).slice(-2);
    var list = loadCodes();
    var code, guard = 0;
    do {
      code = 'JMK-' + yy + mm + '-' + String(Math.floor(1000 + Math.random() * 9000));
      guard++;
    } while (list.some(function (c) { return c.code === code; }) && guard < 50);
    return code;
  }
  function gasUrl() { return read(K.gas, ''); }
  function pushGas(payload) {
    var url = gasUrl();
    if (!url) return;
    try {
      fetch(url, {
        method: 'POST', mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });
    } catch (e) {}
  }

  /* ---------------- 페이지 목록 ---------------- */
  function buildPages() {
    PAGES = [];
    PARTS.forEach(function (p, pi) {
      if (!p.topics.length) {
        PAGES.push({ part: p, partIndex: pi, topic: null, first: true });
      }
      p.topics.forEach(function (t, ti) {
        PAGES.push({ part: p, partIndex: pi, topic: t, first: ti === 0 });
      });
    });
  }

  /* ---------------- 세션 ---------------- */
  function validSession(s) {
    if (!s) return null;
    if (s.role === 'master') return s;
    var c = loadCodes().filter(function (x) { return x.code === s.code; })[0];
    if (!c) return null;
    var st = statusOf(c);
    if (st.id === 'blocked' || st.id === 'expired') return null;
    return {
      role: 'student', code: c.code, name: c.name, store: c.store,
      tier: c.tier, vols: c.vols, expiresAt: c.expiresAt, preview: s.preview || false
    };
  }

  function go(view) {
    S.view = view;
    S.err = '';
    S.drawer = false;
    render();
    window.scrollTo(0, 0);
  }

  /* ============================================================
     로그인 화면
     ============================================================ */
  function viewLogin() {
    app.innerHTML =
      '<div class="login-wrap">' +
        '<header class="login-hero">' +
          '<div class="eyebrow">아성투에버 · 장사 마스터키</div>' +
          '<h1>장마키 아카데미</h1>' +
          '<h2>6대 플랫폼 공식 웹 전자북</h2>' +
          '<div class="badge">수강생 전용 인증 시스템</div>' +
        '</header>' +
        '<div class="login-body">' +
          '<div class="login-card">' +
            '<h3>고유 패스워드 입력</h3>' +
            '<p class="sub">부여받은 전용 접속 코드를 입력해 주세요</p>' +
            '<form id="loginForm" autocomplete="off" novalidate>' +
              '<div class="field">' +
                '<label for="pw">전용 접속 코드 (패스워드)</label>' +
                '<input id="pw" class="code" type="text" inputmode="text" placeholder="JMK-0000-0000" ' +
                  'autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" maxlength="24">' +
              '</div>' +
              '<div class="field">' +
                '<label for="nm">수강생 성함 <span class="opt">(확인용)</span></label>' +
                '<input id="nm" type="text" placeholder="예) 홍길동" maxlength="20" autocomplete="name">' +
              '</div>' +
              '<button class="btn btn-navy" type="submit">전자북 열람 시작하기 →</button>' +
            '</form>' +
            (S.err ? '<div class="login-error">' + esc(S.err) + '</div>' : '') +
            '<div class="login-note">※ 당일(24h) · 기간제 · 영구 권한이 자동 적용되며, 무단 복제가 제한됩니다.</div>' +
            '<div class="login-admin"><a data-act="admin-login">관리자 로그인 (마스터 전용) →</a></div>' +
          '</div>' +
          '<div class="login-foot">' +
            '<p class="t">도입 · 수강 문의 (유한회사 아성투에버)</p>' +
            '<p class="l">상담 시간 <b>09:00 ~ 18:00</b> · <a href="tel:01028292837" style="color:inherit;text-decoration:none;font-weight:700">010-2829-2837</a> (한성욱 대표)</p>' +
            '<a class="admin-link" data-act="admin-login">관리자 로그인 (마스터 전용) →</a>' +
          '</div>' +
          '<p class="login-legal">본 전자북은 수강생 개인 열람용이며, 화면 캡처 · 복제 · 재배포를 금합니다.<br>© 2026 아성투에버 · 장마키 아카데미</p>' +
        '</div>' +
      '</div>';

    var form = document.getElementById('loginForm');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      submitLogin();
    });
    var pw = document.getElementById('pw');
    pw.addEventListener('input', function () {
      var v = pw.value.toUpperCase().replace(/[^A-Z0-9-]/g, '');
      if (v !== pw.value) pw.value = v;
    });
    setTimeout(function () { pw.focus(); }, 120);
  }

  function submitLogin() {
    var pw = document.getElementById('pw').value.trim().toUpperCase();
    var nm = document.getElementById('nm').value.trim();
    if (!pw) { S.err = '전용 접속 코드를 입력해 주세요.'; viewLogin(); return; }

    if (pw === MASTER_CODE) {
      S.session = {
        role: 'master', code: MASTER_CODE, name: '한성욱 대표',
        store: '유한회사 아성투에버', tier: 'forever', vols: 'all', expiresAt: null
      };
      write(K.session, S.session);
      S.page = 0;
      go('admin');
      return;
    }

    var c = loadCodes().filter(function (x) { return x.code === pw; })[0];
    if (!c) {
      S.err = '등록되지 않은 접속 코드입니다. 문자로 받으신 코드를 그대로 입력해 주세요.';
      viewLogin(); return;
    }
    if (c.blocked) {
      S.err = '이 코드는 관리자에 의해 정지되었습니다. 010-2829-2837 로 문의해 주세요.';
      viewLogin(); return;
    }
    if (c.expiresAt && Date.now() > Date.parse(c.expiresAt)) {
      S.err = '열람 기간이 만료된 코드입니다 (' + fmtDateTime(c.expiresAt) + ' 만료). 연장은 010-2829-2837 로 문의해 주세요.';
      viewLogin(); return;
    }
    if (nm && c.name && nm.replace(/\s/g, '') !== c.name.replace(/\s/g, '')) {
      S.err = '성함이 코드와 일치하지 않습니다. 성함은 비워 두셔도 열람할 수 있습니다.';
      viewLogin(); return;
    }

    S.session = {
      role: 'student', code: c.code, name: c.name, store: c.store,
      tier: c.tier, vols: c.vols, expiresAt: c.expiresAt
    };
    write(K.session, S.session);
    var pos = read(K.pos, {})[c.code];
    S.page = typeof pos === 'number' && pos >= 0 && pos < PAGES.length ? pos : 0;
    go('reader');
  }

  function viewAdminLogin() {
    app.innerHTML =
      '<div class="login-wrap">' +
        '<header class="login-hero" style="padding-bottom:88px">' +
          '<div class="eyebrow">MASTER ACCESS</div>' +
          '<h1 style="font-size:38px">마스터 관리자</h1>' +
          '<h2 style="font-size:18px">수강생 코드 발급 · 열람 기간 통합 제어</h2>' +
          '<div class="badge">대표님 전용</div>' +
        '</header>' +
        '<div class="login-body">' +
          '<div class="login-card" style="max-width:480px">' +
            '<h3>마스터 패스워드</h3>' +
            '<p class="sub">관리자 전용 코드를 입력해 주세요</p>' +
            '<form id="adminForm" autocomplete="off" novalidate>' +
              '<div class="field" style="margin-bottom:22px">' +
                '<label for="mpw">마스터 코드</label>' +
                '<input id="mpw" class="code" type="password" placeholder="MASTER-CODE" autocomplete="current-password" spellcheck="false">' +
              '</div>' +
              '<button class="btn btn-navy" type="submit">관리자 화면 열기 →</button>' +
            '</form>' +
            (S.err ? '<div class="login-error">' + esc(S.err) + '</div>' : '') +
            '<div class="login-note">※ 마스터 코드는 대표님께만 안내드립니다.</div>' +
          '</div>' +
          '<p class="login-legal" style="margin-top:22px"><a class="admin-link" data-act="back-login" style="color:var(--burgundy);font-weight:700;text-decoration:none">← 수강생 로그인으로 돌아가기</a></p>' +
        '</div>' +
      '</div>';

    var form = document.getElementById('adminForm');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = document.getElementById('mpw').value.trim().toUpperCase();
      if (v === MASTER_CODE) {
        S.session = {
          role: 'master', code: MASTER_CODE, name: '한성욱 대표',
          store: '유한회사 아성투에버', tier: 'forever', vols: 'all', expiresAt: null
        };
        write(K.session, S.session);
        go('admin');
      } else {
        S.err = '마스터 코드가 일치하지 않습니다.';
        viewAdminLogin();
      }
    });
    setTimeout(function () { document.getElementById('mpw').focus(); }, 120);
  }

  /* ============================================================
     리더
     ============================================================ */
  function sidebarHtml() {
    var s = S.session;
    var html = '<div class="side-head">정규 6권 커리큘럼</div><ul class="vol-list">';
    CURRICULUM.forEach(function (v, i) {
      var active = i === 0;
      var locked = !active && !(s.vols === 'all' && false);
      html += '<li><button class="vol ' + (active ? 'active' : 'locked') + '" ' +
        (active ? 'data-act="vol-top" data-vol="0"' : 'data-act="vol-lock"') + '>' +
        '<span class="no">' + v.no + '권</span><span>' + esc(v.name) + '</span>' +
        (locked ? '<span class="lock">준비 중</span>' : '') + '</button></li>';
    });
    html += '</ul><div class="side-divider"></div><div class="side-head">1권 목차 바로가기</div><ul class="toc">';

    PARTS.forEach(function (p, pi) {
      var firstPage = PAGES.findIndex(function (pg) { return pg.partIndex === pi; });
      if (!p.topics.length) {
        html += '<li class="toc-part">' + esc(p.kicker || '') + '</li>';
        html += '<li><button class="toc-item ' + (S.page === firstPage ? 'on' : '') + '" data-act="go-page" data-idx="' + firstPage + '">' +
          '<span class="n">' + esc(p.no) + '</span><span>' + esc(p.title) + '</span></button></li>';
        return;
      }
      html += '<li class="toc-part"><span>' + esc(p.no) + '</span>' + esc(p.title) + '</li>';
      p.topics.forEach(function (t, ti) {
        var idx = PAGES.findIndex(function (pg) { return pg.topic && pg.topic.id === t.id; });
        html += '<li><button class="toc-item ' + (S.page === idx ? 'on' : '') + '" data-act="go-page" data-idx="' + idx + '">' +
          '<span class="n">' + esc(t.num) + '</span><span>' + esc(t.title) + '</span></button></li>';
      });
    });
    html += '</ul>';
    return html;
  }

  function pageCountLabel(pg) {
    var part = pg.part, topic = pg.topic;
    if (!topic) return '';
    var chap = '①②③④⑤⑥⑦⑧'.indexOf(part.no) + 1;
    var prefix = chap ? '제' + chap + '장 ' : (part.no === '특별편' ? '특별편 ' : (part.no === '부록' ? '부록 ' : ''));
    return prefix + (topic.index + 1) + ' / ' + part.topics.length;
  }

  function partKicker(p) {
    if (!p.kicker && !p.no) return '';
    var k = p.kicker ? p.kicker.replace('THE WHY', 'WHY').replace('PART ', 'PART ') : '';
    var label = p.kicker || '';
    return '<div class="part-kicker">' + esc(label) + (label ? ' · ' : '') + esc(p.no) + ' ' + esc(p.title) + '</div>';
  }

  function viewReader() {
    var s = S.session;
    if (!s) { go('login'); return; }
    var pg = PAGES[S.page] || PAGES[0];
    var part = pg.part;
    var topic = pg.topic;
    var nextPg = PAGES[S.page + 1];
    var prevPg = PAGES[S.page - 1];
    var total = PAGES.length;
    var pct = Math.round(((S.page + 1) / total) * 100);

    var tierText = s.tier === 'forever' ? '영구 무제한' : tierOf(s.tier).short;
    var pill;
    if (s.guest) {
      pill = '<span class="pl-label">체험 열람 · </span>1권';
    } else if (s.role === 'master') {
      pill = '<span class="pl-label">마스터 · </span>전체 6권';
    } else {
      pill = '<span class="pl-label">권한: </span>' + esc(tierText) + '<span class="pl-vol"> · ' + esc(volsLabel(s.vols)) + '</span>';
    }

    var topRight = '';
    if (s.role === 'master') {
      topRight = '<button class="btn btn-gold btn-sm" data-act="admin-home">마스터 관리자 ↗</button>';
    } else if (s.preview) {
      topRight = '<button class="btn btn-ghost btn-sm" data-act="admin-home">관리자로 돌아가기</button>';
    }
    topRight += '<button class="btn btn-ghost btn-sm" data-act="logout">나가기</button>';

    var partTag = (part.kicker || '').split('·')[0].trim();
    if (!/^(PART|APPENDIX)/.test(partTag) || part.no === 'GUIDE') partTag = '';

    var crumb = esc(BOOK.volume + ' ' + BOOK.title);
    crumb += '<span class="sep">›</span>' + esc((part.no ? part.no + ' ' : '') + part.title);
    if (topic) crumb += '<span class="sep">›</span>' + esc(topic.num + ' ' + topic.title);

    var body = '';
    if (pg.first) {
      body += '<div class="part-meta"><b>' + esc(part.sub) + '</b>' +
        (part.meta ? '<span>' + esc(part.meta) + '</span>' : '') + '</div>';
      body += part.intro || '';
    }
    if (topic) body += topic.html;

    var tocPages = PARTS.map(function (p, pi) {
      var idx = PAGES.findIndex(function (x) { return x.partIndex === pi; });
      return '<button data-act="go-page" data-idx="' + idx + '" class="' + (pg.partIndex === pi ? 'on' : '') + '">' +
        esc(p.no + ' ' + p.title) + '</button>';
    }).join('');

    app.innerHTML =
      '<header class="topbar">' +
        '<div class="brand"><span class="b1">장마키 아카데미</span><span class="b2">· 공식 웹 전자북</span><small>(1권 네이버 플레이스)</small></div>' +
        '<div class="acts">' +
          '<button class="icon-btn" data-act="drawer">☰ 목차</button>' +
          '<span class="pill' + (s.guest ? ' guest' : '') + '">' + pill + '</span>' +
          topRight +
        '</div>' +
      '</header>' +
      '<div class="progress-line"><i style="width:' + pct + '%"></i></div>' +
      '<div class="mobile-tabs">' + tocPages + '</div>' +
      '<div class="shell">' +
        '<aside class="sidebar">' + sidebarHtml() + '</aside>' +
        '<div class="drawer-bg ' + (S.drawer ? 'on' : '') + '" data-act="close-drawer"></div>' +
        '<aside class="drawer ' + (S.drawer ? 'on' : '') + '">' +
          '<button class="close" data-act="close-drawer">×</button>' + sidebarHtml() +
          '<div class="drawer-foot"><span>' + (s.guest
            ? '체험 열람 · 1권 (무료 체험 링크)'
            : '열람 중: ' + esc(s.name) + ' (' + esc(s.code) + ')') + '</span>' +
          '<button class="btn btn-ghost btn-sm" data-act="logout">' + (s.guest ? '나가기 · 로그인 화면으로' : '로그아웃') + '</button></div></aside>' +
        '<main class="reader">' +
          '<article class="page-wrap">' +
            '<div class="crumb">' + crumb + '</div>' +
            '<div class="page-head">' +
              (pg.first && partTag ? '<div class="pk2">' + esc(partTag + ' · ' + part.title) + '</div>' : '') +
              '<h1 class="page-title">' + esc(topic ? topic.title : part.title) + '</h1>' +
              '<div class="page-rule"></div>' +
            '</div>' +
            '<div class="content" id="content" data-guard>' + body + '</div>' +
            (s.guest
              ? '<div class="watermark">체험 열람 링크 · 1권 전체 본문 · 화면 캡처 및 외부 유출 금지</div>'
              : '<div class="watermark">열람 중: ' + esc(s.name) + ' (' + esc(s.code) + ') · 화면 캡처 및 외부 유출 금지</div>') +
            '<nav class="pager">' +
              '<button data-act="prev" ' + (prevPg ? '' : 'disabled') + '>' +
                '<span class="dir">‹ 이전 ' + (prevPg && prevPg.part !== part ? '주제' : '주제') + '</span>' +
                '<span class="ttl">' + (prevPg ? esc(prevPg.topic ? prevPg.topic.title : prevPg.part.title) : '첫 페이지') + '</span>' +
              '</button>' +
              '<span class="pcount">' + pageCountLabel(pg) + '</span>' +
              '<button class="next" data-act="next" ' + (nextPg ? '' : 'disabled') + '>' +
                '<span class="dir">다음 주제 ›</span>' +
                '<span class="ttl">' + (nextPg ? esc(nextPg.topic ? nextPg.topic.title : nextPg.part.title) : '마지막 페이지') + '</span>' +
              '</button>' +
            '</nav>' +
          '</article>' +
        '</main>' +
      '</div>';

    document.querySelectorAll('.content table').forEach(function (t) {
      var head = t.tHead && t.tHead.rows[0];
      if (!head) return;
      if (head.cells.length <= 2) t.classList.add('fit');
      if (head.cells.length >= 6) t.classList.add('dense');
    });
    document.querySelectorAll('.tw').forEach(function (t) {
      if (t.scrollWidth > t.clientWidth + 4) t.classList.add('can-scroll');
    });

    var on = document.querySelector('.sidebar .toc-item.on');
    var sb = document.querySelector('.sidebar');
    if (on && sb) {
      var r = on.getBoundingClientRect(), sr = sb.getBoundingClientRect();
      if (r.top < sr.top + 8 || r.bottom > sr.bottom - 8) sb.scrollTop += (r.top - sr.top) - 90;
    }
    if (S.drawer) {
      var don = document.querySelector('.drawer .toc-item.on');
      if (don) { try { don.scrollIntoView({ block: 'center' }); } catch (e) {} }
    }
  }

  function goPage(idx) {
    if (idx < 0 || idx >= PAGES.length) return;
    S.page = idx;
    S.drawer = false;
    if (S.session && !S.session.guest) {
      var pos = read(K.pos, {});
      pos[S.session.code] = idx;
      write(K.pos, pos);
    }
    viewReader();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  /* ============================================================
     관리자
     ============================================================ */
  function filteredCodes() {
    var list = loadCodes();
    return list.filter(function (c) {
      var st = statusOf(c).id;
      if (S.filter === 'all') return true;
      if (S.filter === 'active') return st === 'active' || st === 'forever';
      if (S.filter === 'limited') return st === 'active';
      if (S.filter === 'dead') return st === 'expired' || st === 'blocked';
      return true;
    }).sort(function (a, b) { return new Date(b.issuedAt) - new Date(a.issuedAt); });
  }

  function viewAdmin() {
    var s = S.session;
    if (!s || s.role !== 'master') { go('login'); return; }
    var list = loadCodes();
    var cnt = { all: list.length, forever: 0, limited: 0, dead: 0 };
    list.forEach(function (c) {
      var st = statusOf(c).id;
      if (st === 'forever') cnt.forever++;
      if (st === 'active') cnt.limited++;
      if (st === 'expired' || st === 'blocked') cnt.dead++;
    });

    var filters = [
      { id: 'all', label: '전체(' + cnt.all + ')' },
      { id: 'active', label: '사용중(' + (cnt.forever + cnt.limited) + ')' },
      { id: 'limited', label: '기간·당일(' + cnt.limited + ')' },
      { id: 'dead', label: '만료·차단(' + cnt.dead + ')' }
    ].map(function (f) {
      return '<button class="' + (S.filter === f.id ? 'on' : '') + '" data-act="filter" data-f="' + f.id + '">' + f.label + '</button>';
    }).join('');

    var tierOpts = TIERS.map(function (t) {
      return '<button class="opt ' + (S.tier === t.id ? 'on gold' : '') + '" data-act="tier" data-tier="' + t.id + '">' + t.label + '</button>';
    }).join('');
    var volsOpts = VOLS.map(function (v) {
      return '<button class="opt ' + (S.vols === v.id ? 'on' : '') + '" data-act="vols" data-vols="' + v.id + '">' + v.label + '</button>';
    }).join('');

    var cards = filteredCodes().map(function (c) {
      var st = statusOf(c);
      return '<div class="code-card">' +
          '<div class="who">' +
            '<div class="nm">' + esc(c.name || '(이름 없음)') +
              ' <span class="badge ' + st.cls + '">' + st.label + '</span>' +
              (c.store ? ' <span class="store">' + esc(c.store) + '</span>' : '') +
            '</div>' +
            '<div class="meta">' + tierOf(c.tier).label + ' · ' + volsLabel(c.vols) + ' · ' + remainText(c) + '</div>' +
            '<div class="code" style="margin-top:8px">' + esc(c.code) + '</div>' +
            '<div class="issued">발급 ' + fmtDateTime(c.issuedAt) + (c.memo ? ' · ' + esc(c.memo) : '') + '</div>' +
          '</div>' +
          '<div class="acts">' +
            '<button data-act="copy-code" data-code="' + esc(c.code) + '">코드 복사</button>' +
            '<button data-act="change-tier" data-code="' + esc(c.code) + '">기간 변경</button>' +
            '<button data-act="toggle-block" data-code="' + esc(c.code) + '" class="' + (c.blocked ? '' : 'danger') + '">' + (c.blocked ? '정지 해제' : '즉시 정지') + '</button>' +
            '<button data-act="preview" data-code="' + esc(c.code) + '">1권 열람 테스트</button>' +
            '<button data-act="delete" data-code="' + esc(c.code) + '" class="danger">삭제</button>' +
          '</div>' +
        '</div>';
    }).join('') || '<div class="empty">해당 조건의 코드가 없습니다.</div>';

    app.innerHTML =
      '<header class="topbar">' +
        '<div class="brand"><span>장마키 아카데미 · 마스터 관리자</span><small>고유 패스워드 발급 및 열람 기간 통합 제어</small></div>' +
        '<div class="acts">' +
          '<span class="pill gold">' + esc(s.name) + '</span>' +
          '<button class="btn btn-gold btn-sm" data-act="open-reader">전자북 보기 ↗</button>' +
          '<button class="btn btn-ghost btn-sm" data-act="logout">나가기</button>' +
        '</div>' +
      '</header>' +
      '<div class="admin-shell">' +
        '<div class="admin-head">' +
          '<h1>수강생 코드 관리</h1>' +
          '<p>고유 패스워드를 발급하고 열람 기간을 제어합니다. 발급 즉시 이 브라우저에 저장되며, 아래 코드를 문자·카톡으로 전달하시면 됩니다.</p>' +
        '</div>' +
        '<div class="stats">' +
          '<div class="stat"><div class="k">전체 코드</div><div class="v">' + cnt.all + '<small>명</small></div></div>' +
          '<div class="stat"><div class="k">영구 열람</div><div class="v">' + cnt.forever + '<small>명</small></div></div>' +
          '<div class="stat"><div class="k">기간 / 당일</div><div class="v">' + cnt.limited + '<small>명</small></div></div>' +
          '<div class="stat warn"><div class="k">만료 / 차단</div><div class="v">' + cnt.dead + '<small>명</small></div></div>' +
        '</div>' +
        '<div class="admin-card">' +
          '<h2><span class="ic">✎</span> 새 수강생 패스워드 즉시 발급</h2>' +
          '<p class="hint">이름과 매장을 적고 기간을 고르면 코드가 바로 만들어집니다.</p>' +
          '<div class="form-grid">' +
            '<div><label for="issueName">수강생 이름</label><input id="issueName" type="text" placeholder="예) 김철수" maxlength="20"></div>' +
            '<div><label for="issueStore">연락처 / 매장명 <span style="font-weight:500;color:var(--muted)">(선택)</span></label><input id="issueStore" type="text" placeholder="예) 010-0000-0000 · 인계동 OO식당" maxlength="40"></div>' +
          '</div>' +
          '<p class="form-label">열람 기간 옵션 (원클릭 선택)</p>' +
          '<div class="opt-row">' + tierOpts + '</div>' +
          '<p class="form-label">열람 가능 권수</p>' +
          '<div class="opt-row">' + volsOpts + '</div>' +
          '<button class="btn btn-gold issue-btn" data-act="issue">고유 패스워드 자동 생성 &amp; 발급하기</button>' +
        '</div>' +
        '<div class="list-head">' +
          '<h2><span style="color:var(--gold)">▤</span> 발급된 패스워드 목록 <span style="font-size:13px;color:var(--muted);font-weight:600">— 편안한 2줄 관리</span></h2>' +
          '<div class="filters">' + filters + '</div>' +
        '</div>' +
        '<div id="codeList">' + cards + '</div>' +
        '<div class="admin-foot">' +
          '<div class="mini-card">' +
            '<h3>구글 시트 연동 (선택)</h3>' +
            '<p>GAS 웹앱 URL을 넣으면 발급·정지 내역을 구글 시트로 함께 보냅니다. 여러 기기에서 같은 명단을 쓰려면 이 연동이 필요합니다.</p>' +
            '<input id="gasUrl" type="text" placeholder="https://script.google.com/macros/s/.../exec" value="' + esc(gasUrl()) + '" style="width:100%;height:42px;border:1px solid #DFD6C2;border-radius:8px;padding:0 12px;font-size:13px;margin-bottom:8px">' +
            '<div class="row"><button data-act="save-gas">주소 저장</button><button data-act="gas-note">연동 방법 보기</button></div>' +
          '</div>' +
          '<div class="mini-card">' +
            '<h3>백업 · 초기화</h3>' +
            '<p>발급 명단을 파일로 내려받거나 다시 불러올 수 있습니다. 브라우저를 바꾸면 명단이 보이지 않으니 백업을 권합니다.</p>' +
            '<div class="row"><button data-act="export">명단 내려받기(JSON)</button><button data-act="import">명단 불러오기</button><button data-act="demo">테스트 코드 다시 넣기</button></div>' +
          '</div>' +
        '</div>' +
        '<p class="login-legal" style="margin-top:26px">© 2026 아성투에버 · 장마키 아카데미 · 마스터 관리자 화면</p>' +
      '</div>';

    var imp = document.createElement('input');
    imp.type = 'file';
    imp.accept = 'application/json,.json';
    imp.style.display = 'none';
    imp.id = 'importFile';
    imp.addEventListener('change', function () {
      var f = imp.files && imp.files[0];
      if (!f) return;
      var fr = new FileReader();
      fr.onload = function () {
        try {
          var arr = JSON.parse(String(fr.result));
          if (!Array.isArray(arr)) throw new Error('format');
          saveCodes(arr);
          toast('명단 ' + arr.length + '건을 불러왔습니다.');
          render();
        } catch (e) { toast('파일 형식이 올바르지 않습니다.'); }
      };
      fr.readAsText(f);
    });
    document.body.appendChild(imp);
  }

  function issueCode() {
    var name = (document.getElementById('issueName').value || '').trim();
    var store = (document.getElementById('issueStore').value || '').trim();
    if (!name) { toast('수강생 이름을 입력해 주세요.'); document.getElementById('issueName').focus(); return; }
    var t = tierOf(S.tier);
    var now = Date.now();
    var c = {
      code: newCode(), name: name, store: store, tier: t.id, vols: S.vols,
      issuedAt: new Date(now).toISOString(),
      expiresAt: t.ms ? new Date(now + t.ms).toISOString() : null,
      blocked: false, memo: ''
    };
    var list = loadCodes();
    list.push(c);
    saveCodes(list);
    pushGas({ type: 'issue', code: c.code, name: c.name, tier: c.tier, vols: c.vols, issuedAt: c.issuedAt, expiresAt: c.expiresAt });
    document.getElementById('issueName').value = '';
    document.getElementById('issueStore').value = '';
    render();
    openModal(
      '<h3>발급 완료</h3>' +
      '<p><b style="color:var(--navy)">' + esc(c.name) + '</b> 님의 코드가 만들어졌습니다.<br>' +
      '열람 기간: <b>' + t.label + '</b> · 권수: <b>' + volsLabel(c.vols) + '</b></p>' +
      '<div class="code" style="font-family:ui-monospace,monospace;font-size:19px;font-weight:800;letter-spacing:.08em;background:var(--ivory);border:1px solid var(--line);border-radius:9px;padding:14px;text-align:center;color:var(--navy);margin-bottom:18px">' + esc(c.code) + '</div>' +
      '<div class="row"><button class="btn btn-ghost btn-sm" data-act="copy-text" data-text="' + esc(c.code) + '">코드 복사</button>' +
      '<button class="btn btn-navy btn-sm" data-act="modal-close">확인</button></div>'
    );
    toast('새 코드가 발급되었습니다: ' + c.code);
  }

  /* ============================================================
     이벤트
     ============================================================ */
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    if (!el) return;
    var act = el.getAttribute('data-act');

    if (act === 'admin-login') { S.err = ''; viewAdminLogin(); return; }
    if (act === 'back-login') { S.err = ''; go('login'); return; }
    if (act === 'modal-bg') { if (e.target === el) closeModal(); return; }
    if (act === 'modal-close') { closeModal(); return; }
    if (act === 'logout') {
      var wasGuest = !!(S.session && S.session.guest);
      S.session = null;
      if (!wasGuest) localStorage.removeItem(K.session);
      if (wasGuest) clearDirectLink();
      go('login');
      return;
    }
    if (act === 'drawer') { S.drawer = true; viewReader(); return; }
    if (act === 'close-drawer') { S.drawer = false; viewReader(); return; }
    if (act === 'go-page') { goPage(parseInt(el.getAttribute('data-idx'), 10)); return; }
    if (act === 'prev') { goPage(S.page - 1); return; }
    if (act === 'next') { goPage(S.page + 1); return; }
    if (act === 'vol-lock') { toast('2권 이후는 순차 오픈합니다. 1권을 먼저 완독해 주세요.'); return; }
    if (act === 'vol-top') { goPage(0); return; }

    if (act === 'admin-home') { go('admin'); return; }
    if (act === 'open-reader') { S.page = S.page || 0; go('reader'); return; }
    if (act === 'filter') { S.filter = el.getAttribute('data-f'); render(); return; }
    if (act === 'tier') {
      S.tier = el.getAttribute('data-tier');
      document.querySelectorAll('[data-act="tier"]').forEach(function (b) {
        b.classList.toggle('on', b.getAttribute('data-tier') === S.tier);
        b.classList.toggle('gold', b.getAttribute('data-tier') === S.tier);
      });
      return;
    }
    if (act === 'vols') {
      S.vols = el.getAttribute('data-vols');
      document.querySelectorAll('[data-act="vols"]').forEach(function (b) {
        b.classList.toggle('on', b.getAttribute('data-vols') === S.vols);
      });
      return;
    }
    if (act === 'issue') { issueCode(); return; }

    if (act === 'copy-code') { copyText(el.getAttribute('data-code')); return; }
    if (act === 'copy-text') { copyText(el.getAttribute('data-text')); return; }

    if (act === 'change-tier') {
      var code = el.getAttribute('data-code');
      var cur = loadCodes().filter(function (x) { return x.code === code; })[0];
      var opts = TIERS.map(function (t) {
        return '<button class="btn ' + (cur && cur.tier === t.id ? 'btn-navy' : 'btn-ghost') + ' btn-sm" data-act="set-tier" data-code="' + esc(code) + '" data-tier="' + t.id + '" style="justify-content:flex-start">' + t.label + '</button>';
      }).join('');
      openModal('<h3>열람 기간 변경</h3><p>' + esc(cur ? cur.name : '') + ' · ' + esc(code) + '<br>변경하면 지금 시각부터 새로 계산됩니다.</p>' +
        '<div style="display:flex;flex-direction:column;gap:7px;margin-bottom:18px">' + opts + '</div>' +
        '<div class="row"><button class="btn btn-ghost btn-sm" data-act="modal-close">취소</button></div>');
      return;
    }
    if (act === 'set-tier') {
      var cd = el.getAttribute('data-code');
      var tid = el.getAttribute('data-tier');
      var t = tierOf(tid);
      var arr = loadCodes().map(function (x) {
        if (x.code !== cd) return x;
        var now = Date.now();
        x.tier = t.id;
        x.expiresAt = t.ms ? new Date(now + t.ms).toISOString() : null;
        x.blocked = false;
        return x;
      });
      saveCodes(arr);
      pushGas({ type: 'tier', code: cd, tier: t.id });
      closeModal();
      render();
      toast('기간을 ' + t.label + '(으)로 변경했습니다.');
      return;
    }
    if (act === 'toggle-block') {
      var c2 = el.getAttribute('data-code');
      var arr2 = loadCodes().map(function (x) {
        if (x.code === c2) x.blocked = !x.blocked;
        return x;
      });
      saveCodes(arr2);
      var nowBlocked = arr2.filter(function (x) { return x.code === c2; })[0].blocked;
      pushGas({ type: 'block', code: c2, blocked: nowBlocked });
      render();
      toast(nowBlocked ? '코드를 즉시 정지했습니다.' : '정지를 해제했습니다.');
      return;
    }
    if (act === 'delete') {
      var c3 = el.getAttribute('data-code');
      var tgt = loadCodes().filter(function (x) { return x.code === c3; })[0];
      openModal('<h3>코드 삭제</h3><p><b>' + esc(tgt ? tgt.name : '') + '</b> · ' + esc(c3) + ' 코드를 삭제할까요?<br>삭제하면 그 수강생은 더 이상 열람할 수 없습니다.</p>' +
        '<div class="row"><button class="btn btn-ghost btn-sm" data-act="modal-close">취소</button>' +
        '<button class="btn btn-navy btn-sm" data-act="delete-confirm" data-code="' + esc(c3) + '" style="background:var(--burgundy);color:#fff">삭제</button></div>');
      return;
    }
    if (act === 'delete-confirm') {
      var c4 = el.getAttribute('data-code');
      saveCodes(loadCodes().filter(function (x) { return x.code !== c4; }));
      pushGas({ type: 'delete', code: c4 });
      closeModal();
      render();
      toast('삭제했습니다.');
      return;
    }
    if (act === 'preview') {
      var c5 = el.getAttribute('data-code');
      var t5 = loadCodes().filter(function (x) { return x.code === c5; })[0];
      if (!t5) return;
      S.session = {
        role: 'student', code: t5.code, name: t5.name, store: t5.store,
        tier: t5.tier, vols: t5.vols, expiresAt: t5.expiresAt, preview: true
      };
      S.page = 0;
      go('reader');
      toast(t5.name + ' 님 시점으로 1권을 열었습니다.');
      return;
    }

    if (act === 'export') {
      var blob = new Blob([JSON.stringify(loadCodes(), null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'jmk_ebook_codes_' + new Date().toISOString().slice(0, 10) + '.json';
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
      toast('명단 파일을 내려받았습니다.');
      return;
    }
    if (act === 'import') {
      var f = document.getElementById('importFile');
      if (f) f.click();
      return;
    }
    if (act === 'demo') {
      openModal('<h3>테스트 코드 다시 넣기</h3><p>기본 테스트 코드 3개(홍길동·김점주·이수강)를 다시 추가합니다. 기존 명단은 그대로 둡니다.</p>' +
        '<div class="row"><button class="btn btn-ghost btn-sm" data-act="modal-close">취소</button><button class="btn btn-navy btn-sm" data-act="demo-confirm">추가</button></div>');
      return;
    }
    if (act === 'demo-confirm') {
      localStorage.removeItem(K.seeded);
      ensureSeed();
      closeModal();
      render();
      toast('테스트 코드를 추가했습니다.');
      return;
    }
    if (act === 'save-gas') {
      var url = (document.getElementById('gasUrl').value || '').trim();
      write(K.gas, url);
      toast(url ? 'GAS 주소를 저장했습니다.' : 'GAS 주소를 비웠습니다.');
      return;
    }
    if (act === 'gas-note') {
      openModal('<h3>구글 시트 연동 방법</h3><p>① 구글 시트를 새로 만들고 <b>확장 프로그램 → Apps Script</b>를 엽니다.<br>' +
        '② doPost(e)에서 JSON을 파싱해 시트에 한 줄씩 추가하는 코드를 넣습니다.<br>' +
        '③ 배포 → 웹앱(모든 사용자)으로 배포하고 나온 /exec 주소를 위 칸에 붙여 넣습니다.<br><br>' +
        '이 전자북은 주소가 있으면 발급·기간 변경·정지 내역을 자동으로 POST 합니다. 비어 있으면 이 브라우저에만 저장됩니다.</p>' +
        '<div class="row"><button class="btn btn-navy btn-sm" data-act="modal-close">확인</button></div>');
      return;
    }
  });

  document.addEventListener('click', function (e) {
    var btn = e.target.closest('.copybtn[data-copy]');
    if (!btn) return;
    var prompt = btn.closest('.prompt');
    if (!prompt) return;
    var pb = prompt.querySelector('.pb');
    if (!pb) return;
    var text = pb.innerText.replace(/\u00a0/g, ' ');
    copyText(text, btn);
  });

  function copyText(text, btn) {
    var done = function () {
      if (btn) {
        var old = btn.textContent;
        btn.textContent = '✓ 복사됨';
        btn.classList.add('done');
        setTimeout(function () { btn.textContent = old; btn.classList.remove('done'); }, 1800);
      }
      toast('복사했습니다. 장마키 AI에게 그대로 붙여 넣으세요.');
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { fallbackCopy(text, done); });
    } else {
      fallbackCopy(text, done);
    }
  }
  function fallbackCopy(text, done) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
    done();
  }

  /* ---------------- 보호 UX ---------------- */
  document.addEventListener('contextmenu', function (e) {
    if (S.view !== 'reader') return;
    if (e.target.closest('input,textarea')) return;
    e.preventDefault();
    toast('본문 우클릭은 사용할 수 없습니다.', 1500);
  });
  document.addEventListener('keydown', function (e) {
    if (S.view !== 'reader') return;
    var k = (e.key || '').toLowerCase();
    var mod = e.ctrlKey || e.metaKey;
    if (e.target.closest('input,textarea')) return;
    if (mod && ['c', 'x', 'a', 's', 'p', 'u'].indexOf(k) >= 0) {
      e.preventDefault();
      if (k === 'p') toast('인쇄·PDF 저장은 제한되어 있습니다.', 1800);
      else toast('본문 복사·저장은 제한되어 있습니다. 프롬프트는 복사 버튼을 이용해 주세요.', 2000);
    }
    if (k === 'printscreen') {
      e.preventDefault();
      toast('화면 캡처는 금지되어 있습니다.', 1800);
    }
  });
  document.addEventListener('copy', function (e) {
    if (S.view !== 'reader') return;
    if (e.target.closest && e.target.closest('input,textarea')) return;
    if (e.target.closest && e.target.closest('.copybtn')) return;
    e.preventDefault();
    toast('본문 복사는 제한되어 있습니다.', 1600);
  });
  document.addEventListener('dragstart', function (e) {
    if (S.view === 'reader' && e.target.tagName === 'IMG') e.preventDefault();
  });

  /* ---------------- 렌더 ---------------- */
  function render() {
    if (S.view === 'login') viewLogin();
    else if (S.view === 'adminLogin') viewAdminLogin();
    else if (S.view === 'reader') viewReader();
    else if (S.view === 'admin') viewAdmin();
    var guard = document.getElementById('printGuard');
    if (guard) guard.setAttribute('aria-hidden', S.view === 'reader' ? 'false' : 'true');
  }

  /* ---------------- 시작 ---------------- */
  function init() {
    if (!DATA || !PARTS) {
      app.innerHTML = '<div style="padding:80px;text-align:center;font-family:sans-serif">콘텐츠를 불러오지 못했습니다. 새로고침해 주세요.</div>';
      return;
    }
    ensureSeed();
    buildPages();

    /* 무코드 직통 링크: 코드 입력 없이 1권 리더로 바로 진입 */
    if (isDirectLink()) {
      S.session = GUEST_SESSION;
      S.page = 0;
      S.drawer = false;
      S.err = '';
      S.view = 'reader';
      render();
      return;
    }

    var saved = read(K.session, null);
    var sess = validSession(saved);
    if (sess) {
      S.session = sess;
      if (sess.role === 'master') {
        S.view = 'admin';
      } else {
        var pos = read(K.pos, {})[sess.code];
        S.page = typeof pos === 'number' && pos < PAGES.length ? pos : 0;
        S.view = 'reader';
      }
      render();
    } else {
      if (saved) localStorage.removeItem(K.session);
      S.view = 'login';
      render();
    }
  }

  init();
})();
