/* =========================================================
   아성투에버 · 장마키 통합 자사몰 — 카트 · 주문 · 문의
   ========================================================= */
(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  var $ = function (s, c) { return (c || doc).querySelector(s); };
  var $$ = function (s, c) { return [].slice.call((c || doc).querySelectorAll(s)); };

  /* ---------- 접수 설정 (Google Forms) ---------- */
  var FORM_ACTION = 'https://docs.google.com/forms/d/e/1FAIpQLSePf0NP9rte48EIzBBcz2iyiHuTzRzdnO6G3CbnZKZhPKlN1g/formResponse';
  var E = {
    no: 'entry.437482165',        // 주문번호
    items: 'entry.1572455164',    // 주문 상품
    total: 'entry.542430162',     // 결제 금액 합계
    name: 'entry.1944783277',     // 성함 / 상호
    tel: 'entry.241723706',       // 연락처
    payer: 'entry.1415277545',    // 입금자명
    tax: 'entry.775812555',       // 세금계산서 발행 여부
    bizno: 'entry.981541653',     // 사업자등록번호
    taxmail: 'entry.193170423',   // 세금계산서 수령 이메일
    memo: 'entry.1579948861',     // 요청사항
    when: 'entry.1154244939',     // 주문 일시
    agree: 'entry.1401617298'     // 개인정보 수집 동의
  };
  var ACCOUNT = { bank: 'NH농협', no: '355-0053-2515-23', holder: '유한회사 아성투에버' };
  var CART_KEY = 'asungMall.cart.v1';

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- 유틸 ---------- */
  function won(n) { return (n || 0).toLocaleString('ko-KR'); }
  function digits(s) { return (s || '').replace(/[^0-9]/g, ''); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function nowKR() {
    var d = new Date();
    var k = new Date(d.getTime() + (d.getTimezoneOffset() * 60000) + (9 * 3600000));
    return k.getFullYear() + '-' + pad(k.getMonth() + 1) + '-' + pad(k.getDate()) +
      ' ' + pad(k.getHours()) + ':' + pad(k.getMinutes());
  }
  function orderNo(prefix) {
    var d = new Date();
    var k = new Date(d.getTime() + (d.getTimezoneOffset() * 60000) + (9 * 3600000));
    var ymd = String(k.getFullYear()).slice(2) + pad(k.getMonth() + 1) + pad(k.getDate());
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var r = '';
    for (var i = 0; i < 4; i++) r += chars.charAt(Math.floor(Math.random() * chars.length));
    return (prefix || 'AS') + ymd + '-' + r;
  }
  function toast(msg) {
    var t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('is-on');
    clearTimeout(t._tm);
    t._tm = setTimeout(function () { t.classList.remove('is-on'); }, 2200);
  }
  function copy(text, okMsg) {
    var done = function () { toast(okMsg || '복사했습니다.'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else { fallback(); }
    function fallback() {
      try {
        var ta = doc.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
        doc.body.appendChild(ta); ta.select(); doc.execCommand('copy'); doc.body.removeChild(ta); done();
      } catch (e) { toast('복사가 어려우면 직접 입력해 주세요.'); }
    }
  }

  /* ---------- 상품 카드 읽기 ---------- */
  function cardData(el) {
    var nm = el.getAttribute('data-name');
    if (!nm) {
      var h = $('.card__name', el);
      if (h) {
        var clone = h.cloneNode(true);
        $$('em', clone).forEach(function (e) { e.parentNode.removeChild(e); });
        nm = (clone.textContent || '').replace(/\s+/g, ' ').trim();
      } else { nm = ''; }
    }
    return {
      id: el.getAttribute('data-id'),
      name: nm,
      cat: el.getAttribute('data-cat'),
      catLabel: el.getAttribute('data-cat-label') || '',
      price: parseInt(el.getAttribute('data-price') || '0', 10),
      unit: el.getAttribute('data-unit') || '',
      mode: el.getAttribute('data-mode') || 'order'
    };
  }
  var CARDS = {};
  $$('.card').forEach(function (el) { var d = cardData(el); if (d.id) CARDS[d.id] = d; });

  /* ---------- 장바구니 상태 ---------- */
  var cart = [];
  try {
    var saved = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
    if (Object.prototype.toString.call(saved) === '[object Array]') {
      cart = saved.filter(function (it) { return it && CARDS[it.id]; }).map(function (it) {
        return { id: it.id, qty: Math.max(1, Math.min(99, parseInt(it.qty, 10) || 1)) };
      });
    }
  } catch (e) { cart = []; }

  function save() {
    try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch (e) {}
  }
  function total() {
    return cart.reduce(function (s, it) { var c = CARDS[it.id]; return s + (c ? c.price * it.qty : 0); }, 0);
  }
  function count() {
    return cart.reduce(function (s, it) { return s + it.qty; }, 0);
  }

  /* ---------- 렌더 ---------- */
  function renderCart() {
    var body = $('#cartBody');
    var n = count();
    $$('.js-cartn').forEach(function (el) {
      el.textContent = n;
      el.hidden = n === 0;
    });
    if (body) {
      if (!cart.length) {
        body.innerHTML = '<div class="drawer__empty">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M6 7h12l-1.2 11.2a2 2 0 0 1-2 1.8H9.2a2 2 0 0 1-2-1.8L6 7Z"/><path d="M9 7V5.6A3 3 0 0 1 12 3a3 3 0 0 1 3 2.6V7"/></svg>' +
          '<p>장바구니가 비어 있습니다.<br>카테고리에서 상품을 담아 주세요.</p></div>';
      } else {
        body.innerHTML = cart.map(function (it, i) {
          var c = CARDS[it.id];
          return '<div class="ci">' +
            '<div class="ci__tx">' +
              '<p class="ci__cat">' + c.catLabel + '</p>' +
              '<p class="ci__name">' + c.name + '</p>' +
              '<p class="ci__price">' + (c.price ? won(c.price) + '원' : '무료') + '<em>/ ' + (c.unit || '1개') + '</em></p>' +
              '<div class="qty">' +
                '<button type="button" data-qty="-1" data-i="' + i + '" aria-label="수량 줄이기">−</button>' +
                '<span>' + it.qty + '</span>' +
                '<button type="button" data-qty="1" data-i="' + i + '" aria-label="수량 늘리기">+</button>' +
              '</div>' +
            '</div>' +
            '<button class="ci__del" type="button" data-del="' + i + '" aria-label="' + c.name + ' 삭제">' +
              '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 6l12 12M18 6L6 18"/></svg>' +
            '</button>' +
          '</div>';
        }).join('');
      }
    }
    var t = total();
    var st = $('#cartTotal');
    if (st) st.textContent = won(t);
    var sub = $('#cartSubmit');
    if (sub) sub.disabled = !cart.length;

    var mb = $('#mbarTotal');
    if (mb) mb.textContent = won(t) + '원';
    var mbn = $('#mbarCount');
    if (mbn) mbn.textContent = n ? '장바구니 ' + n + '개' : '장바구니가 비었습니다';

    renderSummary();
  }

  function renderSummary() {
    var list = $('#sumList');
    var tt = $('#sumTotal');
    if (tt) tt.textContent = won(total());
    if (!list) return;
    if (!cart.length) {
      list.innerHTML = '<p class="sum__empty">아직 담긴 상품이 없습니다. 위에서 상품을 담으면 여기에 표시됩니다.</p>';
      return;
    }
    list.innerHTML = cart.map(function (it) {
      var c = CARDS[it.id];
      return '<div class="sum__row"><b>' + c.name + ' <span style="color:#9CA3AF;font-weight:600">× ' + it.qty + '</span></b>' +
        '<span>' + (c.price ? won(c.price * it.qty) + '원' : '무료') + '</span></div>';
    }).join('');
  }

  /* ---------- 드로어 ---------- */
  function openDrawer() {
    var d = $('#drawer'), o = $('#overlay');
    if (!d) return;
    d.classList.add('is-on');
    d.setAttribute('aria-hidden', 'false');
    if (o) o.classList.add('is-on');
    doc.body.classList.add('is-lock');
    var c = $('#drawerClose'); if (c) c.focus({ preventScroll: true });
  }
  function closeDrawer() {
    var d = $('#drawer'), o = $('#overlay');
    if (!d) return;
    d.classList.remove('is-on');
    d.setAttribute('aria-hidden', 'true');
    if (o && !$('.modal.is-on')) o.classList.remove('is-on');
    if (!$('.modal.is-on') && !$('#detail.is-on')) doc.body.classList.remove('is-lock');
  }

  /* ---------- 담기 / 수량 ---------- */
  function addItem(id, qty) {
    var c = CARDS[id];
    if (!c) return false;
    var found = null;
    cart.forEach(function (it) { if (it.id === id) found = it; });
    if (found) found.qty = Math.min(99, found.qty + (qty || 1));
    else cart.push({ id: id, qty: qty || 1 });
    save(); renderCart();
    return true;
  }
  function add(id, qty) {
    if (!addItem(id, qty)) return;
    openDrawer();
    toast('장바구니에 담았습니다.');
  }

  /* ---------- 카드 버튼 ---------- */
  $$('.card [data-act]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var el = btn.closest('.card');
      var c = cardData(el);
      if (btn.getAttribute('data-act') === 'inquiry' || c.mode === 'inquiry') openInquiry(c);
      else add(c.id, 1);
    });
  });

  /* ---------- 카드 본문 클릭 → 상세 ---------- */
  $$('.card').forEach(function (el) {
    var c = cardData(el);
    if (!c.id) return;
    el.setAttribute('role', 'link');
    el.setAttribute('tabindex', '0');
    el.setAttribute('aria-label', c.name + ' 상세 보기');
    el.addEventListener('click', function (ev) {
      if (ev.target.closest('[data-act]')) return;
      ev.preventDefault();
      openDetail(c.id, true);
    });
    el.addEventListener('keydown', function (ev) {
      if (ev.target !== el) return;
      if (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'Spacebar') {
        ev.preventDefault();
        openDetail(c.id, true);
      }
    });
  });

  /* ---------- 드로어 내 조작 ---------- */
  var cartBody = $('#cartBody');
  if (cartBody) {
    cartBody.addEventListener('click', function (ev) {
      var q = ev.target.closest('[data-qty]');
      var del = ev.target.closest('[data-del]');
      if (q) {
        var i = parseInt(q.getAttribute('data-i'), 10);
        var v = parseInt(q.getAttribute('data-qty'), 10);
        if (cart[i]) {
          cart[i].qty = Math.max(1, Math.min(99, cart[i].qty + v));
          save(); renderCart();
        }
      }
      if (del) {
        var j = parseInt(del.getAttribute('data-del'), 10);
        if (cart[j]) { cart.splice(j, 1); save(); renderCart(); }
      }
    });
  }

  var dOpen = $('#cartOpen'), dClose = $('#drawerClose'), ov = $('#overlay');
  if (dOpen) dOpen.addEventListener('click', openDrawer);
  if (dClose) dClose.addEventListener('click', closeDrawer);
  if (ov) ov.addEventListener('click', function () { closeDrawer(); closeModal(); });

  var cartSubmit = $('#cartSubmit');
  if (cartSubmit) cartSubmit.addEventListener('click', function () {
    closeDrawer();
    var target = $('#order');
    if (!target) return;
    var y = target.getBoundingClientRect().top + window.scrollY - 80;
    window.scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' });
    setTimeout(function () { var f = $('#o-name'); if (f) f.focus({ preventScroll: true }); }, reduce ? 0 : 520);
  });

  var mbOrder = $('#mbarOrder');
  if (mbOrder) mbOrder.addEventListener('click', function () {
    if (!cart.length) { scrollToGrid(); return; }
    openDrawer();
  });

  /* ---------- 계좌 복사 ---------- */
  $$('.js-copy-acct').forEach(function (b) {
    b.addEventListener('click', function () { copy(ACCOUNT.no, ACCOUNT.bank + ' ' + ACCOUNT.no + ' 계좌번호를 복사했습니다.'); });
  });

  /* ---------- 좌측 대분류·소분류 사이드바 & 모바일 드로어 ---------- */
  var gridEl = $('#grid');
  var cards = $$('.card');
  var side = $('#side');
  var sideDim = $('#sideDim');
  var navOpen = $('#navOpen');
  var sideClose = $('#sideClose');
  var viewAbout = $('#viewAbout');
  var viewNotice = $('#viewNotice');
  var shopSec = $('.shop');
  var orderSec = $('#order');
  var crumbPath = $('#crumbPath');
  var crumbTitle = $('#crumbTitle');
  var crumbCount = $('#crumbCount');

  var NAV_META = {
    'all': ['전체 상품', '전체 상품 32종'],
    'about': ['아성투에버 · 장마키', '장사 마스터키 · 기업 소개'],
    'notice': ['장사 마스터키 자사몰', '공지사항'],
    'edu': ['대분류 · 교육', '교육 전체'],
    'academy': ['아카데미 · 마스터 패스', '원데이 · 정규 아카데미 & 마스터 패스'],
    'sub:edu-academy': ['교육 > 아카데미', '아카데미 (정규 4일)'],
    'sub:edu-monthly': ['교육 > 월간 특강', '월간 특강 (원데이)'],
    'fnb': ['대분류 · 종합식자재', '종합식자재 전체'],
    'sub:잡화': ['종합식자재 · 잡화', '잡화'],
    'sub:가공식품': ['종합식자재 · 가공식품', '가공식품'],
    'sub:공산품': ['종합식자재 · 공산품', '공산품'],
    'sub:축산품': ['종합식자재 · 축산품', '축산품'],
    'sub:수산품': ['종합식자재 · 수산품', '수산품'],
    'sub:농산품': ['종합식자재 · 농산품', '농산품'],
    'sub:fnb-sea': ['F&B > 수산물', '수산물'],
    'sub:fnb-meat': ['F&B > 축산물', '축산물'],
    'sub:fnb-agri': ['F&B > 농산물', '농산물'],
    'sub:fnb-sauce': ['F&B > 소스류', '소스류'],
    'sub:fnb-mealkit': ['F&B > 밀키트', '밀키트'],
    'sub:fnb-cafe': ['F&B > 카페', '카페'],
    'sub:fnb-bakery': ['F&B > 베이커리', '베이커리'],
    'pass': ['대분류 · 마스터 패스', '10대 마스터 패스 전체'],
    'sub:pass-all': ['마스터 패스 > 올인원', '올인원 · 수료생 특전'],
    'sub:pass-biz': ['마스터 패스 > 비즈패스', '비즈패스 BizPass'],
    'sub:pass-rank': ['마스터 패스 > 랭킹패스', '랭킹패스 RankingPass'],
    'sub:pass-local': ['마스터 패스 > 로컬패스', '로컬패스 LocalPass'],
    'sub:pass-check': ['마스터 패스 > 체크패스', '체크패스 CheckPass'],
    'sub:pass-walk': ['마스터 패스 > 워킹패스', '워킹패스 WorkingPass'],
    'sub:pass-insu': ['마스터 패스 > 인슈패스', '인슈패스 InsurePass'],
    'sub:pass-art': ['마스터 패스 > 아트패스', '아트패스 ArtPass'],
    'sub:pass-sign': ['마스터 패스 > 싸인패스', '싸인패스 SignPass'],
    'sub:pass-music': ['마스터 패스 > 뮤직패스', '뮤직패스 MusicPass'],
    'sub:pass-mind': ['마스터 패스 > 마인드패스', '마인드패스 MindPass']
  };

  function closeSide() {
    if (!side) return;
    side.classList.remove('is-open');
    if (sideDim) sideDim.hidden = true;
    if (navOpen) navOpen.setAttribute('aria-expanded', 'false');
    root.classList.remove('is-lock');
    doc.body.classList.remove('is-lock');
  }
  function openSide() {
    if (!side) return;
    side.classList.add('is-open');
    if (sideDim) sideDim.hidden = false;
    if (navOpen) navOpen.setAttribute('aria-expanded', 'true');
    doc.body.classList.add('is-lock');
  }
  if (navOpen) navOpen.addEventListener('click', openSide);
  if (sideClose) sideClose.addEventListener('click', closeSide);
  if (sideDim) sideDim.addEventListener('click', closeSide);

  $$('.sgroup__tog').forEach(function (tog) {
    tog.addEventListener('click', function () {
      var box = tog.closest('.sgroup');
      if (!box) return;
      var open = box.classList.toggle('is-open');
      tog.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  });

  function applyNav(key) {
    if (!key) key = 'all';
    if (location.hash && location.hash.indexOf('#item-') === 0 && typeof closeDetail === 'function') {
      closeDetail(false);
    }

    $$('[data-nav]').forEach(function (el) {
      var k = el.getAttribute('data-nav');
      var on = (k === key);
      if (el.classList.contains('mchip')) {
        on = (k === key) || (key.indexOf('sub:' + k + '-') === 0);
      }
      el.classList.toggle('is-on', on);
    });

    if (key.indexOf('sub:') === 0) {
      var grp = key.slice(4).split('-')[0];
      var gbox = $('[data-group-box="' + grp + '"]');
      if (gbox) gbox.classList.add('is-open');
    }

    var meta = NAV_META[key] || ['전체 상품', '상품 목록'];
    if (crumbPath) crumbPath.textContent = meta[0];
    if (crumbTitle) crumbTitle.textContent = meta[1];

    var isAbout = (key === 'about');
    var isNotice = (key === 'notice');
    if (viewAbout) viewAbout.hidden = !isAbout;
    if (viewNotice) viewNotice.hidden = !isNotice;
    if (shopSec) shopSec.hidden = (isAbout || isNotice);
    if (orderSec) orderSec.hidden = (isAbout || isNotice);

    if (isAbout || isNotice) {
      if (crumbCount) crumbCount.textContent = isAbout ? '기업 소개' : '공지 4건';
    } else {
      var shown = 0;
      cards.forEach(function (c) {
        var on = false;
        if (key === 'all') on = true;
        else if (key.indexOf('sub:') === 0) {
          var sub = key.slice(4);
          var csubs = (c.getAttribute('data-sub') || '').split(/\s+/);
          on = csubs.indexOf(sub) !== -1;
        } else if (key === 'academy') {
          var g = c.getAttribute('data-group');
          on = (g === 'edu' || g === 'pass');
        } else {
          on = c.getAttribute('data-group') === key;
        }
        c.hidden = !on;
        if (on) { shown++; c.classList.add('in'); }
      });
      if (gridEl) gridEl.setAttribute('data-empty', shown ? '0' : '1');
      if (crumbCount) crumbCount.textContent = shown + '개';
    }
    closeSide();
  }

  $$('[data-nav]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      applyNav(btn.getAttribute('data-nav'));
      window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    });
  });
  applyNav('notice');

  /* ---------- 주문 폼 ---------- */
  var form = $('#orderForm');
  var errBox = $('#orderErr');
  var taxRadios = $$('input[name="o-tax"]');
  var taxBox = $('#taxBox');

  function taxState() {
    var v = '';
    taxRadios.forEach(function (r) { if (r.checked) v = r.value; });
    if (taxBox) taxBox.hidden = v !== '발행 필요';
    return v;
  }
  taxRadios.forEach(function (r) { r.addEventListener('change', taxState); });
  taxState();

  var payerSame = $('#o-payer-same');
  var payerEl = $('#o-payer');
  var nameEl = $('#o-name');
  if (payerSame && payerEl) {
    payerSame.addEventListener('change', function () {
      if (payerSame.checked) { payerEl.value = nameEl.value; payerEl.readOnly = true; payerEl.style.background = '#F7F8F7'; }
      else { payerEl.readOnly = false; payerEl.style.background = '#fff'; payerEl.focus(); }
    });
    if (nameEl) nameEl.addEventListener('input', function () { if (payerSame.checked) payerEl.value = nameEl.value; });
  }

  function fail(msg, el) {
    if (errBox) errBox.textContent = msg;
    if (el && el.focus) el.focus({ preventScroll: false });
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    var btn = $('#orderBtn');
    if (btn) { btn.disabled = false; btn.textContent = '주문서 제출 · 입금 안내 받기'; }
  }

  function post(entries, onOk, onErr) {
    var body = new URLSearchParams();
    Object.keys(entries).forEach(function (k) { body.append(k, entries[k]); });
    var btn = null;
    fetch(FORM_ACTION, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: body.toString()
    }).then(onOk).catch(function () {
      try {
        var f = doc.createElement('form');
        f.action = FORM_ACTION; f.method = 'POST'; f.target = 'hiddenSink';
        f.style.display = 'none';
        body.forEach(function (v, k) {
          var i = doc.createElement('input');
          i.type = 'hidden'; i.name = k; i.value = v; f.appendChild(i);
        });
        doc.body.appendChild(f); f.submit();
        setTimeout(onOk, 900);
      } catch (e) { onErr(); }
    });
    return btn;
  }

  if (form) {
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (errBox) errBox.textContent = '';
      var btn = $('#orderBtn');
      var honey = $('#o-hp');
      if (honey && honey.value) return;

      if (!cart.length) return fail('장바구니가 비어 있습니다. 상품을 먼저 담아 주세요.');
      var name = (nameEl.value || '').trim();
      var telRaw = ($('#o-tel').value || '').trim();
      var tel = digits(telRaw);
      var payer = (payerEl.value || '').trim();
      var tax = taxState();
      var bizno = ($('#o-bizno').value || '').trim();
      var taxmail = ($('#o-taxmail').value || '').trim();
      var agree = $('#o-agree');

      if (name.length < 2) return fail('성함 또는 상호를 정확히 입력해 주세요.', nameEl);
      if (tel.length < 9 || tel.length > 11) return fail('연락처를 숫자로 정확히 입력해 주세요. (예: 010-0000-0000)', $('#o-tel'));
      if (payer.length < 2) return fail('입금자명을 입력해 주세요. (통장에 찍히는 이름)', payerEl);
      if (!tax) return fail('세금계산서 발행 여부를 선택해 주세요.');
      if (tax === '발행 필요') {
        if (digits(bizno).length !== 10) return fail('사업자등록번호 10자리를 정확히 입력해 주세요.', $('#o-bizno'));
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(taxmail)) return fail('세금계산서를 받을 이메일 주소를 정확히 입력해 주세요.', $('#o-taxmail'));
      }
      if (!agree.checked) return fail('개인정보 수집·이용에 동의해 주세요.', agree);

      var no = orderNo('AS');
      var lines = cart.map(function (it) {
        var c = CARDS[it.id];
        return c.name + ' × ' + it.qty + (c.price ? ' (' + won(c.price * it.qty) + '원)' : ' (무료)');
      }).join('\n');
      var t = total();
      var memo = ($('#o-memo').value || '').trim();

      btn.disabled = true;
      btn.textContent = '접수 중…';

      post((function () {
        var o = {};
        o[E.no] = no;
        o[E.items] = lines;
        o[E.total] = t === 0 ? '0원 (무료)' : won(t) + '원';
        o[E.name] = name;
        o[E.tel] = telRaw;
        o[E.payer] = payer;
        o[E.tax] = tax;
        o[E.bizno] = tax === '발행 필요' ? bizno : '-';
        o[E.taxmail] = tax === '발행 필요' ? taxmail : '-';
        o[E.memo] = memo || '-';
        o[E.when] = nowKR();
        o[E.agree] = '동의합니다';
        return o;
      })(), function () {
        showDone(no, t, payer, name, tax, lines);
      }, function () {
        fail('접수 전송이 막혔습니다. 잠시 후 다시 시도하시거나 aste3388@gmail.com로 전화 주시면 바로 접수해 드리겠습니다.');
      });
    });
  }

  function showDone(no, t, payer, name, tax, lines) {
    var box = $('#done');
    var f = $('#orderForm');
    if (f) f.hidden = true;
    var hd = $('#orderPanelHd');
    if (hd) hd.hidden = true;
    if (!box) return;
    box.classList.add('is-on');
    $('#doneNo').textContent = no;
    $('#doneTotal').textContent = t === 0 ? '0원 (무료)' : won(t) + '원';
    $('#donePayer').textContent = payer;
    $('#doneName').textContent = name;
    $('#doneTax').textContent = tax === '발행 필요' ? '발행 요청 (담당자 확인 후 발행)' : '발행하지 않음';
    $('#doneItems').textContent = lines.replace(/\n/g, ' / ');
    var btn = $('#orderBtn');
    if (btn) { btn.disabled = false; btn.textContent = '주문서 제출 · 입금 안내 받기'; }

    cart = []; save(); renderCart();

    var y = box.getBoundingClientRect().top + window.scrollY - 90;
    window.scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' });
    box.setAttribute('tabindex', '-1');
    box.focus({ preventScroll: true });
  }

  var again = $('#againBtn');
  if (again) again.addEventListener('click', function () {
    var box = $('#done'), f = $('#orderForm'), hd = $('#orderPanelHd');
    if (box) box.classList.remove('is-on');
    if (f) { f.hidden = false; f.reset(); }
    if (hd) hd.hidden = false;
    if (errBox) errBox.textContent = '';
    if (payerSame) { payerSame.checked = false; }
    if (payerEl) { payerEl.readOnly = false; payerEl.style.background = '#fff'; }
    taxState();
    renderSummary();
  });

  var doneNoCopy = $('#doneNoCopy');
  if (doneNoCopy) doneNoCopy.addEventListener('click', function () {
    copy($('#doneNo').textContent, '주문번호를 복사했습니다.');
  });

  /* ---------- 견적 · 입고 문의 모달 ---------- */
  var modal = $('#inqModal');
  var inqCard = null;

  function openInquiry(c) {
    inqCard = c;
    if (!modal) return;
    modal.classList.add('is-on');
    modal.setAttribute('aria-hidden', 'false');
    if (ov) ov.classList.add('is-on');
    doc.body.classList.add('is-lock');
    $('#inqName').textContent = c.name;
    $('#inqCat').textContent = c.catLabel;
    $('#inqDone').classList.remove('is-on');
    $('#inqForm').hidden = false;
    $('#inqErr').textContent = '';
    setTimeout(function () { $('#iq-name').focus({ preventScroll: true }); }, 220);
  }
  function closeModal() {
    if (!modal) return;
    modal.classList.remove('is-on');
    modal.setAttribute('aria-hidden', 'true');
    if (ov && !$('#drawer.is-on')) ov.classList.remove('is-on');
    if (!$('#drawer.is-on') && !$('#detail.is-on')) doc.body.classList.remove('is-lock');
  }
  $$('[data-inq-close]').forEach(function (b) { b.addEventListener('click', closeModal); });
  doc.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (modal && modal.classList.contains('is-on')) { closeModal(); return; }
    var dr = $('#drawer');
    if (dr && dr.classList.contains('is-on')) { closeDrawer(); return; }
    closeDetail();
  });

  var inqForm = $('#inqForm');
  if (inqForm) {
    inqForm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var err = $('#inqErr');
      err.textContent = '';
      var nm = ($('#iq-name').value || '').trim();
      var telRaw = ($('#iq-tel').value || '').trim();
      var tel = digits(telRaw);
      var qty = ($('#iq-qty').value || '').trim();
      var memo = ($('#iq-memo').value || '').trim();
      if (nm.length < 2) { err.textContent = '성함 또는 상호를 입력해 주세요.'; $('#iq-name').focus(); return; }
      if (tel.length < 9 || tel.length > 11) { err.textContent = '연락처를 숫자로 정확히 입력해 주세요.'; $('#iq-tel').focus(); return; }
      var btn = $('#inqBtn');
      btn.disabled = true; btn.textContent = '접수 중…';
      var no = orderNo('Q');
      var lines = '[견적·입고 문의] ' + inqCard.name + (qty ? ' / 희망 수량·규격: ' + qty : '');
      var o = {};
      o[E.no] = no;
      o[E.items] = lines;
      o[E.total] = '견적 문의 (금액 미정)';
      o[E.name] = nm;
      o[E.tel] = telRaw;
      o[E.payer] = '-';
      o[E.tax] = '발행 불필요';
      o[E.bizno] = '-';
      o[E.taxmail] = '-';
      o[E.memo] = memo || '-';
      o[E.when] = nowKR();
      o[E.agree] = '동의합니다';
      post(o, function () {
        btn.disabled = false; btn.textContent = '견적·입고 알림 신청';
        inqForm.hidden = true;
        $('#inqDone').classList.add('is-on');
        $('#inqDoneNo').textContent = no;
      }, function () {
        btn.disabled = false; btn.textContent = '견적·입고 알림 신청';
        err.textContent = '전송이 막혔습니다. aste3388@gmail.com로 전화 주시면 바로 안내드리겠습니다.';
      });
    });
  }

  /* ---------- 헤더 · 모바일 바 ---------- */
  var hd = $('#hd');
  var orderSec = $('#order');
  var mbar = $('#mbar');
  function onScroll() {
    var y = window.scrollY || 0;
    if (hd) hd.classList.toggle('is-scrolled', y > 8);
    if (mbar) {
      var narrow = window.innerWidth <= 720;
      var inOrder = false;
      if (orderSec) {
        var r = orderSec.getBoundingClientRect();
        inOrder = r.top < window.innerHeight * .6 && r.bottom > 0;
      }
      var nearBottom = (y + window.innerHeight) > (doc.body.scrollHeight - 220);
      mbar.classList.toggle('is-on', narrow && y > 420 && !inOrder && !nearBottom);
    }
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();

  var burger = $('#burger'), mnav = $('#mnav');
  if (burger && mnav) {
    burger.addEventListener('click', function () {
      var open = mnav.classList.toggle('is-open');
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
      mnav.setAttribute('aria-hidden', open ? 'false' : 'true');
    });
    $$('a', mnav).forEach(function (a) {
      a.addEventListener('click', function () {
        mnav.classList.remove('is-open');
        burger.setAttribute('aria-expanded', 'false');
        mnav.setAttribute('aria-hidden', 'true');
      });
    });
  }

  /* ---------- 등장 애니메이션 ---------- */
  var rv = $$('.reveal');
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -6% 0px', threshold: .06 });
    rv.forEach(function (el) { io.observe(el); });
  } else {
    rv.forEach(function (el) { el.classList.add('in'); });
  }

  /* =========================================================
     상품 상세 뷰 — 카드 클릭 / #item-{id}
     ========================================================= */
  var dtEl = $('#detail');
  var dtScroll = $('#dtScroll');
  var dtFoot = $('#dtFoot');
  var dtCur = null;
  var dtPushed = false;

  var PASS_ROWS = [
    ['구독 단위', '월 단위 구독'],
    ['시작', '결제 확인 후 담당자가 연락해 세팅'],
    ['해지 · 변경', '월 단위 해지 · 상담'],
    ['문의', 'aste3388@gmail.com']
  ];

  function seaDetail(o) {
    return {
      kicker: o.kicker,
      lead: o.lead,
      chips: [
        { k: '포장 단위', v: o.pack },
        { k: '원산지', v: o.origin },
        { k: '가격', v: '상담 시 확정' }
      ],
      sections: [
        { type: 'spec', kicker: 'SPEC', title: '규격 · 원산지', rows: o.rows },
        { type: 'callout', label: 'PRICE', strong: '가격은 상담 시 확정', text: '수량과 시세에 따라 달라집니다. 견적 문의나 aste3388@gmail.com로 연락 주시면 당일 안내드립니다.' },
        { type: 'list', kicker: 'FOR BUSINESS', title: '이런 곳에 납품합니다', items: ['식당 · 주점 등 외식업장', '급식 · 단체 급식', '프랜차이즈 · 다점포', '도소매 · 온라인 판매'] },
        { type: 'spec', kicker: 'ORDER', title: '거래 안내', rows: [
          ['최소 주문', '박스 단위 · 수량은 상담'],
          ['세금계산서', '발행 가능 (사업자 거래)'],
          ['출고 · 배송', '수도권 직배송 · 지방 냉동택배 (일정은 상담 시 확정)'],
          ['상담', 'aste3388@gmail.com']
        ] }
      ]
    };
  }

  var DETAIL = {
    /* ---------- 아카데미 · 교육 ---------- */
    'edu-oneday': {
      kicker: 'ONLINE CLASS · ONE DAY',
      hook: {
        kicker: 'WHY THIS ONE DAY',
        title: '왜 반드시 이 원데이 클래스를 들어야 합니까?',
        point: '단돈 <b>49,000원</b> 투자로 <b>100배, 1,000배</b>의 이익이 돌아오는 구조',
        text: '원데이 클래스만 받아도 소기업·소상공인이 매출 증대를 위해 무엇을 해야 하는지 명확한 방향 설정이 가능하고, 그 방향 설정을 통해 매출을 올리는 기본적인 세팅을 직접 해낼 수 있습니다. 충분히 원데이 클래스만으로도 매출 증대가 가능합니다. 지금 장사하고 계신다면, 이 90분만큼은 꼭 들으셔야 합니다.',
        items: [
          '대행사 견적서 없이 — 내 매장에 무엇부터 손댈지 순서가 남습니다',
          '듣고 끝나지 않습니다 — 내일 매장에 바로 적용할 1순위 세팅을 들고 나옵니다',
          '49,000원이 전부입니다 — 방향을 잡는 값이고, 그 뒤에 쓰는 모든 돈이 매출로 돌아옵니다'
        ]
      },
      lead: '대행사에 맡기지 마세요. 마케팅은 자주국방입니다. 원데이 클래스만 받아도 매출 증대를 위해 무엇을 해야 하는지 명확한 방향이 잡히고, 그 방향대로 매출을 올리는 기본 세팅을 직접 해내실 수 있습니다. 금요일 밤 90분, 다섯 파트로 내 매장 마케팅의 전체 지도를 그립니다. 듣고 끝나는 강의가 아니라, 내일 매장에 바로 적용할 1순위가 남는 90분입니다.',
      chips: [
        { k: '일정', v: '매주 금요일' },
        { k: '시간', v: '밤 9:00 ~ 10:30' },
        { k: '진행', v: 'ZOOM 라이브 90분' },
        { k: '혜택', v: '마스터 패스 체험' }
      ],
      sections: [
        { type: 'photo', src: 'assets/detail/edu-oneday-real.webp', alt: '매장 매출 상승을 위한 방향 설정과 실전 세팅', caption: '49,000원 원데이 90분 — 내 매장의 매출 상승 방향을 잡는 첫 세팅' },
        { type: 'timeline', kicker: 'PART 1 — PART 5 · 총 90분', title: '90분은 이렇게 씁니다', items: [
          { t: 'PART 1', d: '15분', h: '대한민국 자영업의 현실과 자주국방', b: '수출 편중과 양극화, 대행사에 큰 비용을 지불하는 구조의 문제, 어뷰징과 매일 손으로 하는 운영이 남기는 것 — 절대 하면 안 되는 두 가지를 짚습니다.' },
          { t: 'PART 2', d: '20분', h: '필수 플랫폼 정렬 & 1소스 멀티유즈 맛보기', b: '네이버 스마트플레이스 · 구글 · 카카오맵 · 티맵과 업종별 필수 앱 정렬. 블로그 1편이 스레드 · 인스타 · 릴스 · 틱톡 · 클립 · 쇼츠로 자동 변형 발행되는 구조를 보여드립니다.' },
          { t: 'PART 3', d: '20분', h: '메타인지 진단 · 마인드패스 · 상권패스', b: '메타인지 진단, 사주×MBTI로 보는 사업 성향과 주의점, 경쟁사 단가 · 메뉴 · 리뷰 분석으로 1등 매장에 이기는 상품력 세팅.' },
          { t: 'PART 4', d: '25분', h: '업종별 차별화 · 가격 착시 12대 실전 사례', b: '분석 · 주점 · 피부샵 · 미용실 · 헬스 · 약국 · 개인병원 · 청소 · 자동차 · 인테리어 · 교육 · 건강식품 — 12업종 실전 사례를 손님 시선으로 다시 씁니다.' },
          { t: 'PART 5', d: '10분', h: '실시간 Q&A & 마스터 패스 체험 혜택', b: '내 업종에 오늘 적용할 순서를 정리합니다. 원데이 참여자에게 장마키 마스터 패스 체험을 안내하고, 정규 과정 등록 시 전체를 정상가의 10%로 제공합니다.' }
        ] },
        { type: 'list', kicker: 'ONE DAY BENEFIT', title: '원데이 참여자에게', items: [
          '장마키 10대 마스터 패스 1회 체험 안내',
          '정규 4일 과정 등록 시 10대 마스터 패스 전체를 정상가(월 430,000원)의 10% — 월 43,000원으로',
          '결제 확인 후 수강 안내와 ZOOM 접속 링크를 문자 · 이메일로 발송'
        ] },
        { type: 'callout', label: 'RETURN ON 49,000', strong: '49,000원은 비용이 아니라 방향 설정 비용', text: '매출을 올리는 순서를 잘못 잡으면 광고비를 아무리 써도 제자리입니다. 49,000원으로 방향을 먼저 잡으면, 그 뒤에 쓰는 모든 돈이 매출로 돌아옵니다. 충분히 원데이 클래스만으로도 매출 증대가 가능한 이유입니다.' },
        { type: 'spec', kicker: 'GUIDE', title: '수강 안내', rows: [
          ['진행 방식', '실시간 ZOOM 라이브 (1회)'],
          ['시작 · 종료', '밤 9시 정각 시작 · 10시 30분 종료'],
          ['준비물', 'ZOOM 접속이 가능한 기기 · 메모 수단'],
          ['취소 · 환불', '라이브 시작 전까지 전액 환불, 시작 후에는 콘텐츠 제공이 개시되어 청약철회가 제한됩니다'],
          ['상담', 'aste3388@gmail.com (유한회사 아성투에버 · 장사 마스터키)']
        ] },
        { type: 'images', kicker: 'DETAIL', title: '자세히 보기', note: '상세 이미지는 스마트스토어 등록용으로 제작된 원본입니다. 이 몰에서는 무통장 계좌이체로 주문하며, 취소·환불은 위 수강 안내 기준을 따릅니다.', items: [
          { src: 'assets/detail/edu-01-intro.webp', w: 860, h: 1661, alt: '장마키 아카데미 두 과정 소개' },
          { src: 'assets/detail/edu-02-oneday.webp', w: 860, h: 2041, alt: '원데이 클래스 90분 5파트 상세 안내' },
          { src: 'assets/detail/edu-04-guide.webp', w: 860, h: 1875, alt: '수강 안내와 자주 묻는 질문' }
        ] }
      ]
    },

    'edu-regular': {
      kicker: 'REGULAR 4-DAY MASTER COURSE',
      hook: {
        kicker: 'WHY 4 DAYS · 12 HOURS',
        title: '감으로 버티는 장사, 이 12시간이면 끝납니다',
        point: '무조건 매출 증대로 이어지는 실전 마케팅 · 자동화 시스템을, <b>12시간</b>에 내 매장에 통째로',
        text: '정규 4일 과정은 <strong>실질적인 매출 증대</strong>와 앞으로 사업을 해 나가는 방법에 대한 <strong>명확한 확신</strong>을 가져가는 과정입니다. 무조건 매출 증대로 이어질 수 있는 구조를 12시간 동안 내 매장에 직접 이식하고, 4일 뒤에는 사장님이 직접 돌리는 시스템으로 남습니다.',
        items: [
          '최소 3,000만 원 이상의 가치 — 4일 커리큘럼을 시장가 그대로 계산한 값입니다',
          '수료생 특전까지 연결 — 10대 패스 전체를 월 43,000원, 물류 · 유통 계약 시 0원',
          '세팅은 매장으로 그대로 배달됩니다 — 끝나면 내 것이 됩니다'
        ]
      },
      lead: '원데이에서 본 90% 자동화 플랫폼 세팅을, 4일 동안 내 매장에 직접 심습니다. 감으로 버티는 장사가 아니라 매출이 오르는 구조를 직접 세우는 12시간이고, 세팅은 사장님 가게로 그대로 배달됩니다. 마지막 날은 기수별 사관학교 졸업식으로 마무리합니다.',
      chips: [
        { k: '일정', v: '매주 월 · 화 · 수 · 목' },
        { k: '시간', v: '밤 9:00 ~ 12:00' },
        { k: '기간', v: '4일 · 총 12시간' },
        { k: '수료 혜택', v: '패스 월 43,000원' }
      ],
      sections: [
        { type: 'claim', label: 'REAL AI AUTOMATION · 진짜 찐 AI 자동화 순환 구조',
          title: '말로만 ‘AI, AI’ 하는 가짜 강의가 아닙니다.',
          text: '장마키 정규 교육 커리큘럼은 올바른 AI를 이용해 마케팅 · 콘텐츠 · 유입 · 경영 시스템 전반이 스스로 맞물려 돌아가는 ‘진짜 찐 AI 자동화 순환 구조’를 구축합니다.',
          punch: '최소의 노동력으로 극대의 효율을 뽑아내는 실전 자동화 — 현존하는 모든 AI 마케팅 교육 프로그램 중 <b>TOP OF TOP</b>입니다.' },
        { type: 'photo', src: 'assets/detail/edu-regular-real.webp', alt: '시스템 전반이 맞물려 돌아가는 진짜 찐 AI 자동화 순환 구조', caption: '최소 노동력으로 극대 효율 — 12시간 만에 매장에 이식하는 AI 자동화 순환 시스템' },
        { type: 'days', kicker: 'CURRICULUM', title: '4일 동안 심는 것', items: [
          { d: 'DAY 1', tag: '1단계 세팅', h: '전 플랫폼 SEO 풀세팅 & 홈페이지형 블로그', b: '네이버 · 구글 · 카카오맵 · 티맵과 업종별 사이트 SEO 풀세팅, 홈페이지형 블로그 구축, 기능성 원페이지 랜딩 홈페이지 제작.', v: '시장가 160만 원' },
          { d: 'DAY 2', tag: '2단계 유입', h: '업종별 유료 광고 & 메가 인플루언서', b: '업종별 유료 광고 최적화 세팅과 예산 산출, 우리 매장 규모에 맞는 할인 폭 광고비 계산, 조회수 5만+ 메가 인플루언서 섭외 기획.', v: '시장가 150만 원+' },
          { d: 'DAY 3', tag: '3 · 4단계 자동화', h: 'SaaS 6채널 자동 발행 & 고순도 리뷰', b: '블로그 기반 SaaS 6채널 동시 콘텐츠 자동 발행(월 180건), 체험단 2트랙 운영과 고순도 자발적 리뷰 설계, 데이터랩 기반 리뷰 · 노출 관리 세팅.', v: '시장가 월 280만 원+' },
          { d: 'DAY 4', tag: '5단계 확장 · 수료', h: '10대 패스 안정화 & 사업 확장', b: '10대 패스 안정화 · 점검 · 고용 반오토/풀오토, 다점포 · 프랜차이즈 · 전수창업 · 샵인샵 인큐베이팅, 밸류업 · M&A + Q&A, 기수별 사관학교 졸업식.', v: '시장가 수천만 원+' }
        ] },
        { type: 'callout', label: 'TOTAL VALUE', strong: '최소 3,000만 원 이상의 가치 → 단돈 99만 원', text: '수천만 원짜리 시스템을 4일 12시간에 내 매장에 심습니다. 99만 원은 강의료가 아니라 매출이 오르는 구조를 사는 값이고, 세팅은 사장님 매장에 그대로 남습니다.' },
        { type: 'list', kicker: 'GRADUATE', title: '수료생 특전', items: [
          '장마키 10대 마스터 패스 전체를 정상가(월 430,000원)의 10% — 월 43,000원으로 이용',
          '아성투에버와 물류 · 유통 계약을 체결하면 VIP로 승급되어 마스터 패스 비용이 0원',
          '전담 회계법인 마일스톤 세무 · 노무 기장료 50% 할인 동일 적용',
          '기수별 사관학교 졸업식 — 혼자 하는 장사가 아닌 함께 여는 내일'
        ] },
        { type: 'spec', kicker: 'GUIDE', title: '수업 진행', rows: [
          ['교시', '1교시 21:00~21:50 / 2교시 22:00~22:50 / 3교시 23:00~23:50'],
          ['구성', '50분 수업 + 10분 휴식 × 3교시 · 하루 3시간 · 4일 총 12시간'],
          ['진행', '실시간 ZOOM 라이브, 매주 새 기수로 시작'],
          ['취소 · 환불', '개강 전까지 전액 환불, 개강 후에는 콘텐츠 제공이 개시되어 청약철회가 제한됩니다'],
          ['상담', 'aste3388@gmail.com (유한회사 아성투에버 · 장사 마스터키)']
        ] },
        { type: 'images', kicker: 'DETAIL', title: '자세히 보기', note: '상세 이미지는 스마트스토어 등록용으로 제작된 원본입니다. 이 몰에서는 무통장 계좌이체로 주문하며, 취소·환불은 위 수강 안내 기준을 따릅니다.', items: [
          { src: 'assets/detail/edu-01-intro.webp', w: 860, h: 1661, alt: '장마키 아카데미 두 과정 소개' },
          { src: 'assets/detail/edu-03-regular.webp', w: 860, h: 2061, alt: '정규 4일 12시간 과정 상세 안내' },
          { src: 'assets/detail/edu-04-guide.webp', w: 860, h: 1875, alt: '수강 안내와 자주 묻는 질문' }
        ] }
      ]
    },

    /* ---------- 10대 마스터 패스 ---------- */
    'pass-all': {
      kicker: 'MASTER PASS · ALL IN ONE',
      lead: '마케팅부터 세무 · 노무 · 인허가 · 근태 · 보험 · 디자인 · 계약 · 매장 음악까지, 매장 운영의 90%를 대신하는 10종 구독을 하나로 묶었습니다. 개별 합계 월 430,000원을 올인원 월 150,000원으로 씁니다.',
      chips: [
        { k: '구성', v: '10종 전체' },
        { k: '구독료', v: '월 150,000원' },
        { k: '개별 합계', v: '월 430,000원' },
        { k: '세무 · 노무', v: '마일스톤 50% 할인' }
      ],
      sections: [
        { type: 'passlist', kicker: '10 PASSES', title: '담기는 10종', items: [
          { n: '01', name: '비즈패스', desc: '정책자금 · 특례보증 진단, 세무 · 노무', price: '50,000' },
          { n: '02', name: '랭킹패스', desc: '키워드 · 순위 추적, 블로거 · 체험단 섭외', price: '30,000' },
          { n: '03', name: '로컬패스', desc: '상권 · 유동인구 · 경쟁사 분석', price: '30,000' },
          { n: '04', name: '체크패스', desc: '다중이용업소 · 소방법 · 인허가 사전 판정', price: '20,000' },
          { n: '05', name: '워킹패스', desc: '구인 · QR/GPS 출퇴근 · 급여 정산', price: '50,000' },
          { n: '06', name: '인슈패스', desc: '의무 · 배상보험 판정과 담보 세팅', price: '20,000' },
          { n: '07', name: '아트패스', desc: '메뉴판 · 간판 · 배너 · PR 디자인', price: '100,000' },
          { n: '08', name: '싸인패스', desc: '비대면 전자계약 · 감사로그 PDF', price: '30,000' },
          { n: '09', name: '뮤직패스', desc: '매장 BGM · 퇴장송 · 기념일송', price: '100,000' },
          { n: '10', name: '마인드패스', desc: '사주 × MBTI 사업 성향 리포트', price: '0' }
        ], sum: { name: '개별 합계', price: '430,000' }, total: { name: '올인원 통합 구독', price: '150,000' } },
        { type: 'list', kicker: 'BENEFIT', title: '함께 따라오는 혜택', items: [
          '비즈패스 포함 — 전담 회계법인 마일스톤 세무 · 노무 기장료 50% 무제한 할인 (5인 미만 사업장 세무 월 10만 · 노무 월 10만 기준)',
          '아성투에버와 물류 · 유통 계약을 체결하면 VIP로 승급되어 마스터 패스 비용이 0원',
          '패스는 매달 담당자가 세팅하고, 매장 상황에 맞춰 계속 조정합니다'
        ] },
        { type: 'list', kicker: 'WHO', title: '이런 점주에게', items: [
          '마케팅 · 세무 · 인허가 · 근태를 각각 다른 업체에 맡기느라 머리가 복잡한 사장님',
          '직원을 늘리지 않고 매장 운영을 시스템으로 돌리고 싶은 점주',
          '10종 중 몇 개만 골라 쓰기엔 판단이 어려운 대표님'
        ] },
        { type: 'spec', kicker: 'SUBSCRIPTION', title: '이용 안내', rows: PASS_ROWS }
      ]
    },

    'pass-grad': {
      kicker: 'MASTER PASS · GRADUATE',
      lead: '정규 4일 과정을 수료한 사장님만 이용할 수 있는 요금입니다. 10종 전체를 정상가 월 430,000원의 10%인 월 43,000원으로 씁니다.',
      chips: [
        { k: '대상', v: '정규 4일 수료생' },
        { k: '구독료', v: '월 43,000원' },
        { k: '정상가', v: '월 430,000원' },
        { k: 'VIP 승급', v: '패스 비용 0원' }
      ],
      sections: [
        { type: 'list', kicker: 'WHAT', title: '제공 기능', items: [
          '장마키 10대 마스터 패스 10종 전체',
          '개별 합계 월 430,000원 → 수료생 월 43,000원',
          '전담 회계법인 마일스톤 세무 · 노무 기장료 50% 할인 동일 적용',
          '아성투에버 물류 · 유통 계약 체결 시 VIP 승급 — 마스터 패스 비용 0원'
        ] },
        { type: 'callout', label: 'UPGRADE', strong: '물류 · 유통 계약을 체결하면 VIP', text: 'VIP로 승급되면 월 43,000원이 면제되고, 순수 위탁관리 수수료 월 10만 원에 전담 대행까지 이어집니다. 자세한 조건은 상담 시 안내드립니다.' },
        { type: 'list', kicker: 'WHO', title: '이런 점주에게', items: [
          '정규 4일 과정을 수료한 사장님',
          '수료 후에도 시스템을 계속 돌리고 싶은 점주',
          '수료생 혜택을 놓치지 않고 이어가고 싶은 대표님'
        ] },
        { type: 'spec', kicker: 'SUBSCRIPTION', title: '이용 안내', rows: [['자격', '정규 4일 과정 수료생 (수료 확인 후 개설)']].concat(PASS_ROWS) }
      ]
    },

    'pass-biz': {
      kicker: 'MASTER PASS · 01 BIZ',
      lead: '정책자금과 특례보증, 지자체 대출 · 바우처 · 고용지원 · 세금 환급까지 — 사업자번호 한 번으로 진단하고, 제휴 회계법인이 서류까지 발행합니다.',
      chips: [{ k: '구독료', v: '월 50,000원' }, { k: '핵심', v: '정책자금 · 세무' }, { k: '특전', v: '마일스톤 50% 할인' }],
      sections: [
        { type: 'list', kicker: 'WHAT', title: '제공 기능', items: [
          '정책자금 · 특례보증 진단',
          '지자체 대출 · 바우처 · 청년 고용지원 · 세금 환급 통합 조회',
          '승인 시 제휴 회계법인 서류 발행 지원',
          '전담 회계법인 마일스톤 세무 · 노무 기장료 50% 무제한 할인 (5인 미만 사업장 기준)'
        ] },
        { type: 'callout', label: 'BENEFIT', strong: '마일스톤 세무 · 노무 기장료 50%', text: '5인 미만 사업장 기준 세무 월 10만 원 + 노무 월 10만 원 → 50% 무제한 할인. 비즈패스 구독만으로 매달 10만 원이 남습니다.' },
        { type: 'list', kicker: 'WHO', title: '이런 점주에게', items: [
          '정책자금 · 대출을 알아보지만 어디서부터 손대야 할지 막막한 사장님',
          '세무 · 노무를 맡길 곳을 찾는 5인 미만 사업장',
          '서류 준비에 시간을 쓰고 싶지 않은 대표님'
        ] },
        { type: 'spec', kicker: 'SUBSCRIPTION', title: '이용 안내', rows: PASS_ROWS }
      ]
    },

    'pass-rank': {
      kicker: 'MASTER PASS · 02 RANKING',
      lead: '키워드를 발굴하고, 매일 낮 12시 전에 플랫폼 순위를 추적합니다. 100점 채점을 통과한 S급 블로거 · 릴스 체험단 섭외까지 한 줄로 이어집니다.',
      chips: [{ k: '구독료', v: '월 30,000원' }, { k: '핵심', v: '키워드 · 순위' }, { k: '섭외', v: 'S급 블로거' }],
      sections: [
        { type: 'list', kicker: 'WHAT', title: '제공 기능', items: [
          '업종 · 상권 기준 키워드 발굴',
          '매일 낮 12시 전 플랫폼 순위 추적',
          '100점 채점 기반 S급 블로거 · 릴스 체험단 섭외',
          '체험단 2트랙 운영 — 핵심 키워드 1~30위 · 확장 키워드 1~5위'
        ] },
        { type: 'callout', label: 'POINT', strong: '순위는 매일 아침 숫자로 확인', text: '키워드를 만들고, 순위를 재고, 오른 자리를 지킵니다. 섭외한 체험단의 지수와 리뷰까지 같은 화면에서 관리합니다.' },
        { type: 'list', kicker: 'WHO', title: '이런 점주에게', items: [
          '플레이스 노출이 안 올라 답답한 매장',
          '체험단을 직접 섭외할 시간이 없는 점주',
          '경쟁사보다 위에 서고 싶은 사장님'
        ] },
        { type: 'spec', kicker: 'SUBSCRIPTION', title: '이용 안내', rows: PASS_ROWS }
      ]
    },

    'pass-local': {
      kicker: 'MASTER PASS · 03 LOCAL',
      lead: '소상공인365와 연동해 상권 · 유동인구 · 경쟁사를 숫자로 봅니다. 경쟁사 단가 · 메뉴 · 리뷰를 정리해 1등 매장을 직접 체험하고 이기는 상품 구성을 잡습니다.',
      chips: [{ k: '구독료', v: '월 30,000원' }, { k: '핵심', v: '상권 · 경쟁사' }, { k: '데이터', v: '소상공인365' }],
      sections: [
        { type: 'list', kicker: 'WHAT', title: '제공 기능', items: [
          '소상공인365 연동 상권 · 유동인구 분석',
          '경쟁사 단가 · 메뉴 · 리뷰 정밀 분석',
          '1등 매장 벤치마킹 리포트',
          '신메뉴 · 가격 개편 시 재분석'
        ] },
        { type: 'callout', label: 'POINT', strong: '1등 매장에 이기는 상품 구성', text: '경쟁사가 왜 잘되는지를 숫자로 확인하고, 우리 매장이 이길 수 있는 가격과 메뉴 구성으로 다시 세팅합니다.' },
        { type: 'list', kicker: 'WHO', title: '이런 점주에게', items: [
          '상권 분석을 해본 적 없는 창업 준비 사장님',
          '가격 · 메뉴를 어디에 맞춰야 할지 고민인 매장',
          '경쟁 매장이 왜 잘되는지 알고 싶은 점주'
        ] },
        { type: 'spec', kicker: 'SUBSCRIPTION', title: '이용 안내', rows: PASS_ROWS }
      ]
    },

    'pass-check': {
      kicker: 'MASTER PASS · 04 CHECK',
      lead: '다중이용업소 · 소방법 · 인허가를 열기 전에 미리 판정합니다. 영업정지로 이어지는 리스크를 오픈 전에 걸러냅니다.',
      chips: [{ k: '구독료', v: '월 20,000원' }, { k: '핵심', v: '인허가 사전 판정' }, { k: '대상', v: '창업 · 증설' }],
      sections: [
        { type: 'list', kicker: 'WHAT', title: '제공 기능', items: [
          '다중이용업소 · 소방법 사전 판정',
          '업종별 선행 인허가 체크리스트',
          '오픈 · 증설 · 업종 변경 시 재판정',
          '위반 소지 항목과 보완 순서 안내'
        ] },
        { type: 'callout', label: 'POINT', strong: '오픈 전에 걸러내는 것이 가장 싸다', text: '영업정지 · 과태료 · 시설 철거로 이어지는 문제를 계약 전에 확인합니다. 인테리어 공사 전 판정이 특히 중요합니다.' },
        { type: 'list', kicker: 'WHO', title: '이런 점주에게', items: [
          '창업 · 이전 · 증설을 앞둔 매장',
          '소방 · 인허가 점검을 받기 전 정리가 필요한 점주',
          '프랜차이즈 2호점을 준비하는 대표님'
        ] },
        { type: 'spec', kicker: 'SUBSCRIPTION', title: '이용 안내', rows: PASS_ROWS }
      ]
    },

    'pass-walk': {
      kicker: 'MASTER PASS · 05 WORKING',
      lead: '구인부터 근로계약서, 고정 QR + GPS 출퇴근, 급여대장 · 명세서까지. 5인 미만 사업장 기준으로 실무 서류를 자동으로 맞춥니다.',
      chips: [{ k: '구독료', v: '월 50,000원' }, { k: '핵심', v: '구인 · 급여 정산' }, { k: '대상', v: '직원 있는 매장' }],
      sections: [
        { type: 'list', kicker: 'WHAT', title: '제공 기능', items: [
          '구인 · 구직 연결',
          '5인 미만 시프트 · 근로계약서 관리',
          '고정 QR + GPS 출퇴근 기록',
          '급여대장 · 급여명세서 자동 정리 및 회계 전송'
        ] },
        { type: 'callout', label: 'POINT', strong: '출퇴근 기록이 급여명세서까지', text: '매장에 붙인 QR로 출퇴근을 찍으면 시프트와 급여가 그대로 정리됩니다. 손으로 적던 근태 · 급여 업무를 줄입니다.' },
        { type: 'list', kicker: 'WHO', title: '이런 점주에게', items: [
          '직원 근태를 수기로 적는 매장',
          '근로계약서 · 급여명세서를 매달 새로 만드는 점주',
          '홀 · 주방 인력이 자주 바뀌는 업장'
        ] },
        { type: 'spec', kicker: 'SUBSCRIPTION', title: '이용 안내', rows: PASS_ROWS }
      ]
    },

    'pass-insu': {
      kicker: 'MASTER PASS · 06 INSURE',
      lead: '매장에 꼭 필요한 의무보험과 배상보험을 판정하고, 삼성 BOP 등 담보를 비교해 세팅합니다. 점주 승인 한 번으로 가입이 끝납니다.',
      chips: [{ k: '구독료', v: '월 20,000원' }, { k: '핵심', v: '의무 · 배상보험' }, { k: '비교', v: '손보사 견적' }],
      sections: [
        { type: 'list', kicker: 'WHAT', title: '제공 기능', items: [
          '업종별 의무보험 판정',
          '삼성 BOP 등 담보 세팅',
          '손해보험사 비교 견적',
          '점주 1회 승인으로 가입 진행'
        ] },
        { type: 'callout', label: 'POINT', strong: '보험은 한 번 정리하면 몇 년이 간다', text: '업종과 매장 규모에 맞는 담보를 비교해 세팅합니다. 배상사고 한 번으로 매장이 흔들리지 않게 미리 맞춰 둡니다.' },
        { type: 'list', kicker: 'WHO', title: '이런 점주에게', items: [
          '보험을 몇 년째 그대로 둔 매장',
          '배상사고 한 번으로 폐업 위기에 몰리고 싶지 않은 점주',
          '보험료가 적정한지 확인하고 싶은 사장님'
        ] },
        { type: 'spec', kicker: 'SUBSCRIPTION', title: '이용 안내', rows: PASS_ROWS }
      ]
    },

    'pass-art': {
      kicker: 'MASTER PASS · 07 ART',
      lead: '메뉴판 · 간판 · 배너 · 현수막 · PR 디자인을 매장 톤에 맞춰 계속 뽑습니다. 시즌 · 신메뉴마다 디자이너를 다시 찾지 않아도 됩니다.',
      chips: [{ k: '구독료', v: '월 100,000원' }, { k: '핵심', v: '메뉴판 · 간판' }, { k: '확장', v: '공간 소품' }],
      sections: [
        { type: 'list', kicker: 'WHAT', title: '제공 기능', items: [
          '메뉴판 · 간판 · 배너 · 현수막 디자인',
          'PR · SNS용 이미지 제작',
          '공간 소품 AI 매칭',
          '시즌 · 신메뉴 교체 시 재제작'
        ] },
        { type: 'callout', label: 'POINT', strong: '매장 톤을 유지한 채 계속 바꾼다', text: '디자이너를 새로 만날 때마다 톤이 흔들리지 않도록, 매장 기준 디자인을 잡아 두고 시즌마다 갱신합니다.' },
        { type: 'list', kicker: 'WHO', title: '이런 점주에게', items: [
          '디자인 외주비가 부담인 매장',
          '메뉴판을 몇 년째 그대로 쓰는 점주',
          'SNS에 올릴 이미지가 늘 필요한 사장님'
        ] },
        { type: 'spec', kicker: 'SUBSCRIPTION', title: '이용 안내', rows: PASS_ROWS }
      ]
    },

    'pass-sign': {
      kicker: 'MASTER PASS · 08 SIGN',
      lead: '비대면 전자계약으로 반품 불가 · MOQ · 위약금 같은 핵심 분쟁 조항을 자필로 확인시키고, 열람 이력 · 접속 IP · 서명 시각을 감사로그 PDF로 남깁니다.',
      chips: [{ k: '구독료', v: '월 30,000원' }, { k: '핵심', v: '비대면 전자계약' }, { k: '기록', v: '감사로그 PDF' }],
      sections: [
        { type: 'list', kicker: 'WHAT', title: '제공 기능', items: [
          '핵심 분쟁 조항 자필 숙지 확인',
          '계약서 PDF · 확인 링크 발송',
          '열람 시 고유 일련번호 발급 · 대조',
          '접속 IP · 서명 시각 · 자필 원본을 결합한 감사로그 PDF'
        ] },
        { type: 'callout', label: 'POINT', strong: '나중에 문제 될 조항을 먼저 확인시킨다', text: '반품 불가 · MOQ · 위약금처럼 분쟁이 되는 조항을 별도 화면으로 띄워 자필로 확인하게 하고, 그 기록을 PDF로 남깁니다.' },
        { type: 'list', kicker: 'WHO', title: '이런 점주에게', items: [
          '거래처와 매번 종이 계약서를 주고받는 대표님',
          '외상 · 위탁 거래 분쟁을 줄이고 싶은 매장',
          '비대면으로 계약을 마무리해야 하는 점주'
        ] },
        { type: 'spec', kicker: 'SUBSCRIPTION', title: '이용 안내', rows: PASS_ROWS }
      ]
    },

    'pass-music': {
      kicker: 'MASTER PASS · 09 MUSIC',
      lead: '매장 BGM부터 코믹 마감 퇴장송, 40초 기념일송까지. 매장의 소리를 브랜드로 만듭니다.',
      chips: [{ k: '구독료', v: '월 100,000원' }, { k: '핵심', v: '매장 BGM' }, { k: '제작', v: '기념일송' }],
      sections: [
        { type: 'list', kicker: 'WHAT', title: '제공 기능', items: [
          '매장 맞춤 BGM 큐레이션',
          '코믹 마감 퇴장송 제작',
          '40초 기념일송 제작',
          '음원 저작권 처리'
        ] },
        { type: 'callout', label: 'POINT', strong: '매장에서 나오는 소리도 브랜드', text: '손님이 나가는 순간까지 매장의 인상을 만듭니다. BGM · 퇴장송 · 기념일송을 매장에 맞춰 제작합니다.' },
        { type: 'list', kicker: 'WHO', title: '이런 점주에게', items: [
          'BGM을 유튜브로 그대로 트는 매장',
          '음원 저작권이 걱정되는 점주',
          '단골에게 기억되는 매장을 만들고 싶은 사장님'
        ] },
        { type: 'spec', kicker: 'SUBSCRIPTION', title: '이용 안내', rows: PASS_ROWS }
      ]
    },

    'pass-mind': {
      kicker: 'MASTER PASS · 10 MIND · FREE',
      lead: '사주×MBTI로 내 사업 성향과 주의점을 읽고, 메타인지 진단으로 의사결정 습관을 점검합니다. 무료로 체험하세요.',
      chips: [{ k: '구독료', v: '무료 (0원)' }, { k: '핵심', v: '사업 성향' }, { k: '도구', v: '메타인지 진단' }],
      sections: [
        { type: 'list', kicker: 'WHAT', title: '제공 기능', items: [
          '사주(생년월일 · 시각) × MBTI 사업 성향 리포트',
          '강점 · 주의점 · 의사결정 패턴 정리',
          '메타인지 진단 워크시트',
          '무료 체험 (0원)'
        ] },
        { type: 'callout', label: 'FREE', strong: '무료로 먼저 확인하세요', text: '내 판단 습관을 알고 나면 나머지 9개 패스를 쓰는 방식도 달라집니다. 원데이 클래스 참여 전 맛보기로도 좋습니다.' },
        { type: 'list', kicker: 'WHO', title: '이런 점주에게', items: [
          '내 판단이 맞는지 점검하고 싶은 대표님',
          '사업 파트너 · 직원과의 성향 차이를 이해하려는 점주',
          '원데이 클래스 전에 맛보고 싶은 사장님'
        ] },
        { type: 'spec', kicker: 'SUBSCRIPTION', title: '이용 안내', rows: [['구독 단위', '무료 (0원)'], ['진행', '신청 후 리포트 발송'], ['문의', 'aste3388@gmail.com']] }
      ]
    },

    /* ---------- 프리미엄 수산물 ---------- */
    'sea-crab-f': seaDetail({
      kicker: 'PREMIUM SEAFOOD · CRAB', pack: '원물 · 박스', origin: '연평도',
      lead: '연평도에서 올라온 원물 꽃게를 급랭으로 잡았습니다. 살이 차고 단맛이 강해 탕 · 꽃게탕 · 범벅에 가장 잘 맞습니다.',
      rows: [['규격 · 포장', '원물 · 박스 (10kg 기준, 소분 상담)'], ['원산지', '연평도 (서해 5도)'], ['상태', '급랭 냉동'], ['용도', '꽃게탕 · 탕 · 범벅'], ['가격', '상담 시 확정']]
    }),
    'sea-crab-m': seaDetail({
      kicker: 'PREMIUM SEAFOOD · CRAB', pack: '업소용 · 박스', origin: '연평도',
      lead: '같은 연평도 원물의 수꽃게입니다. 살집이 크고 단단해 업소용 탕 · 찜에 실하게 올라갑니다.',
      rows: [['규격 · 포장', '업소용 · 박스'], ['원산지', '연평도 (서해 5도)'], ['상태', '급랭 냉동'], ['용도', '탕 · 찜 · 업소용'], ['가격', '상담 시 확정']]
    }),
    'sea-crab-gold': seaDetail({
      kicker: 'PREMIUM SEAFOOD · CRAB', pack: '원물 · 소분', origin: '제주 · 서해 금게',
      lead: '제주 · 서해 금게(황게)를 등딱지의 쓴맛을 걷어낸 몸통 반절로 손질했습니다. 간장게장 · 양념게장 전용 원물입니다.',
      rows: [['규격 · 포장', '원물 · 소분 · 박스'], ['원산지', '제주 · 서해 금게(황게)'], ['손질', '등딱지 제거 · 몸통 반절'], ['용도', '간장게장 · 양념게장 전용'], ['가격', '상담 시 확정']]
    }),
    'sea-gejang': seaDetail({
      kicker: 'PREMIUM SEAFOOD · GEJANG', pack: '소분 · 용기', origin: '제주 · 서해 금게',
      lead: '황게 몸통만 골라 간장에 숙성한 특제 간장게장입니다. 1인 3쪽 기준으로 소분해 용기에 담습니다.',
      rows: [['규격 · 포장', '소분 · 용기'], ['원물', '제주 · 서해 금게(황게)'], ['손질', '등딱지 제거 몸통'], ['용도', '식당 반찬 · 밑반찬 · 도소매'], ['가격', '상담 시 확정']]
    }),
    'sea-yangnyeom': seaDetail({
      kicker: 'PREMIUM SEAFOOD · GEJANG', pack: '소분 · 용기', origin: '제주 · 서해 금게',
      lead: '황게 몸통을 매운 양념에 버무린 특제 양념게장입니다. 밥반찬 · 술안주로 나가도록 소분해 용기에 담습니다.',
      rows: [['규격 · 포장', '소분 · 용기'], ['원물', '제주 · 서해 금게(황게)'], ['손질', '등딱지 제거 몸통'], ['용도', '밥반찬 · 술안주 · 도소매'], ['가격', '상담 시 확정']]
    }),

    /* ---------- 업소용 벌크 수산 ---------- */
    'bulk-agui-tail': seaDetail({
      kicker: 'BULK SEAFOOD · AGUI', pack: '냉동 · 박스', origin: '상담 시 확정',
      lead: '아귀 꼬리만 순살로 발라낸 냉동 제품입니다. 아구찜 · 아구수육 업소용으로 손질 시간을 줄여 줍니다.',
      rows: [['규격 · 포장', '냉동 · 박스'], ['부위', '아귀 꼬리 순살'], ['용도', '아구찜 · 아구수육'], ['보관', '냉동 보관'], ['가격', '상담 시 확정']]
    }),
    'bulk-agui': seaDetail({
      kicker: 'BULK SEAFOOD · AGUI', pack: '손질 상담 · 박스', origin: '상담 시 확정',
      lead: '통아귀를 업장 손질 방식에 맞춰 상담 후 공급합니다. 아구찜 · 아구수육 대량 조리에 맞춘 박스 단위입니다.',
      rows: [['규격 · 포장', '손질 상담 · 박스'], ['형태', '통아귀'], ['용도', '아구찜 · 아구수육'], ['보관', '냉동 보관'], ['가격', '상담 시 확정']]
    }),
    'bulk-myeongran': seaDetail({
      kicker: 'BULK SEAFOOD · PAN', pack: '냉동 · 7.5kg 팬', origin: '상담 시 확정',
      lead: '냉동 명란을 7.5kg 팬 단위로 공급합니다. 명란젓 · 알탕 · 무침 등 업소용 대량 조리에 맞춘 포장입니다.',
      rows: [['규격 · 포장', '냉동 · 7.5kg 팬'], ['형태', '명란'], ['용도', '명란젓 · 알탕 · 무침'], ['보관', '냉동 보관'], ['가격', '상담 시 확정']]
    }),
    'bulk-goniba': seaDetail({
      kicker: 'BULK SEAFOOD · PAN', pack: '냉동 · 7.5kg 팬', origin: '상담 시 확정',
      lead: '명태곤이(명태 정소)를 7.5kg 팬 단위로 공급합니다. 탕 · 전 · 무침 등 업소용에 맞춘 냉동 포장입니다.',
      rows: [['규격 · 포장', '냉동 · 7.5kg 팬'], ['형태', '명태곤이'], ['용도', '탕 · 전 · 무침'], ['보관', '냉동 보관'], ['가격', '상담 시 확정']]
    }),
    'bulk-shrimp': seaDetail({
      kicker: 'BULK SEAFOOD · SHRIMP', pack: '사이즈별 · 박스', origin: '페루',
      lead: '페루산 새우를 사이즈별로 공급합니다. 업장 메뉴에 맞는 사이즈를 골라 박스 단위로 받으실 수 있습니다.',
      rows: [['규격 · 포장', '사이즈별 · 박스'], ['원산지', '페루'], ['형태', '사이즈별 선택'], ['용도', '구이 · 튀김 · 찜'], ['가격', '상담 시 확정']]
    }),
    'bulk-hwangge': seaDetail({
      kicker: 'BULK SEAFOOD · CRAB', pack: '냉동 절단 · 박스', origin: '상담 시 확정',
      lead: '황게를 절단해 냉동한 업소용 제품입니다. 게장 · 탕 · 찜에 바로 쓰도록 절단 상태로 공급합니다.',
      rows: [['규격 · 포장', '냉동 절단 · 박스'], ['형태', '절단 황게'], ['용도', '게장 · 탕 · 찜'], ['보관', '냉동 보관'], ['가격', '상담 시 확정']]
    }),
    'bulk-tenpura': seaDetail({
      kicker: 'BULK SEAFOOD · FRY', pack: '튀김용 · 박스', origin: '상담 시 확정',
      lead: '튀김용 덴뿌라새우를 박스 단위로 공급합니다. 업소용 튀김 메뉴에 맞춰 사이즈와 수량을 상담합니다.',
      rows: [['규격 · 포장', '튀김용 · 박스'], ['형태', '덴뿌라새우'], ['용도', '튀김 · 세트 메뉴'], ['보관', '냉동 보관'], ['가격', '상담 시 확정']]
    }),

    /* ---------- 식자재 · 음료 · 소스 ---------- */
    'food-juice': seaDetail({
      kicker: 'FOOD · BEVERAGE', pack: '업소용 · 박스', origin: '상담 시 확정',
      lead: '느루 과일주스를 업소용 박스 단위로 공급합니다. 매장 음료 메뉴에 맞춰 수량과 종류를 상담합니다.',
      rows: [['규격 · 포장', '업소용 · 박스'], ['품목', '느루 과일주스'], ['용도', '카페 · 식당 음료'], ['보관', '상담 시 안내'], ['가격', '상담 시 확정']]
    }),
    'food-sauce': seaDetail({
      kicker: 'FOOD · SAUCE OEM', pack: '개 · 맞춤 OEM', origin: '상담 시 확정',
      lead: '업소용 특제 소스 60종을 매장 메뉴에 맞춰 OEM으로 만들어 드립니다. 레시피에 맞춘 맛 · 점도 · 포장 단위를 상담합니다.',
      rows: [['규격 · 포장', '개 · 맞춤 OEM'], ['품목', '업소용 특제 소스 60종'], ['용도', '식당 · 프랜차이즈 · 급식'], ['개발', '맛 · 점도 · 포장 맞춤'], ['가격', '상담 시 확정']]
    }),
    'fnb-meat-b2b': seaDetail({
      lead: '업소용 한우 · 돈육 · 수입육을 매장 스펙(정육·세절·포장)에 맞춰 B2B 직공급 단가로 상담합니다.',
      bullets: [
        '한우·국내산 돈육(삼겹·목살·앞다리·사태 등 업소 규격)',
        '수입산 소고기·돼지고기 박스 및 세절 가공육',
        '삼성웰스토리 풀필먼트 연계 전국 냉장·냉동 직배송'
      ]
    }),
    'fnb-agri-b2b': seaDetail({
      lead: '식당·프랜차이즈용 제철 채소, 양념류, 전처리 농산물을 산지 직배송 B2B 단가로 상담합니다.',
      bullets: [
        '양파·대파·마늘·배추·무 등 식당 기본 식자재 박스 단위 공급',
        '세척·절단 전처리 농산물 및 정기 발주 스케줄링 상담'
      ]
    }),
    'fnb-bakery-b2b': seaDetail({
      lead: '카페와 베이커리 매장을 위한 냉동생지, 구움과자, 디저트 완제품을 업소용 단가로 공급합니다.',
      bullets: [
        '크루아상·소금빵·스콘 등 오븐 굽기 전용 냉동생지 라인업',
        '매장 컨셉 맞춤 디저트·시그니처 베이커리 B2B/OEM 상담'
      ]
    }),
    'food-wfs': seaDetail({
      kicker: 'FOOD · FULFILLMENT', pack: '품목 단위', origin: '상담 시 확정',
      lead: '삼성웰스토리 2만 품목을 B2B 풀필먼트로 공급합니다. 자재 · 식자재를 한 창구에서 받아야 하는 매장과 프랜차이즈에 맞춥니다.',
      rows: [['규격 · 포장', '품목 단위'], ['범위', '삼성웰스토리 2만 품목'], ['방식', 'B2B 풀필먼트'], ['용도', '프랜차이즈 · 다점포 · 급식'], ['가격', '상담 시 확정']]
    })
  };

  function dtHead(s) {
    return (s.kicker ? '<p class="dt__kicker">' + s.kicker + '</p>' : '') +
      (s.title ? '<h2>' + s.title + '</h2>' : '');
  }

  function renderHook(h) {
    return '<section class="dt__hook">' +
      (h.kicker ? '<small>' + h.kicker + '</small>' : '') +
      (h.title ? '<h3>' + h.title + '</h3>' : '') +
      (h.point ? '<p class="dt__hookpt">' + h.point + '</p>' : '') +
      (h.text ? '<p class="dt__hooktx">' + h.text + '</p>' : '') +
      (h.items ? '<ul class="dt__hookls">' + h.items.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul>' : '') +
      '</section>';
  }

  function renderSection(s) {
    if (s.type === 'photo') {
      return '<section class="dt__sec dt__sec--photo"><figure class="dt__photo">' +
        '<img src="' + s.src + '" alt="' + (s.alt || '') + '" loading="lazy" decoding="async" />' +
        (s.caption ? '<figcaption>' + s.caption + '</figcaption>' : '') +
        '</figure></section>';
    }
    if (s.type === 'claim') {
      return '<section class="dt__sec dt__sec--claim"><div class="dt__claim">' +
        (s.label ? '<small>' + s.label + '</small>' : '') +
        (s.title ? '<p class="claim__h">' + s.title + '</p>' : '') +
        (s.text ? '<p class="claim__tx">' + s.text + '</p>' : '') +
        (s.punch ? '<p class="claim__punch">' + s.punch + '</p>' : '') +
        '</div></section>';
    }
    var h = '<section class="dt__sec">' + dtHead(s);
    if (s.type === 'timeline') {
      h += '<div class="tl">' + s.items.map(function (it) {
        return '<div class="tl__row"><div class="tl__t"><b>' + it.t + '</b><span>' + it.d + '</span></div>' +
          '<div class="tl__b"><h3>' + it.h + '</h3><p>' + it.b + '</p></div></div>';
      }).join('') + '</div>';
    } else if (s.type === 'days') {
      h += '<div class="days">' + s.items.map(function (it) {
        return '<div class="day"><p class="day__t">' + it.d + (it.tag ? ' <em>' + it.tag + '</em>' : '') + '</p>' +
          '<h3>' + it.h + '</h3><p>' + it.b + '</p><p class="day__v">' + it.v + '</p></div>';
      }).join('') + '</div>';
    } else if (s.type === 'list') {
      h += '<ul class="dt__list">' + s.items.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul>';
    } else if (s.type === 'spec') {
      h += '<dl class="spec">' + s.rows.map(function (r) {
        return '<div class="spec__row"><dt>' + r[0] + '</dt><dd>' + r[1] + '</dd></div>';
      }).join('') + '</dl>';
    } else if (s.type === 'callout') {
      h += '<div class="dt__callout">' + (s.label ? '<small>' + s.label + '</small>' : '') +
        '<strong>' + s.strong + '</strong>' + (s.text ? '<p>' + s.text + '</p>' : '') + '</div>';
    } else if (s.type === 'claim') {
      /* claim은 renderSection 상단에서 별도 처리 */
    } else if (s.type === 'images') {
      h += '<div class="dt__imgs">' + s.items.map(function (im) {
        return '<a class="dt__img" href="' + im.src + '" target="_blank" rel="noopener" aria-label="' + im.alt + ' 크게 보기">' +
          '<img src="' + im.src + '" width="' + im.w + '" height="' + im.h + '" alt="' + im.alt + '" decoding="async" /></a>';
      }).join('') + '</div>';
      if (s.note) h += '<p class="dt__note">' + s.note + '</p>';
    } else if (s.type === 'passlist') {
      h += '<div class="plist">' + s.items.map(function (it) {
        return '<div class="plist__row"><div><b>' + it.n + '. ' + it.name + '</b><small>' + it.desc + '</small></div><span>' + (it.price === '0' ? '무료' : it.price + '원') + '</span></div>';
      }).join('');
      if (s.sum) h += '<div class="plist__row is-sum"><div><b>' + s.sum.name + '</b></div><span>' + s.sum.price + '원</span></div>';
      if (s.total) h += '<div class="plist__row is-total"><div><b>' + s.total.name + '</b></div><span>' + s.total.price + '원</span></div>';
      h += '</div>';
    }
    return h + '</section>';
  }

  function buildDetail(c) {
    var d = DETAIL[c.id] || { lead: '자세한 내용은 aste3388@gmail.com로 문의해 주세요.', sections: [] };
    var cardEl = $('.card[data-id="' + c.id + '"]');
    var specEl = cardEl ? $('.card__spec', cardEl) : null;

    $('#dtCat').textContent = c.catLabel;
    $('#dtCrumb').textContent = c.catLabel;
    $('#dtName').textContent = c.name;
    $('#dtSpec').textContent = specEl ? specEl.textContent : '';

    var pr = $('#dtPrice');
    if (c.mode === 'inquiry') {
      pr.innerHTML = '<em class="dt__ask">가격은 상담 시 확정</em>';
    } else if (!c.price) {
      pr.innerHTML = '무료' + (c.unit ? '<em>/ ' + c.unit + '</em>' : '');
    } else {
      pr.innerHTML = won(c.price) + '<span>원</span>' + (c.unit ? '<em>/ ' + c.unit + '</em>' : '');
    }

    var thumb = cardEl ? $('.card__media', cardEl) : null;
    $('#dtThumb').innerHTML = thumb ? thumb.innerHTML : '';
    var timg = $('#dtThumb img');
    if (timg) { timg.removeAttribute('loading'); }

    var chips = $('#dtChips');
    chips.innerHTML = (d.chips || []).map(function (x) {
      return '<li><small>' + x.k + '</small><b>' + x.v + '</b></li>';
    }).join('');
    chips.hidden = !(d.chips && d.chips.length);

    $('#dtBody').innerHTML = (d.hook ? renderHook(d.hook) : '') +
      (d.lead ? '<section class="dt__sec dt__sec--lead"><p class="dt__lead">' + d.lead + '</p></section>' : '') +
      (d.sections || []).map(renderSection).join('');

    renderFoot(c);
  }

  function renderFoot(c) {
    if (!dtFoot) return;
    if (c.mode === 'inquiry') {
      dtFoot.innerHTML = '<div class="dt__ftin">' +
        '<a class="btn btn--line" href="tel:">aste3388@gmail.com 이메일 문의</a>' +
        '<button class="btn btn--wine" type="button" data-dt-inq>견적 · 입고 문의</button></div>';
    } else {
      dtFoot.innerHTML = '<div class="dt__ftin">' +
        '<button class="btn btn--line" type="button" data-dt-add>' + (c.price ? '장바구니 담기' : '무료로 담기') + '</button>' +
        '<button class="btn btn--green" type="button" data-dt-buy>바로 주문하기</button></div>';
    }
  }

  function dtHashId() {
    var m = /^#item-(.+)$/.exec(location.hash || '');
    return m ? decodeURIComponent(m[1]) : null;
  }

  function openDetail(id, push) {
    var c = CARDS[id];
    if (!c || !dtEl) return;
    dtCur = c;
    buildDetail(c);
    dtEl.classList.add('is-on');
    dtEl.setAttribute('aria-hidden', 'false');
    doc.body.classList.add('is-lock');
    if (dtScroll) dtScroll.scrollTop = 0;
    if (push && dtHashId() !== id) {
      try { history.pushState({ item: id }, '', '#item-' + id); dtPushed = true; } catch (e) {}
    }
    setTimeout(function () { if (dtEl) dtEl.focus({ preventScroll: true }); }, 30);
  }

  function closeDetail(opt) {
    opt = opt || {};
    if (!dtEl || !dtEl.classList.contains('is-on')) return;
    var closedId = dtCur ? dtCur.id : null;
    dtEl.classList.remove('is-on');
    dtEl.setAttribute('aria-hidden', 'true');
    dtCur = null;
    var keepLock = $('#drawer').classList.contains('is-on') || $('#inqModal').classList.contains('is-on');
    if (!keepLock) doc.body.classList.remove('is-lock');

    if (opt.strip) {
      dtPushed = false;
      try {
        history.replaceState(null, '', location.pathname + location.search + (curTab !== 'all' ? '#cat-' + curTab : ''));
      } catch (e) {}
    } else if (!opt.fromHistory && dtPushed) {
      dtPushed = false;
      history.back();
    } else {
      dtPushed = false;
      if (closedId && dtHashId() === closedId) {
        try {
          history.replaceState(null, '', location.pathname + location.search + (curTab !== 'all' ? '#cat-' + curTab : ''));
        } catch (e) {}
      }
    }
  }

  function goOrder() {
    var target = $('#order');
    if (!target) return;
    var y = target.getBoundingClientRect().top + window.scrollY - 80;
    try { window.scrollTo({ top: y < 0 ? 0 : y, behavior: 'instant' }); }
    catch (e) { window.scrollTo(0, y < 0 ? 0 : y); }
    setTimeout(function () { var f = $('#o-name'); if (f) f.focus({ preventScroll: true }); }, 60);
  }

  var dtBackBtn = $('#dtBack');
  if (dtBackBtn) dtBackBtn.addEventListener('click', function () { closeDetail(); });
  var dtCartBtn = $('#dtCart');
  if (dtCartBtn) dtCartBtn.addEventListener('click', openDrawer);

  if (dtFoot) {
    dtFoot.addEventListener('click', function (ev) {
      if (!dtCur) return;
      var id = dtCur.id;
      if (ev.target.closest('[data-dt-add]')) { add(id, 1); return; }
      if (ev.target.closest('[data-dt-buy]')) {
        addItem(id, 1);
        closeDetail({ strip: true });
        setTimeout(goOrder, 40);
        toast('장바구니에 담았습니다. 주문서를 작성해 주세요.');
        return;
      }
      if (ev.target.closest('[data-dt-inq]')) { openInquiry(CARDS[id]); return; }
    });
  }

  window.addEventListener('popstate', function () {
    var id = dtHashId();
    if (id && CARDS[id]) openDetail(id, false);
    else closeDetail({ fromHistory: true });
  });

  (function initDetail() {
    var id = dtHashId();
    if (id && CARDS[id]) openDetail(id, false);
  })();

  /* ---------- 자사몰 자체 톡 위젯 ---------- */
  var talkFab = $('#talkFab');
  var talkBox = $('#talkBox');
  var talkClose = $('#talkClose');
  var talkLog = $('#talkLog');
  var talkForm = $('#talkForm');
  var tName = $('#t-name');
  var tContact = $('#t-contact');
  var tMsg = $('#t-msg');

  function toggleTalk(open) {
    if (!talkBox) return;
    var next = (typeof open === 'boolean') ? open : talkBox.hidden;
    talkBox.hidden = !next;
    if (talkFab) talkFab.setAttribute('aria-expanded', next ? 'true' : 'false');
    if (next && tMsg) setTimeout(function () { tMsg.focus(); }, 120);
  }
  if (talkFab) talkFab.addEventListener('click', function () { toggleTalk(); });
  if (talkClose) talkClose.addEventListener('click', function () { toggleTalk(false); });
  $$('[data-open-talk]').forEach(function (b) {
    b.addEventListener('click', function () { toggleTalk(true); });
  });
  $$('.tchip').forEach(function (ch) {
    ch.addEventListener('click', function () {
      if (!tMsg) return;
      tMsg.value = ch.getAttribute('data-tchip') || '';
      tMsg.focus();
    });
  });

  function appendTalk(who, htmlBody, meta) {
    if (!talkLog) return;
    var w = doc.createElement('div');
    w.className = 'tmsg tmsg--' + who;
    var b = doc.createElement('div');
    b.className = 'tmsg__bub';
    b.innerHTML = htmlBody;
    w.appendChild(b);
    if (meta) {
      var m = doc.createElement('span');
      m.className = 'tmsg__meta';
      m.textContent = meta;
      w.appendChild(m);
    }
    talkLog.appendChild(w);
    talkLog.scrollTop = talkLog.scrollHeight;
  }

  if (talkForm) {
    talkForm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var nm = (tName && tName.value || '').trim();
      var ct = (tContact && tContact.value || '').trim();
      var tx = (tMsg && tMsg.value || '').trim();
      if (!nm || !ct || !tx) { toast('성함, 연락처, 문의 내용을 모두 입력해 주세요.'); return; }
      var code = orderNo('TK');
      appendTalk('user', tx.replace(/</g, '&lt;').replace(/\n/g, '<br>'), nm + ' · ' + ct);
      if (tMsg) tMsg.value = '';

      try {
        var fd = new FormData();
        fd.append(E.no, code);
        fd.append(E.items, '[자사몰 톡 문의]');
        fd.append(E.total, '0원 (톡 상담)');
        fd.append(E.name, nm);
        fd.append(E.tel, ct);
        fd.append(E.payer, nm);
        fd.append(E.tax, '발행 불필요');
        fd.append(E.memo, tx);
        fd.append(E.when, nowKR());
        fd.append(E.agree, '동의합니다');
        fetch(FORM_ACTION, { method: 'POST', mode: 'no-cors', body: fd });
      } catch (e) {}

      setTimeout(function () {
        appendTalk('bot', '문의가 정상 접수되었습니다 (접수번호 <b>' + code + '</b>). 남겨 주신 연락처로 확인 후 빠르게 회신드리겠습니다.', '방금 접수됨');
      }, 260);
    });
  }



  /* ---------- 로그인 선택 모달 & 주문서 고도화 ---------- */
  var authOpen = $('#authOpen');
  var authBg = $('#authBg');
  var authModal = $('#authModal');
  var authClose = $('#authClose');
  var btnGoogleLogin = $('#btnGoogleLogin');
  var btnGuestOrder = $('#btnGuestOrder');
  var ordSwitchAuth = $('#ordSwitchAuth');
  var cashBox = $('#cashBox');
  var oBizFile = $('#o-bizfile');
  var bizfileName = $('#bizfileName');
  var GUEST_KEY = 'asung_guest_profile_v1';

  function isTaxFree(item) {
    return item && (item.sub === '수산물' || item.sub === '축산물' || item.sub === '농산물');
  }

  function renderOrderSplit() {
    var box = $('#ordTaxSplit');
    if (!box) return;
    var taxSum = 0, freeSum = 0, quoteCnt = 0;
    state.cart.forEach(function (c) {
      var it = CARDS[c.id];
      if (!it) return;
      if (it.price === null) { quoteCnt += c.qty; return; }
      if (isTaxFree(it)) freeSum += it.price * c.qty;
      else taxSum += it.price * c.qty;
    });
    var rows = [];
    if (taxSum > 0) rows.push('<div class="ord-split__row"><span>입금 계좌 (유한회사 아성투에버 · NH농협 355-0053-2515-23)</span><strong>' + won(taxSum) + '</strong></div>');
    if (freeSum > 0) rows.push('<div class="ord-split__row"><span>입금 계좌 (아성투에버 무역 · 신협 132-100-980257)</span><strong>' + won(freeSum) + '</strong></div>');
    if (quoteCnt > 0) rows.push('<div class="ord-split__row"><span>견적/상담 포함 품목</span><strong>' + quoteCnt + '건 (별도 단가 안내)</strong></div>');
    if (!rows.length) rows.push('<div class="ord-split__row"><span>장바구니 품목 기준 과세/면세가 자동 구분됩니다.</span></div>');
    box.innerHTML = rows.join('');
  }

  function loadGuestProfile() {
    try {
      var raw = localStorage.getItem(GUEST_KEY);
      if (!raw) return;
      var p = JSON.parse(raw);
      if (p.name && $('#o-name')) $('#o-name').value = p.name;
      if (p.tel && $('#o-tel')) $('#o-tel').value = p.tel;
      if (p.addr && $('#o-addr')) $('#o-addr').value = p.addr;
      if (p.payer && $('#o-payer')) $('#o-payer').value = p.payer;
      if (p.bizno && $('#o-bizno')) $('#o-bizno').value = p.bizno;
      if (p.taxmail && $('#o-taxmail')) $('#o-taxmail').value = p.taxmail;
    } catch (e) {}
  }

  function openAuthModal() {
    if (authBg) authBg.hidden = false;
    if (authModal) authModal.hidden = false;
  }
  function closeAuthModal() {
    if (authBg) authBg.hidden = true;
    if (authModal) authModal.hidden = true;
  }

  if (authOpen) authOpen.addEventListener('click', openAuthModal);
  if (authBg) authBg.addEventListener('click', closeAuthModal);
  if (authClose) authClose.addEventListener('click', closeAuthModal);
  if (ordSwitchAuth) ordSwitchAuth.addEventListener('click', openAuthModal);
  if (btnGuestOrder) btnGuestOrder.addEventListener('click', function () {
    closeAuthModal();
    if (state.cart.length) openOrder();
    else toast('게스트 주문 모드입니다. 상품을 담아 바로 주문해 보세요.');
  });
  if (btnGoogleLogin) btnGoogleLogin.addEventListener('click', function () {
    toast('Google 로그인 연동 준비 중입니다! (OAuth 클라이언트 ID 연결 후 활성화)');
  });

  if (oBizFile) {
    oBizFile.addEventListener('change', function () {
      var f = oBizFile.files && oBizFile.files[0];
      if (bizfileName) bizfileName.textContent = f ? ('선택된 파일: ' + f.name) : '신규 거래처는 사업자등록증 사본을 꼭 첨부해 주세요.';
    });
  }

  $$('input[name="o-tax"]').forEach(function (r) {
    r.addEventListener('change', function () {
      var v = r.value;
      if (taxBox) taxBox.hidden = (v !== '발행 필요');
      if (cashBox) cashBox.hidden = (v !== '현금영수증');
    });
  });


  $$('input[name="o-cashapply"]').forEach(function (r) {
    r.addEventListener('change', function () {
      var d = $('#cashDetail');
      if (d) d.hidden = (r.value !== '발행');
    });
  });
  $$('input[name="o-cashtype"]').forEach(function (r) {
    r.addEventListener('change', function () {
      var lb = $('#cashNoLabel');
      var inp = $('#o-cashno');
      if (!lb || !inp) return;
      if (r.value === '주민등록번호') {
        lb.innerHTML = '주민등록번호 입력 <span class="req">*</span>';
        inp.placeholder = '000000-0000000';
      } else {
        lb.innerHTML = '휴대폰 번호 입력 <span class="req">*</span>';
        inp.placeholder = '010-0000-0000';
      }
    });
  });

  var chkBtn = $('#cartCheckout');
  if (chkBtn) {
    chkBtn.addEventListener('click', function () {
      setTimeout(function () {
        renderOrderSplit();
        syncRightBankBox();
        syncShippingAndPack();
        loadGuestProfile();
      }, 30);
    });
  }




  var iceQty = 2;
  function getBoxFeeByKg(kg) {
    if (kg <= 3) return 600;
    if (kg <= 5) return 880;
    if (kg <= 10) return 1760;
    if (kg <= 15) return 2035;
    return 3300;
  }
  function parseItemKg(item) {
    if (!item || !item.spec) return 10;
    var m = String(item.spec).match(/(\d+(?:\.\d+)?)\s*kg/i);
    return m ? parseFloat(m[1]) : 10;
  }
  function syncIcePackUI() {
    var boxSum = 0;
    var maxKg = 0;
    state.cart.forEach(function (c) {
      var it = CARDS[c.id];
      if (!it || it.cat !== 'fnb') return;
      var kg = parseItemKg(it);
      if (kg > maxKg) maxKg = kg;
      boxSum += getBoxFeeByKg(kg) * c.qty;
    });
    if ($('#iceboxFee')) $('#iceboxFee').textContent = '+' + won(boxSum);
    if ($('#iceQtyVal')) $('#iceQtyVal').textContent = iceQty + '개';
    if ($('#iceQtyFee')) $('#iceQtyFee').textContent = '(+' + won(iceQty * 100) + ')';
    var rec = $('#iceRecommend');
    if (rec && maxKg > 0) {
      var sCnt = maxKg <= 2 ? 5 : (maxKg <= 5 ? 8 : 10);
      var wCnt = maxKg <= 2 ? 2 : (maxKg <= 5 ? 4 : 5);
      rec.textContent = '권장 수량 (' + maxKg + 'kg 박스 기준): 여름 ' + sCnt + '개(' + won(sCnt * 100) + ') / 겨울 ' + wCnt + '개(' + won(wCnt * 100) + ') · 냉동 수산물 필수 적용';
    }
  }
  if ($('#iceMinus')) $('#iceMinus').addEventListener('click', function () { if (iceQty > 1) { iceQty--; syncIcePackUI(); } });
  if ($('#icePlus')) $('#icePlus').addEventListener('click', function () { iceQty++; syncIcePackUI(); });


  function getShipFeeByKg(kg) {
    if (kg < 3) return 2100;
    if (kg <= 7) return 2350;
    if (kg <= 10) return 2650;
    if (kg <= 15) return 4100;
    return 4400;
  }
  function updateOrderSummaryTotals() {
    var boxSum = 0, iceSum = 0, shipSum = 0, prodSum = 0;
    state.cart.forEach(function (c) {
      var it = CARDS[c.id];
      if (!it) return;
      if (it.price !== null) prodSum += it.price * c.qty;
      if (it.cat === 'fnb') {
        var kg = parseItemKg(it);
        if (isColdFood(it)) {
          var iceCnt = kg <= 2 ? 2 : (kg <= 5 ? 4 : 5);
          boxSum += getBoxFeeByKg(kg) * c.qty;
          iceSum += (iceCnt * 100) * c.qty;
        }
        shipSum += getShipFeeByKg(kg) * c.qty;
      }
    });
    var packTotal = boxSum + iceSum + shipSum;
    var grandTotal = prodSum + packTotal;
    if ($('#feeBox')) $('#feeBox').textContent = '+' + won(boxSum);
    if ($('#feeIce')) $('#feeIce').textContent = '+' + won(iceSum);
    if ($('#feeShip')) $('#feeShip').textContent = '+' + won(shipSum);
    if ($('#feePackTotal')) $('#feePackTotal').textContent = '+' + won(packTotal);
    var sumEl = document.querySelector('#orderTotal, .sum__total strong, .order__sum strong');
    if (sumEl && prodSum > 0) sumEl.textContent = won(grandTotal);
  }


  function isColdFood(item) {
    if (!item || item.cat !== 'fnb') return false;
    // 소스류·카페(원두/시럽 등 상온)는 상온 배송(택배비만), 수산·축산·농산·밀키트·베이커리는 냉동/보냉
    return item.sub !== '소스류' && item.sub !== '카페';
  }

  function syncShippingAndPack() {
    var hasFood = state.cart.some(function (c) {
      var it = CARDS[c.id];
      return it && it.cat === 'fnb';
    });
    var hasCold = state.cart.some(function (c) {
      var it = CARDS[c.id];
      return isColdFood(it);
    });
    var addrWrap = $('#addrWrap');
    var packBox = $('#packBox');
    if (addrWrap) addrWrap.hidden = !hasFood;
    if (packBox) packBox.hidden = !hasCold;
    if (hasFood) { syncIcePackUI(); updateOrderSummaryTotals(); }
  }

  function syncRightBankBox() {
    var box = document.querySelector('.bankbox');
    if (!box) return;
    var hasTax = false, hasFree = false;
    state.cart.forEach(function (c) {
      var it = CARDS[c.id];
      if (!it) return;
      if (isTaxFree(it)) hasFree = true;
      else hasTax = true;
    });
    var accEl = box.querySelector('strong');
    var ownEl = box.querySelector('span, p');
    if (hasFree && !hasTax) {
      if (accEl) accEl.textContent = '신협 132-100-980257';
      if (ownEl) ownEl.textContent = '예금주 한성욱 (아성투에버 무역 · 면세)';
    } else if (hasTax && hasFree) {
      if (accEl) accEl.textContent = 'NH농협 355-0053-2515-23 / 신협 132-100-980257';
      if (ownEl) ownEl.textContent = '과세: 유한회사 아성투에버 / 면세: 아성투에버 무역';
    } else {
      if (accEl) accEl.textContent = 'NH농협 355-0053-2515-23';
      if (ownEl) ownEl.textContent = '예금주 유한회사 아성투에버 (과세)';
    }
  }

  var origOpenOrder = (typeof openOrder === 'function') ? openOrder : null;
  var ordFormEl = $('#orderForm');
  if (ordFormEl) {
    ordFormEl.addEventListener('submit', function () {
      try {
        var saveChk = $('#o-save-guest');
        if (saveChk && saveChk.checked) {
          localStorage.setItem(GUEST_KEY, JSON.stringify({
            name: ($('#o-name') && $('#o-name').value || '').trim(),
            tel: ($('#o-tel') && $('#o-tel').value || '').trim(),
            addr: ($('#o-addr') && $('#o-addr').value || '').trim(),
            payer: ($('#o-payer') && $('#o-payer').value || '').trim(),
            bizno: ($('#o-bizno') && $('#o-bizno').value || '').trim(),
            taxmail: ($('#o-taxmail') && $('#o-taxmail').value || '').trim()
          }));
        }
      } catch (e) {}
    });
  }


  var btnFindAddr = $('#btnFindAddr');
  if (btnFindAddr) {
    btnFindAddr.addEventListener('click', function () {
      if (window.daum && window.daum.Postcode) {
        new window.daum.Postcode({
          oncomplete: function (data) {
            if ($('#o-zip')) $('#o-zip').value = data.zonecode || '';
            if ($('#o-addr')) $('#o-addr').value = data.roadAddress || data.jibunAddress || '';
            if ($('#o-addr2')) $('#o-addr2').focus();
          }
        }).open();
      } else {
        toast('주소 검색 모듈을 불러오는 중입니다. 잠시 후 다시 눌러 주세요.');
      }
    });
  }


  /* ---------- 모바일 대분류 클릭 시 소분류 펼침 ---------- */
  var mobSubWrap = $('#mobSubWrap');
  $$('.mnav__grid .mchip').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var grp = btn.getAttribute('data-mgroup');
      if (!mobSubWrap) return;
      if (!grp) {
        mobSubWrap.hidden = true;
        $$('.msub__group').forEach(function (g) { g.hidden = true; });
        return;
      }
      var target = mobSubWrap.querySelector('[data-msub="' + grp + '"]');
      var wasOpen = target && !target.hidden && !mobSubWrap.hidden;
      $$('.msub__group').forEach(function (g) { g.hidden = true; });
      if (wasOpen) {
        mobSubWrap.hidden = true;
      } else if (target) {
        mobSubWrap.hidden = false;
        target.hidden = false;
      }
    });
  });
  $$('.msub__btn').forEach(function (subBtn) {
    subBtn.addEventListener('click', function () {
      $$('.msub__btn').forEach(function (b) { b.classList.remove('is-on'); });
      subBtn.classList.add('is-on');
      var nav = subBtn.getAttribute('data-nav');
      if (nav && nav.indexOf('item:') === 0) {
        var itemId = nav.slice(5);
        if (typeof openDetail === 'function') openDetail(itemId);
        else location.hash = '#item-' + itemId;
      } else if (typeof navigate === 'function' && nav) {
        navigate(nav);
      }
    });
  });



  /* ---------- KR / EN 다국어 전환 ---------- */
  var curLang = 'ko';
  var langBtn = $('#langToggle');
  var KO_EN_MAP = {
    '공지사항': 'Notices',
    '기업 소개': 'About',
    '아카데미': 'Academy',
    '종합식자재': 'F&B Supply',
    '종합식자재 전체': 'All F&B',
    '농산품': 'Produce',
    '수산품': 'Seafood',
    '축산품': 'Livestock',
    '공산품': 'Industrial',
    '가공식품': 'Processed',
    '잡화': 'General',
    '👤 로그인': '👤 Sign In',
    '담기': 'Add',
    '문의': 'Inquire',
    '원데이 클래스': 'One-Day Class',
    '정규 아카데미 (4일 코스)': 'Regular Academy (4-Day)',
    '10대 마스터 비즈 패스 올인원': '10 Master Biz Pass All-in-One',
    '연평도 급랭 암꽃게': 'Yeonpyeong Frozen Female Crab',
    '연평도 급랭 수꽃게': 'Yeonpyeong Frozen Male Crab',
    '제주 황금꽃게': 'Jeju Golden Crab',
    '아귀꼬리 순살': 'Boneless Monkfish Tail',
    '통아귀': 'Whole Monkfish',
    '특제 간장게장': 'Soy Sauce Marinated Crab',
    '특제 양념게장': 'Spicy Marinated Crab',
    '주문서 제출 · 입금 안내 받기': 'Submit Order · Get Bank Info',
    '싯가 · B2B 문의': 'Market Price · B2B',
    '단가 협의': 'Quote Inquiry',
    '최저가 견적': 'Best B2B Quote'
  };
  var EN_KO_MAP = {};
  Object.keys(KO_EN_MAP).forEach(function (k) { EN_KO_MAP[KO_EN_MAP[k]] = k; });

  function applyLanguage(lang) {
    curLang = lang;
    if (langBtn) {
      langBtn.textContent = lang === 'en' ? 'KR' : 'EN';
      langBtn.classList.toggle('is-en', lang === 'en');
    }
    var bTitle = $('.mbanner__title');
    var bSub = $('.mbanner__sub');
    if (bTitle) {
      bTitle.innerHTML = lang === 'en'
        ? 'No More Struggling Alone,<br>Growing Together Tomorrow'
        : '혼자 버티던 장사는 이제 그만,<br>함께 여는 내일로';
    }
    if (bSub) {
      bSub.textContent = lang === 'en'
        ? 'Marketing Academy · AI Automation · Direct Wholesale F&B'
        : '마케팅 교육 · AI 자동화 · 식자재 최저가 직공급';
    }
    var dict = lang === 'en' ? KO_EN_MAP : EN_KO_MAP;
    $$('.mchip, .msub__btn, .authbtn, .card__name, .card__foot .btn, .price--ask strong, #orderForm button[type="submit"]').forEach(function (el) {
      // preserve arrow span inside mchip
      var arr = el.querySelector('.mchip__arr');
      var raw = arr ? el.childNodes[0].textContent.trim() : el.textContent.trim();
      if (dict[raw]) {
        if (arr) el.childNodes[0].textContent = dict[raw] + ' ';
        else el.textContent = dict[raw];
      }
    });
    var vTitle = $('#crumbTitle');
    if (vTitle && dict[vTitle.textContent.trim()]) vTitle.textContent = dict[vTitle.textContent.trim()];
    var talkBtn = $('#talkFab');
    if (talkBtn) talkBtn.innerHTML = lang === 'en' ? '💬 Live Chat' : '💬 톡 문의';
  }

  if (langBtn) {
    langBtn.addEventListener('click', function () {
      applyLanguage(curLang === 'ko' ? 'en' : 'ko');
    });
  }

  /* ---------- 초기 렌더 ---------- */
  renderCart();
})();
