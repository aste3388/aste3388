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
    doc.body.classList.remove('is-lock');
  }

  /* ---------- 담기 / 수량 ---------- */
  function add(id, qty) {
    var c = CARDS[id];
    if (!c) return;
    var found = null;
    cart.forEach(function (it) { if (it.id === id) found = it; });
    if (found) found.qty = Math.min(99, found.qty + (qty || 1));
    else cart.push({ id: id, qty: qty || 1 });
    save(); renderCart(); openDrawer();
    toast(c.name + ' 을(를) 담았습니다.');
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
    if (!cart.length) {
      var cat = $('#catalog');
      if (cat) window.scrollTo({ top: cat.getBoundingClientRect().top + window.scrollY - 70, behavior: reduce ? 'auto' : 'smooth' });
      return;
    }
    openDrawer();
  });

  /* ---------- 계좌 복사 ---------- */
  $$('.js-copy-acct').forEach(function (b) {
    b.addEventListener('click', function () { copy(ACCOUNT.no, ACCOUNT.bank + ' ' + ACCOUNT.no + ' 계좌번호를 복사했습니다.'); });
  });

  /* ---------- 카테고리 탭 ---------- */
  var tabs = $$('.tab');
  var catdesc = $('#catdesc');

  /* 카테고리별 실제 상품 수로 탭 숫자 갱신 */
  (function () {
    var cnt = { all: 0 };
    $$('.card[data-id]').forEach(function (el) {
      var c = el.getAttribute('data-cat');
      cnt.all++;
      cnt[c] = (cnt[c] || 0) + 1;
    });
    tabs.forEach(function (t) {
      var k = t.getAttribute('data-tab');
      var em = $('em', t);
      if (em && cnt[k] != null) em.textContent = cnt[k];
    });
  })();

  function applyTab(key, push) {
    tabs.forEach(function (t) {
      var on = t.getAttribute('data-tab') === key;
      t.classList.toggle('is-on', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    var shown = 0;
    $$('.card').forEach(function (el) {
      var on = key === 'all' || el.getAttribute('data-cat') === key;
      el.hidden = !on;
      if (on) { shown++; el.classList.add('in'); }
    });
    if (catdesc) {
      var d = catdesc.querySelector('[data-desc]');
      if (d) {
        var src = key === 'all' ? catdesc.getAttribute('data-all') : (catdesc.getAttribute('data-' + key) || '');
        d.innerHTML = src;
      }
    }
    var cnt = $('#catCount');
    if (cnt) cnt.textContent = shown;
    if (push && history.replaceState) {
      history.replaceState(null, '', key === 'all' ? location.pathname + location.search : '#cat-' + key);
    }
  }
  tabs.forEach(function (t) {
    t.addEventListener('click', function () {
      applyTab(t.getAttribute('data-tab'), true);
      var cat = $('#catalog');
      if (cat) {
        var y = cat.getBoundingClientRect().top + window.scrollY - 150;
        if (window.scrollY > y) window.scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' });
      }
    });
  });
  var initial = 'all';
  if (location.hash.indexOf('#cat-') === 0) initial = location.hash.replace('#cat-', '');
  if (!$$('.tab').some(function (t) { return t.getAttribute('data-tab') === initial; })) initial = 'all';
  applyTab(initial, false);

  /* 카테고리 링크(헤더·모바일 메뉴·배너) → 탭 전환 */
  function gotoCat(key) {
    if (!$('.tab[data-tab="' + key + '"]')) return false;
    applyTab(key, true);
    var cat = $('#catalog');
    if (cat) {
      var y = cat.getBoundingClientRect().top + window.scrollY - 120;
      window.scrollTo({ top: y < 0 ? 0 : y, behavior: reduce ? 'auto' : 'smooth' });
    }
    return true;
  }
  doc.addEventListener('click', function (ev) {
    var a = ev.target.closest('a[data-goto], a[href^="#cat-"]');
    if (!a) return;
    var key = a.getAttribute('data-goto') || a.getAttribute('href').replace('#cat-', '');
    if (gotoCat(key)) {
      ev.preventDefault();
      if (mnav) { mnav.classList.remove('is-open'); }
      if (burger) burger.setAttribute('aria-expanded', 'false');
    }
  });
  window.addEventListener('hashchange', function () {
    if (location.hash.indexOf('#cat-') === 0) applyTab(location.hash.replace('#cat-', ''), false);
  });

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
        fail('접수 전송이 막혔습니다. 잠시 후 다시 시도하시거나 010-2829-2837로 전화 주시면 바로 접수해 드리겠습니다.');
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
    doc.body.classList.remove('is-lock');
  }
  $$('[data-inq-close]').forEach(function (b) { b.addEventListener('click', closeModal); });
  doc.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { closeModal(); closeDrawer(); }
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
        err.textContent = '전송이 막혔습니다. 010-2829-2837로 전화 주시면 바로 안내드리겠습니다.';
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

  /* ---------- 초기 렌더 ---------- */
  renderCart();
})();
