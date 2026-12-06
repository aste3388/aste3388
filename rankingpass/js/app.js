/* ============================================================
   랭킹패스 — 화면 렌더 & 동작
   ============================================================ */
(function () {
  'use strict';
  const RP = window.RP;
  const KEY = 'rankingpass.v1';
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  /* ---------- 상태 ---------- */
  function loadState() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && p.v === 1 && Array.isArray(p.stores) && p.stores.length) {
          p.ui = p.ui || {};
          if (!p.ui.calMonth) p.ui.calMonth = monthKey(new Date());
          if (!p.ui.mstMonth) p.ui.mstMonth = monthKey(new Date());
          return p;
        }
      }
    } catch (e) { /* 저장소를 읽을 수 없으면 새로 만든다 */ }
    const seed = RP.buildSeed();
    seed.ui.calMonth = monthKey(new Date());
    seed.ui.mstMonth = monthKey(new Date());
    try { localStorage.setItem(KEY, JSON.stringify(seed)); } catch (e) {}
    return seed;
  }
  let S = loadState();
  let installPrompt = null;
  let currentModal = null;

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); }
    catch (e) { toast('저장 공간이 부족해 일부 내용이 유지되지 않을 수 있습니다.', 'wine'); }
  }

  /* ---------- 날짜 · 숫자 ---------- */
  const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
  function pad2(n) { return String(n).padStart(2, '0'); }
  function todayStr() {
    const d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function monthKey(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1); }
  function parseDate(s) {
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  function md(s) { return s ? s.slice(5).replace('-', '-') : '-'; }
  function dateKo(s) { const d = parseDate(s); return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEK[d.getDay()]})`; }
  function todayKo() { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} (${WEEK[d.getDay()]})`; }
  function money(n) { return Number(n).toLocaleString('ko-KR'); }
  function manwon(n) {
    if (n >= 100000000) return (n / 100000000).toFixed(2).replace(/\.?0+$/, '') + '억원';
    if (n >= 10000) return Math.round(n / 10000).toLocaleString('ko-KR') + '만원';
    return money(n) + '원';
  }
  function ddayOf(store) {
    const t = new Date();
    const today = new Date(t.getFullYear(), t.getMonth(), t.getDate());
    const due = new Date(today.getFullYear(), today.getMonth(), store.payDay);
    return Math.round((due - today) / 86400000);
  }
  function payStatus(store) {
    const d = ddayOf(store);
    if (store.paid) return { key: 'paid', group: 'normal', label: '정상 거래', d };
    if (d > 3) return { key: 'plan', group: 'normal', label: `결제 예정 D-${d}`, d };
    if (d >= 1) return { key: 'due', group: 'due', label: `D-${d} 임박`, d };
    if (d === 0) return { key: 'unpaid', group: 'unpaid', label: '미결제(결제일)', d };
    return { key: 'unpaid', group: 'unpaid', label: '미결제', d };
  }
  function isLocked(store) {
    const st = payStatus(store);
    return !store.paid && st.d < 0;
  }

  /* ---------- 공통 헬퍼 ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function stars(n) {
    return `<span class="stars">${'★'.repeat(Math.max(0, Math.round(n / 2)))}${'☆'.repeat(5 - Math.max(0, Math.round(n / 2)))}</span>`;
  }
  function channelChip(ch) {
    const c = RP.CHANNEL[ch];
    return `<span class="ch-chip ch-chip--${c.cls}">${c.short}</span>`;
  }
  function accountUrl(ch, account) {
    const a = account.replace(/^@/, '');
    if (ch === 'blog') return 'https://blog.naver.com/' + a;
    if (ch === 'insta') return 'https://instagram.com/' + a;
    return 'https://reviewnote.com/search?q=' + encodeURIComponent(account);
  }

  /* ---------- 토스트 ---------- */
  function toast(msg, kind) {
    const root = $('#toastRoot');
    const t = document.createElement('div');
    t.className = 'toast' + (kind === 'wine' ? ' toast--wine' : '');
    t.textContent = msg;
    root.appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .25s'; }, 2200);
    setTimeout(() => t.remove(), 2600);
  }

  /* ---------- 모달 ---------- */
  function openModal(innerHtml, opts) {
    opts = opts || {};
    const overlay = document.createElement('div');
    overlay.className = 'overlay' + (opts.sheet ? '' : ' overlay--center');
    overlay.innerHTML = innerHtml;
    overlay.dataset.modal = '1';
    $('#modalRoot').appendChild(overlay);
    document.documentElement.classList.add('modal-open');
    const prev = currentModal;
    currentModal = overlay;
    overlay._prev = prev;
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay && opts.dismissible !== false) closeModal();
    });
    const focusable = overlay.querySelector('button, input, select, textarea, a[href]');
    if (focusable && !opts.noFocus) setTimeout(() => { try { focusable.focus({ preventScroll: true }); } catch (e) {} }, 60);
    return overlay;
  }
  function closeModal() {
    if (!currentModal) return;
    const cur = currentModal;
    const prev = cur._prev;
    cur.remove();
    currentModal = prev || null;
    if (!currentModal) document.documentElement.classList.remove('modal-open');
  }
  function closeAllModals() {
    $$('#modalRoot .overlay').forEach((n) => n.remove());
    currentModal = null;
    document.documentElement.classList.remove('modal-open');
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  /* ---------- 계정 · 라우팅 ---------- */
  function isMaster() { return S.session && S.session.email === RP.CONFIG.masterEmail; }
  function currentStore() {
    if (S.ui.adminStoreId) {
      const s = S.stores.find((x) => x.id === S.ui.adminStoreId);
      if (s) return s;
    }
    if (!S.session) return S.stores[0];
    const byMail = S.stores.find((x) => x.email.toLowerCase() === S.session.email.toLowerCase());
    if (byMail) return byMail;
    return S.stores.find((x) => x.id === 'srk') || S.stores[0];
  }
  function onboardOf(email) { return S.onboard[(email || '').toLowerCase()] || null; }

  function go(screen) {
    closeAllModals();
    S.ui.screen = screen;
    $('#screenLogin').hidden = screen !== 'login';
    $('#screenStore').hidden = screen !== 'store';
    $('#screenMaster').hidden = screen !== 'master';
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
    if (screen === 'login') renderLogin();
    if (screen === 'store') renderStore();
    if (screen === 'master') renderMaster();
  }

  function signIn(email) {
    S.session = { email, at: new Date().toISOString() };
    S.ui.adminStoreId = null;
    save();
    if (email === RP.CONFIG.masterEmail) { go('master'); toast(`${RP.CONFIG.masterName} 대표님, 마스터 콘솔로 접속했습니다.`); return; }
    const store = S.stores.find((x) => x.email.toLowerCase() === email.toLowerCase());
    if (!store) {
      S.session = null; save(); renderLogin();
      toast('아직 랭킹패스 가맹 등록이 되지 않은 계정입니다. 아성투에버로 문의해 주세요.', 'wine');
      return;
    }
    if (!onboardOf(email)) {
      renderLogin();
      toast('최초 로그인입니다. 세금계산서·정산 정보를 등록해 주세요.');
      const el = $('#onboardArea');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    go('store');
  }

  function signOut() {
    S.session = null;
    S.ui.adminStoreId = null;
    save();
    go('login');
    toast('로그아웃되었습니다.');
  }

  /* ---------- 워드마크 ---------- */
  function mountWordmarks() {
    const tpl = $('#tpl-wordmark');
    $$('.js-wordmark').forEach((el) => {
      el.innerHTML = '';
      el.appendChild(tpl.content.cloneNode(true));
      const wm = el.querySelector('.wm');
      if (el.classList.contains('js-wordmark--xl')) wm.classList.add('wm--xl');
      if (el.classList.contains('js-wordmark--sm')) wm.classList.add('wm--sm');
    });
  }

  /* ---------- 배너 ---------- */
  function bannerHTML(cfg, slot) {
    if (!cfg || !cfg.img) return '';
    return `
      <a class="banner" href="${esc(cfg.link || '#')}" target="_blank" rel="noopener" data-banner="${slot}">
        <span class="banner__ad">AD · 상단 고정 배너</span>
        <picture class="banner__media">
          <source media="(max-width: 640px)" srcset="${esc(cfg.imgSm || cfg.img)}" />
          <img src="${esc(cfg.img)}" alt="${esc(cfg.title || '배너')}" loading="lazy" />
        </picture>
        <span class="banner__body">
          <span class="banner__txt">
            <span class="banner__title">${esc(cfg.title || '')}</span>
            <span class="banner__sub">${esc(cfg.sub || '')}</span>
          </span>
          <span class="banner__cta">${esc(cfg.cta || '바로가기 ↗')}</span>
        </span>
      </a>`;
  }
  function renderBanners() {
    const l = $('#loginBannerSlot'); if (l) l.innerHTML = bannerHTML(S.banners.login, 'login');
    const m = $('#mainBannerSlot'); if (m) m.innerHTML = bannerHTML(S.banners.main, 'main');
  }

  /* ============================================================
     로그인 화면
     ============================================================ */
  function renderLogin() {
    $('#screenLogin').hidden = false;
    $('#screenStore').hidden = true;
    $('#screenMaster').hidden = true;
    renderBanners();
    renderAuthArea();
    renderOnboard();
    renderNotices();
    syncInstallCard();
  }

  function renderAuthArea() {
    const el = $('#authArea');
    if (!el) return;
    if (S.session && S.session.email !== RP.CONFIG.masterEmail && !onboardOf(S.session.email)) {
      el.innerHTML = `
        <div class="authed">
          <span class="authed__ava">${esc(S.session.email[0].toUpperCase())}</span>
          <span>
            <span class="authed__mail">${esc(S.session.email)}</span>
            <span class="authed__sub">Google 계정 인증 완료 · 매장 연결 대기</span>
          </span>
          <button class="btn btn--sm btn--ghost authed__act" type="button" data-act="signout" style="color:#2A2411">계정 전환</button>
        </div>`;
      return;
    }
    el.innerHTML = `
      <button class="gbtn" type="button" data-act="google-open" aria-label="Google 계정으로 로그인">
        <svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>
        <span>Google 계정으로 안전하게 로그인</span>
      </button>
      <p class="login-hint">가맹 등록된 Google 계정으로만 내 매장 화면이 열립니다.</p>
      <div style="margin-top:12px;display:flex;gap:6px;justify-content:center;flex-wrap:wrap">
        <button class="btn btn--sm btn--ghostlight" type="button" data-act="quick" data-email="${RP.CONFIG.masterEmail}" style="color:#F1E3C4">👑 대표님 계정</button>
        <button class="btn btn--sm btn--ghostlight" type="button" data-act="quick" data-email="${RP.CONFIG.demoStoreEmail}" style="color:#F1E3C4">🏬 송림복 인계점</button>
      </div>`;
  }

  function renderOnboard() {
    const el = $('#onboardArea');
    if (!el) return;
    if (!S.session || S.session.email === RP.CONFIG.masterEmail || onboardOf(S.session.email)) {
      el.innerHTML = '';
      return;
    }
    const store = S.stores.find((x) => x.email.toLowerCase() === S.session.email.toLowerCase()) || S.stores[0];
    el.innerHTML = `
      <form class="onboard" id="onboardForm" novalidate>
        <div class="onboard__hd">
          <span aria-hidden="true">📄</span>
          <h3>최초 로그인 필수 등록 <span class="mute" style="font-weight:600;font-size:11.5px">(세금계산서 · 정산용)</span></h3>
        </div>
        <p class="onboard__desc">로그인 시 아래 3가지를 등록해야 매장 화면이 활성화됩니다.</p>
        <div class="onboard__store">🏬 연결 매장 : <b>${esc(store.name)}</b> · ${esc(S.session.email)}</div>

        <div class="field">
          <label for="onbFile">1. 사업자등록증 첨부 (사진 또는 PDF) <span class="req">*</span></label>
          <div class="filefield">
            <span class="filefield__thumb" id="onbThumb">📎</span>
            <span class="filefield__name" id="onbName">파일을 선택해 주세요<span>JPG · PNG · PDF (최대 10MB)</span></span>
            <input type="file" id="onbFile" accept="image/*,application/pdf" hidden />
            <button class="btn btn--sm btn--wine" type="button" data-act="pick-file">파일 첨부</button>
          </div>
          <div id="onbPreview"></div>
        </div>

        <div class="field">
          <label for="onbEmail">2. 세금계산서 수취 이메일 <span class="req">*</span></label>
          <input type="email" id="onbEmail" inputmode="email" autocomplete="email" placeholder="세금계산서를 받을 이메일" value="${esc(store.taxEmail || '')}" />
        </div>

        <div class="field">
          <label for="onbPhone">3. 고객(점주) 핸드폰 번호 <span class="req">*</span></label>
          <input type="tel" id="onbPhone" inputmode="tel" autocomplete="tel" placeholder="010-0000-0000" value="${esc(store.phone || '')}" />
          <p class="field__hint">결제일 안내·미결제 알림을 받을 번호입니다.</p>
        </div>

        <p class="errline" id="onbErr" hidden></p>
        <button class="btn btn--wine btn--block onboard__submit" type="submit">등록 완료 및 랭킹패스 시작하기</button>
      </form>`;
    bindOnboard(store);
  }

  let filePayload = null;

  /** 휴대폰 사진(수 MB)을 저장 가능한 크기로 줄인다 — localStorage 5MB 한도 대응 */
  function shrinkImage(file, cb) {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const max = 1500;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      cb(c.toDataURL('image/jpeg', 0.82), 'image/jpeg');
    };
    img.onerror = () => { URL.revokeObjectURL(url); cb(null, file.type); };
    img.src = url;
  }

  function bindOnboard(store) {
    const form = $('#onboardForm');
    if (!form) return;
    filePayload = null;
    const file = $('#onbFile');
    $('[data-act="pick-file"]', form).addEventListener('click', () => file.click());
    file.addEventListener('change', () => {
      const f = file.files && file.files[0];
      if (!f) return;
      const isImage = f.type.indexOf('image') === 0;
      if (isImage && f.size > 20 * 1024 * 1024) { showErr('사진은 20MB 이하만 첨부할 수 있습니다.'); return; }
      if (!isImage && f.size > 3 * 1024 * 1024) { showErr('PDF는 3MB 이하만 첨부할 수 있습니다.'); return; }

      const apply = (dataUrl, type) => {
        filePayload = { name: f.name, type, dataUrl };
        $('#onbName').innerHTML = `${esc(f.name)}<span>첨부 완료 · 자동 최적화</span>`;
        const thumb = $('#onbThumb');
        if (isImage) thumb.innerHTML = `<img src="${dataUrl}" alt="사업자등록증 미리보기" />`;
        else thumb.innerHTML = '📕';
        $('#onbPreview').innerHTML = isImage
          ? `<div style="margin-top:8px;border:1px solid var(--line);border-radius:10px;overflow:hidden;max-height:180px"><img src="${dataUrl}" alt="사업자등록증 미리보기" style="width:100%;object-fit:contain;max-height:180px" /></div>`
          : `<p class="field__hint">PDF 파일이 첨부되었습니다. 미리보기는 등록 후 [사업자증 보기]에서 확인할 수 있습니다.</p>`;
        showErr('');
      };

      if (isImage) {
        shrinkImage(f, (dataUrl, type) => {
          if (!dataUrl) { showErr('이미지를 읽을 수 없습니다. 다른 파일로 시도해 주세요.'); return; }
          apply(dataUrl, type);
        });
      } else {
        const reader = new FileReader();
        reader.onload = () => apply(reader.result, f.type);
        reader.onerror = () => showErr('파일을 읽을 수 없습니다. 다시 시도해 주세요.');
        reader.readAsDataURL(f);
      }
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const email = ($('#onbEmail').value || '').trim();
      const phone = ($('#onbPhone').value || '').trim();
      if (!filePayload) { showErr('사업자등록증을 첨부해 주세요.'); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { showErr('세금계산서 수취 이메일 형식이 올바르지 않습니다.'); return; }
      if (!/^0\d{1,2}-?\d{3,4}-?\d{4}$/.test(phone.replace(/\s/g, ''))) { showErr('핸드폰 번호를 정확히 입력해 주세요. (예: 010-1234-5678)'); return; }
      const key = S.session.email.toLowerCase();
      S.onboard[key] = {
        bizName: filePayload.name, bizType: filePayload.type, biz: filePayload.dataUrl,
        taxEmail: email, phone, at: todayStr(),
      };
      store.taxEmail = email;
      store.phone = phone;
      save();
      toast('등록이 완료되었습니다. 랭킹패스 매장 화면을 엽니다.');
      go('store');
    });

    function showErr(msg) {
      const el = $('#onbErr');
      if (!el) return;
      el.textContent = msg;
      el.hidden = !msg;
    }
  }

  function renderNotices() {
    const ul = $('#noticeList');
    if (!ul) return;
    ul.innerHTML = S.notices.slice(0, 5).map((n) => `
      <li>
        <button class="notice-item ${n.must ? 'notice-item--must' : ''}" type="button" data-act="notice" data-id="${n.id}">
          <span class="tag ${n.tag === '필독' ? 'tag--must' : n.tag === '점검' ? 'tag--check' : 'tag--info'}">${esc(n.tag === '필독' ? '필독' : n.tag)}</span>
          <span class="notice-item__title">${esc(n.title)}</span>
          <span class="notice-item__date">${md(n.date)}</span>
        </button>
      </li>`).join('');
  }

  function openNotice(id) {
    const n = S.notices.find((x) => x.id === id);
    if (!n) return;
    openModal(`
      <div class="alertbox">
        <div class="alertbox__hd">
          <span class="alertbox__tag">${esc(n.tag)} · ${esc(n.date)}</span>
          <h3>${esc(n.title)}</h3>
        </div>
        <div class="alertbox__body">
          <p style="white-space:pre-line">${esc(n.body)}</p>
        </div>
        <div class="alertbox__foot" style="grid-template-columns:1fr">
          <button class="btn btn--wine" type="button" data-act="close">확인 및 닫기</button>
        </div>
      </div>`);
  }

  function openNoticePopup() {
    const must = S.notices.find((n) => n.must) || S.notices[0];
    if (!must) return;
    const ov = openModal(`
      <div class="alertbox">
        <div class="alertbox__hd">
          <span class="alertbox__tag">📢 필독 중요 공지</span>
          <h3>랭킹패스 이용 전 꼭 확인해 주세요!</h3>
        </div>
        <div class="alertbox__body">
          <p>안녕하세요, <b>아성투에버 장사 마스터키</b>입니다.<br />안전한 매장 데이터 보호를 위해 아래 사항을 확인해 주세요.</p>
          <div style="margin-top:11px;border:1px solid var(--gold);background:#FDF8EA;border-radius:11px;padding:12px 13px;font-size:12.5px;line-height:1.7;color:#4A4433">
            <p style="margin-bottom:8px"><b>1. 반드시 등록된 Google 계정으로 로그인해야 내 매장 순위와 체험단 현황이 보입니다.</b></p>
            <p><b>2. 리뷰노트 · 인스타 · 카페 체험단은 장마키 자동화 AI가 매일 수집하여 24시 기준으로 반영합니다.</b></p>
          </div>
          <p style="margin-top:11px;font-size:11.5px;color:var(--muted)">문의사항은 장마키 AI 매니저 또는 아성투에버 고객센터로 말씀해 주세요.</p>
        </div>
        <div class="alertbox__foot">
          <button class="btn btn--ghost" type="button" data-act="notice-hide-today">오늘 하루 보지 않기</button>
          <button class="btn btn--wine" type="button" data-act="close">확인 및 닫기</button>
        </div>
      </div>`, { dismissible: true });
    return ov;
  }

  /* ---------- Google 계정 선택 시트 ---------- */
  function openGoogleSheet() {
    openModal(`
      <div class="gsheet">
        <div class="gsheet__hd">
          <div class="g-logo"><span style="color:#4285F4">G</span><span style="color:#EA4335">o</span><span style="color:#FBBC05">o</span><span style="color:#4285F4">g</span><span style="color:#34A853">l</span><span style="color:#EA4335">e</span> 계정 선택</div>
          <p>랭킹패스에서 계속 진행하려면 계정을 선택하세요.</p>
        </div>
        <div class="gsheet__list">
          <button class="gacct" type="button" data-act="pick-account" data-email="${RP.CONFIG.masterEmail}">
            <span class="gacct__ava gacct__ava--wine">한</span>
            <span><span class="gacct__name">한성욱</span><br /><span class="gacct__mail">${RP.CONFIG.masterEmail}</span></span>
            <span class="gacct__tag">대표님 마스터</span>
          </button>
          <button class="gacct" type="button" data-act="pick-account" data-email="${RP.CONFIG.demoStoreEmail}">
            <span class="gacct__ava">안</span>
            <span><span class="gacct__name">안세준</span><br /><span class="gacct__mail">${RP.CONFIG.demoStoreEmail}</span></span>
            <span class="gacct__tag">송림복 인계점</span>
          </button>
        </div>
        <div class="gsheet__other">
          <input type="email" id="otherEmail" placeholder="다른 Google 계정 이메일" autocomplete="email" />
          <p class="gsheet__note">가맹 등록된 계정만 로그인할 수 있습니다. 등록 문의는 아성투에버 고객센터로 연락해 주세요.</p>
          <div class="gsheet__foot">
            <button class="btn btn--sm btn--ghost" type="button" data-act="close">취소</button>
            <button class="btn btn--sm btn--green" type="button" data-act="other-account">계속</button>
          </div>
        </div>
      </div>`);
    const input = $('#otherEmail');
    if (input) {
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); otherAccount(); } });
      setTimeout(() => { try { input.focus(); } catch (e) {} }, 120);
    }
  }
  function otherAccount() {
    const v = ($('#otherEmail').value || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) { toast('이메일 형식을 확인해 주세요.', 'wine'); return; }
    closeModal();
    signIn(v);
  }

  /* ============================================================
     매장 메인
     ============================================================ */
  function renderStore() {
    $('#screenLogin').hidden = true;
    $('#screenMaster').hidden = true;
    $('#screenStore').hidden = false;
    renderBanners();

    const store = currentStore();
    const st = payStatus(store);
    const locked = isLocked(store);

    // 관리자 미리보기 바
    const bar = $('#adminBar');
    if (S.ui.adminStoreId) {
      bar.hidden = false;
      $('#adminBarTxt').textContent = `👑 관리자 미리보기 · ${store.name}`;
    } else {
      bar.hidden = true;
    }

    $('#hdStoreName').textContent = store.name;
    $('#hdToday').textContent = '오늘: ' + todayKo();
    $('#hdAccount').textContent = 'G ' + (S.session ? S.session.email : store.email);
    $('#btnMaster').hidden = !isMaster();
    $('#btnMaster').onclick = () => { S.ui.adminStoreId = null; save(); go('master'); };

    $('#payDueLine').innerHTML = `📅 <b>${esc(store.name)}</b>의 랭킹패스 결제일은 매월 <b>${store.payDay}일</b>입니다.`
      + (store.paid ? ` <span class="mute" style="color:#A9BDAD">· 이번 달 입금 확인 완료</span>` : '');

    const warn = $('#payWarn');
    if (!store.paid && st.d >= 0 && st.d <= 3) {
      const dd = st.d === 0 ? 'D-DAY' : 'D-' + st.d;
      warn.hidden = false;
      warn.innerHTML = `<strong>🚨 결제일이 다가왔습니다. 결제를 부탁드립니다. (${dd})</strong><span>※ 미결제 시 결제일 24시가 지나면 서비스 이용이 제한됩니다.</span>`;
      warn.classList.toggle('is-urgent', st.d <= 1);
    } else {
      warn.hidden = true;
      warn.innerHTML = '';
    }

    $('#storeBody').hidden = locked;
    const lock = $('#lockScreen');
    lock.hidden = !locked;
    if (locked) {
      lock.innerHTML = `
        <div class="lock">
          <div class="lock__hd">
            <div class="lock__ico" aria-hidden="true">🔒</div>
            <h2>서비스 이용이 제한되었습니다</h2>
            <p>${esc(store.name)} · 랭킹패스 결제일 매월 ${store.payDay}일</p>
          </div>
          <div class="lock__body">
            <p>결제일(<b>${esc(store.payDay)}일</b>)이 지나도록 입금이 확인되지 않아<br />순위 수집과 체험단 관리가 잠시 중단되었습니다.<br />아래 계좌로 입금하시면 확인 후 자동으로 해제됩니다.</p>
            <div class="lock__acct">
              <span>${RP.CONFIG.account.bank} (법인 계좌)</span>
              <strong>${RP.CONFIG.account.number}</strong>
              <em>예금주 : ${RP.CONFIG.account.holder}</em>
            </div>
            <div class="lock__acts">
              <button class="btn btn--gold" type="button" data-act="copy-account">계좌 복사</button>
              <button class="btn btn--ghost" type="button" data-act="ask-unlock">입금 확인 요청</button>
            </div>
            <div class="lock__acts">
              <button class="btn btn--ghost" type="button" data-act="signout">계정 전환</button>
            </div>
            <p style="margin-top:12px;font-size:11px;color:var(--muted)">입금 후에는 영업일 기준 1일 이내에 자동 해제됩니다. 급하신 경우 장마키 AI 매니저에게 알려 주세요.</p>
          </div>
        </div>`;
    }

    renderRank();
    renderCalendar();
    renderKpi();
    renderExperiences(store);

    // D-3 자동 결제 안내 팝업 (하루 1회)
    const today = todayStr();
    if (!store.paid && st.d >= 0 && st.d <= 3 && S.seenBilling !== today && !S.ui.adminStoreId) {
      setTimeout(() => openBillingPopup(store, st), 420);
    }
  }

  function openBillingPopup(store, st) {
    const dd = st.d === 0 ? 'D-DAY' : 'D-' + st.d;
    openModal(`
      <div class="alertbox">
        <div class="alertbox__hd">
          <span class="alertbox__tag">💳 결제일 ${dd} 안내</span>
          <h3>랭킹패스 정기 결제일이 다가왔습니다</h3>
        </div>
        <div class="alertbox__body">
          <div class="note-red">
            <b>${esc(store.name)}</b>의 결제일은 매월 <b>${store.payDay}일</b>입니다.<br />
            원활한 서비스 이용을 위해 결제를 부탁드립니다.<br /><br />
            ❈ 결제를 하지 않을 시 결제일 24시가 지나면 서비스 이용이 제한됩니다.
          </div>
          <div class="acctbox">
            <div class="acctbox__txt">
              <span>${RP.CONFIG.account.bank}은행 (법인 계좌)</span>
              <strong>${RP.CONFIG.account.number}</strong>
              <em>예금주 : ${RP.CONFIG.account.holder}</em>
            </div>
            <button class="btn btn--sm btn--green" type="button" data-act="copy-account">계좌 복사</button>
          </div>
        </div>
        <div class="alertbox__foot">
          <button class="btn btn--ghost" type="button" data-act="billing-hide-today">오늘 하루 보지 않기</button>
          <button class="btn btn--wine" type="button" data-act="close">확인 및 닫기</button>
        </div>
      </div>`);
  }

  /* ---------- 순위 보드 ---------- */
  function renderRank() {
    const store = currentStore();
    const plat = S.ui.platform || 'place';
    const data = RP.ranksFor(store, plat);
    const el = $('#rankBoard');
    el.innerHTML = `
      <div class="rank__tabs" role="tablist">
        ${Object.keys(RP.PLATFORM).map((k) => `
          <button class="rank__tab ${k === plat ? 'is-on' : ''}" type="button" role="tab" aria-selected="${k === plat}" data-act="platform" data-plat="${k}">${RP.PLATFORM[k].label}</button>`).join('')}
      </div>
      <div class="rank__meta">
        <span>광고 제외 <b>진성 순위</b> · 매일 24시 갱신 · 키워드를 누르면 이번 달 추이</span>
        <span class="rank__legend"><span class="delta-up">▲상승</span><span class="delta-down">▼하락</span><span class="delta-same">-유지</span></span>
      </div>
      <div class="rank-cols">
        ${rankGroup('대표 메인 키워드', data.main, plat, store, true)}
        ${rankGroup('서브 키워드', data.sub, plat, store, false)}
      </div>`;
  }

  function rankGroup(title, items, plat, store, isMain) {
    return `
      <div class="rank-group ${isMain ? '' : 'rank-group--sub'}">
        <div class="rank-group__hd"><span class="dot"></span><h4>${title} (${items.length})</h4></div>
        <div class="rank-grid">
          ${items.map((it) => `
            <button class="kw ${it.rank <= 10 ? 'is-top' : ''}" type="button" data-act="keyword" data-kw="${esc(it.kw)}" data-plat="${plat}" title="${esc(it.kw)} ${it.rank}위 · 이번 달 추이 보기">
              <span class="kw__name">${esc(it.kw)}</span>
              <span class="kw__rank">${it.rank}<sup>위</sup></span>
              <span class="kw__delta ${it.delta > 0 ? 'delta-up' : it.delta < 0 ? 'delta-down' : 'delta-same'}">${it.delta > 0 ? '▲' + it.delta : it.delta < 0 ? '▼' + Math.abs(it.delta) : '-'}</span>
            </button>`).join('')}
        </div>
      </div>`;
  }

  function openTrend(store, plat, kw) {
    const data = RP.ranksFor(store, plat);
    const item = data.main.concat(data.sub).find((x) => x.kw === kw) || { kw, rank: 10, delta: 0 };
    const pts = RP.trendFor(store, plat, item);
    const ranks = pts.map((p) => p.rank);
    const best = Math.min.apply(null, ranks);
    const avg = (ranks.reduce((a, b) => a + b, 0) / ranks.length).toFixed(1);
    const W = 340, H = 170, L = 30, R = 10, T = 14, B = 26;
    const maxR = Math.max.apply(null, ranks) + 1;
    const minR = Math.max(1, best - 1);
    const X = (i) => L + (W - L - R) * (pts.length === 1 ? 0.5 : i / (pts.length - 1));
    const Y = (r) => T + (H - T - B) * ((r - minR) / (maxR - minR || 1));
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(p.rank).toFixed(1)}`).join(' ');
    const area = `${line} L${X(pts.length - 1).toFixed(1)} ${H - B} L${X(0).toFixed(1)} ${H - B} Z`;
    const mid = Math.floor(pts.length / 2);
    const yTicks = [minR, Math.round((minR + maxR) / 2), maxR];

    openModal(`
      <div class="sheet">
        <div class="sheet__hd">
          <div>
            <span class="kicker">${RP.PLATFORM[plat].label} · ${dateKo(todayStr())} 기준</span>
            <h3>‘${esc(kw)}’ 순위 추이</h3>
          </div>
          <button class="sheet__x" type="button" data-act="close" aria-label="닫기">✕</button>
        </div>
        <div class="sheet__body">
          <dl class="kwstat">
            <div><dt>현재 순위</dt><dd style="color:var(--wine)">${item.rank}위</dd></div>
            <div><dt>최고 순위</dt><dd>${best}위</dd></div>
            <div><dt>평균 순위</dt><dd>${avg}위</dd></div>
          </dl>
          <div class="trend">
            <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(kw)} 일별 순위 추이 그래프">
              <defs>
                <linearGradient id="gTrend" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#C9A449" stop-opacity=".38" />
                  <stop offset="100%" stop-color="#C9A449" stop-opacity="0" />
                </linearGradient>
              </defs>
              ${yTicks.map((r) => `<g><line x1="${L}" y1="${Y(r)}" x2="${W - R}" y2="${Y(r)}" stroke="#EDE7D8" stroke-width="1" stroke-dasharray="3 3"/><text x="${L - 5}" y="${Y(r) + 3}" text-anchor="end" font-size="8" fill="#A9A493">${r}</text></g>`).join('')}
              <path d="${area}" fill="url(#gTrend)" />
              <path d="${line}" fill="none" stroke="#C9A449" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" />
              ${pts.map((p, i) => `<g><circle cx="${X(i).toFixed(1)}" cy="${Y(p.rank).toFixed(1)}" r="${i === pts.length - 1 ? 4.2 : 2.6}" fill="${i === pts.length - 1 ? '#6B1D2F' : '#123124'}" stroke="#fff" stroke-width="1.4"><title>${p.d}일 · ${p.rank}위</title></circle>${i === pts.length - 1 ? `<text x="${X(i).toFixed(1)}" y="${(Y(p.rank) - 8).toFixed(1)}" text-anchor="end" font-size="9" font-weight="700" fill="#6B1D2F">${p.rank}위</text>` : ''}</g>`).join('')}
              <text x="${L}" y="${H - 8}" font-size="8" fill="#A9A493">${pts[0].d}일</text>
              <text x="${X(mid).toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="8" fill="#A9A493">${pts[mid].d}일</text>
              <text x="${W - R}" y="${H - 8}" text-anchor="end" font-size="8" fill="#A9A493">${pts[pts.length - 1].d}일</text>
            </svg>
            <div class="trend__foot">
              <span class="trend__now">현재 ${item.rank}위 (${item.delta > 0 ? '▲' + item.delta : item.delta < 0 ? '▼' + Math.abs(item.delta) : '전날과 동일'})</span>
              <span>· ${new Date().getMonth() + 1}월 1일~${new Date().getDate()}일</span>
              <span>· 유료 광고 제외 진성 순위</span>
            </div>
          </div>
          <p style="margin-top:10px;font-size:11px;color:var(--muted);line-height:1.6">그래프는 매일 24시에 자동 갱신됩니다. 장마키 자동화 AI가 같은 시간대·같은 지역 기준으로 측정해 전날 대비 변동을 계산합니다.</p>
        </div>
        <div class="sheet__foot">
          <button class="btn btn--ghost" type="button" data-act="close">닫기</button>
          <button class="btn btn--wine" type="button" data-act="open-mall">순위 개선 문의</button>
        </div>
      </div>`);
  }

  /* ---------- 달력 ---------- */
  function visitsOf(store, opts) {
    opts = opts || {};
    const list = [];
    S.exps.forEach((e) => { if ((!e.storeId || e.storeId === store.id) && e.phase === 'completed') list.push(e); });
    if (store.id === 'srk') S.history.forEach((h) => list.push(h));
    return list.filter((e) => {
      if (opts.from && e.visit < opts.from) return false;
      if (opts.to && e.visit > opts.to) return false;
      return true;
    });
  }

  function renderCalendar() {
    const store = currentStore();
    const key = S.ui.calMonth || monthKey(new Date());
    const [y, m] = key.split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    const daysInMonth = new Date(y, m, 0).getDate();
    const today = new Date();
    const isThisMonth = today.getFullYear() === y && today.getMonth() === m - 1;

    const visits = visitsOf(store, { from: key + '-01', to: key + '-' + pad2(daysInMonth) });
    const byDay = {};
    visits.forEach((v) => { const d = Number(v.visit.slice(8)); (byDay[d] = byDay[d] || []).push(v); });

    const cells = [];
    for (let i = 0; i < first.getDay(); i++) cells.push('<div class="cal__cell cal__cell--blank"></div>');
    for (let d = 1; d <= daysInMonth; d++) {
      const ds = key + '-' + pad2(d);
      const isToday = isThisMonth && today.getDate() === d;
      const cnt = byDay[d] ? byDay[d].length : 0;
      cells.push(`
        <button class="cal__cell ${isToday ? 'cal__cell--today' : ''} ${cnt ? 'cal__cell--has' : ''}" type="button"
          ${cnt ? `data-act="day" data-date="${ds}"` : 'data-act="day-empty"'} aria-label="${m}월 ${d}일${cnt ? ' 방문 ' + cnt + '팀' : ''}">
          <span class="cal__day">${d}</span>
          ${cnt ? `<span class="cal__cnt">${cnt}</span>` : ''}
        </button>`);
    }
    const tail = (7 - ((first.getDay() + daysInMonth) % 7)) % 7;
    for (let i = 0; i < tail; i++) cells.push('<div class="cal__cell cal__cell--blank"></div>');

    const avg = visits.length ? (visits.reduce((a, v) => a + (v.rating || 0), 0) / visits.filter((v) => v.rating).length || 0) : 0;
    const pending = S.exps.filter((e) => (!e.storeId || e.storeId === store.id) && e.phase === 'scheduled' && e.visit.slice(0, 7) === key).length;
    const people = visits.reduce((a, v) => a + (parseInt(String(v.party), 10) || 2), 0);

    const comment = visits.length
      ? `이번 달 <b>${visits.length}팀·${people}명</b>이 방문했고, 평균 별점 <b>${avg.toFixed(1)} / 10</b>입니다.
         장어 신선도와 하이볼 서비스는 호평이 많았으나, 피크타임 숯불 리필 지연과 입구 좌석 외풍 개선이 필요하다고 접수되었습니다${pending ? ` · 방문 예정 ${pending}건` : ''}.`
      : `이번 달에는 아직 체험 완료 기록이 없습니다. 방문 확정된 체험단이 방문을 마치면 이 달력에 자동으로 집계됩니다.`;

    $('#calendarCard').innerHTML = `
      <div class="cal__hd">
        <button class="cal__nav" type="button" data-act="cal-prev" aria-label="이전 달">◀</button>
        <div class="cal__ttl"><strong>${y}년 ${m}월</strong><span>월간 방문 · 체험 완료</span></div>
        <button class="cal__nav" type="button" data-act="cal-next" aria-label="다음 달">▶</button>
        <button class="cal__search" type="button" data-act="search-open">🔍 <span class="cal__search-txt">기간 · 방문자 검색</span></button>
      </div>
      <div class="cal__body">
        <div class="cal__main">
          <div class="cal__dow" aria-hidden="true">${WEEK.map((w) => `<span>${w}</span>`).join('')}</div>
          <div class="cal__grid">${cells.join('')}</div>
        </div>
        <aside class="cal__side">
          <div class="aiq">
            <div class="aiq__hd">
              <strong>✦ ${m}월 체험단 종합 총평 <span class="mute" style="font-size:10px">(장마키 AI 월말 취합)</span></strong>
              <span class="aiq__score">평균 ★ ${visits.length ? avg.toFixed(1) : '-'} / 10</span>
            </div>
            <div class="aiq__stats">
              <div><span>방문 팀</span><b>${visits.length}</b></div>
              <div><span>방문 인원</span><b>${people}</b></div>
              <div><span>방문 예정</span><b>${pending}</b></div>
            </div>
            <p class="aiq__body">${comment}</p>
          </div>
          <p class="cal__note">날짜를 누르면 그날 방문한 체험단의 계정·후기 URL을 바로 확인할 수 있습니다. 체험 완료자만 집계됩니다.</p>
        </aside>
      </div>`;
  }

  function openDayPopup(date) {
    const store = currentStore();
    const list = visitsOf(store, { from: date, to: date });
    const people = list.reduce((a, v) => a + (parseInt(String(v.party), 10) || 2), 0);
    openModal(`
      <div class="sheet">
        <div class="sheet__hd">
          <div>
            <span class="kicker">${esc(store.name)} · ${list.length}팀 · ${people}명 방문</span>
            <h3>📅 ${dateKo(date)} 방문 체험단</h3>
          </div>
          <button class="sheet__x" type="button" data-act="close" aria-label="닫기">✕</button>
        </div>
        <div class="sheet__body">
          ${list.length ? list.map((v) => visitCard(v)).join('') : '<p class="exp-empty">이 날짜에는 방문 완료 기록이 없습니다.</p>'}
          <p style="font-size:10.5px;color:var(--muted);text-align:center;margin-top:10px">체험 완료자만 집계됩니다 · 후기 URL은 장마키 AI가 자동 수집합니다.</p>
        </div>
      </div>`);
  }

  function visitCard(v) {
    const ch = RP.CHANNEL[v.ch];
    const review = v.review
      ? `<span class="badge badge--ok">후기 완료</span>`
      : `<span class="badge badge--due">후기 대기</span>`;
    return `
      <div class="visit ${v.review ? '' : 'visit--pending'}">
        <div class="visit__top">
          ${channelChip(v.ch)}
          <span class="visit__acct">${esc(v.account)}</span>
          ${review}
        </div>
        <div class="visit__meta">
          <span>성명: <b>${esc(v.name)}</b> (${esc(v.party)})</span>
          <span>연락처: <b>${esc(v.phone)}</b></span>
          <span>${esc(v.visit)} 방문</span>
        </div>
        ${v.url ? `<div class="visit__link"><span class="exp-url">${esc(v.url)}</span><a class="btn btn--sm btn--green" href="${esc(v.url)}" target="_blank" rel="noopener">${ch.action} ↗</a></div>`
          : `<div class="visit__link"><span class="exp-url">방문 완료 · 7일 내 후기 URL 자동 등록 예정</span></div>`}
      </div>`;
  }

  /* ---------- KPI ---------- */
  function renderKpi() {
    const store = currentStore();
    const key = monthKey(new Date());
    const mine = S.exps.filter((e) => (!e.storeId || e.storeId === store.id));
    const dm = (store.dmBase || 0) + mine.filter((e) => e.dm && e.dm.slice(0, 7) === key).length;
    const scheduled = mine.filter((e) => e.phase === 'scheduled').length;
    const visits = visitsOf(store, { from: key + '-01', to: key + '-31' });
    const reviews = visits.filter((v) => v.review && v.review.slice(0, 7) === key).length;

    $('#kpiRow').innerHTML = `
      <div class="kpi__box"><span class="kpi__label">총 DM 발송</span><span class="kpi__value">${dm}</span></div>
      <div class="kpi__box"><span class="kpi__label">방문 확정</span><span class="kpi__value">${scheduled}</span></div>
      <div class="kpi__box kpi__box--key"><span class="kpi__label">실제 방문</span><span class="kpi__value">${visits.length}</span></div>
      <div class="kpi__box kpi__box--wine"><span class="kpi__label">후기 완료</span><span class="kpi__value">${reviews}</span></div>`;
  }

  /* ---------- 체험단 리스트 ---------- */
  function renderExperiences(store) {
    const mine = S.exps.filter((e) => (!e.storeId || e.storeId === store.id));
    const active = mine.filter((e) => e.phase === 'scheduled');
    const done = mine.filter((e) => e.phase === 'completed').sort((a, b) => (a.visit < b.visit ? 1 : -1));
    const open = S.ui.completedOpen !== false;

    $('#expSection').innerHTML = `
      <div class="exp__hd">
        <h3>🧑‍🍳 체험단 리스트</h3>
        <span class="cnt">방문 확정 ${active.length} · 완료 ${done.length}</span>
        <button class="linkbtn" type="button" data-act="search-open">기간 검색 ›</button>
      </div>
      ${active.length
        ? `<div class="exp-grid">${active.map(expCard).join('')}</div>`
        : '<p class="exp-empty">현재 방문 확정된 체험단이 없습니다. DM 발송 후 답장을 받으면 이곳에 자동으로 표시됩니다.</p>'}
      <button class="exp-done-toggle" type="button" data-act="toggle-done" aria-expanded="${open}">
        <span class="arw">▼</span> 완료된 체험단 (회색 음영 · 최하단 정렬) · ${done.length}건
      </button>
      <div id="doneList" class="exp-grid" ${open ? '' : 'hidden'}>${done.map(expCard).join('')}</div>`;
  }

  function expCard(e) {
    const ch = RP.CHANNEL[e.ch];
    const done = e.phase === 'completed';
    const visitLabel = done ? md(e.visit) : `${md(e.visit)} 예정`;
    const steps = [
      ['DM 발송', md(e.dm)],
      ['답장', md(e.reply)],
      ['조율', md(e.coord)],
      ['방문일', visitLabel],
      ['후기 작성', e.review ? md(e.review) : '-'],
    ];
    const rating = e.rating
      ? `<span class="rating">★ <b>${e.rating}</b> / 10</span>`
      : `<span class="rating rating--pending">★ 평가 대기</span>`;

    return `
      <article class="exp-card ${done ? 'exp-card--done' : ''}" data-exp="${e.id}">
        <dl class="exp-card__steps ${done ? 'exp-card__steps--done' : ''}">
          ${steps.map((s) => `<div class="exp-card__step"><dt>${s[0]}</dt><dd>${s[1]}</dd></div>`).join('')}
        </dl>
        <div class="exp-card__post">
          ${channelChip(e.ch)}
          <span class="exp-card__acct">${esc(e.account)}</span>
          <a class="btn btn--sm btn--ghost" href="${accountUrl(e.ch, e.account)}" target="_blank" rel="noopener">계정 보기 ↗</a>
          <button class="btn btn--sm btn--ghost" type="button" data-act="analysis" data-id="${e.id}" aria-expanded="false">계정 분석 ▼</button>
        </div>
        <div class="exp-card__analysis" id="ana-${e.id}" hidden></div>
        <div class="exp-card__info">
          <dl class="exp-info"><dt>이름</dt><dd>${esc(e.name)}</dd></dl>
          <dl class="exp-info"><dt>인원</dt><dd>${esc(e.party)}</dd></dl>
          <dl class="exp-info"><dt>핸드폰 번호</dt><dd>${esc(e.phone)}</dd></dl>
          <dl class="exp-info exp-info--provide"><dt>제공 내역</dt><dd>${esc(e.provide)}</dd></dl>
        </div>
        <div class="exp-card__foot">
          ${e.url
            ? `<a class="exp-url is-link" href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.url)}</a>`
            : `<span class="exp-url">${done ? '발행 URL 없음' : '장마키 AI 자동 수집 등록'}</span>`}
          ${rating}
          <button class="btn btn--sm ${done ? 'btn--wine' : 'btn--ghost'}" type="button" data-act="feedback" data-id="${e.id}">후기 확인</button>
        </div>
      </article>`;
  }

  function analysisHTML(e) {
    const real = e.real || 80;
    const followers = e.followers || '—';
    const views = e.views || '—';
    const posts = e.posts || 6;
    return `
      <div class="analysis">
        <div class="analysis__hd">✦ 장마키 AI 계정 분석 · ${esc(e.account)}</div>
        <div class="analysis__grid">
          <dl class="analysis__cell"><dt>팔로워</dt><dd>${followers}</dd></dl>
          <dl class="analysis__cell"><dt>평균 조회</dt><dd>${views}</dd></dl>
          <dl class="analysis__cell"><dt>진성 비율</dt><dd>${real}%</dd></dl>
          <dl class="analysis__cell"><dt>최근 30일</dt><dd>${posts}건</dd></dl>
        </div>
        <div class="analysis__bars">
          ${[['진성 팔로워', real], ['지역 일치', Math.min(99, real + 3)], ['체험단 이력', Math.min(96, 60 + posts * 2)]].map((b) => `
            <div class="bar"><span style="width:58px">${b[0]}</span><span class="bar__track"><span class="bar__fill" style="width:${b[1]}%"></span></span><span>${b[1]}%</span></div>`).join('')}
        </div>
      </div>`;
  }

  function openFeedback(id) {
    const e = S.exps.find((x) => x.id === id);
    if (!e) return;
    const ch = RP.CHANNEL[e.ch];
    const done = e.phase === 'completed';
    openModal(`
      <div class="sheet">
        <div class="sheet__hd">
          <div>
            <span class="kicker">점주 전용 시크릿 피드백 · 1~10점 평가</span>
            <h3>★ ${esc(e.account)} 상세 후기 평가</h3>
          </div>
          <button class="sheet__x" type="button" data-act="close" aria-label="닫기">✕</button>
        </div>
        <div class="sheet__body">
          <div class="fb-hero">
            <div>
              <div class="fb-hero__kicker">${ch.label} · ${esc(e.name)} (${esc(e.visit)} 방문)</div>
              <div class="fb-hero__title">체험단 솔직 종합 평점</div>
            </div>
            <div class="fb-hero__score">
              <b>${done && e.rating ? e.rating : '예정'}</b> <span>${done ? '/ 10' : ''}</span>
            </div>
          </div>
          ${done ? `
            <div class="fb-block fb-block--good"><h4>👍 좋았던 점</h4>${esc(e.feedback.good)}</div>
            <div class="fb-block fb-block--bad"><h4>🔧 부족한 점 (개선 요청)</h4>${esc(e.feedback.bad)}</div>
            <div class="fb-block fb-block--warn"><h4>⚠️ 주의해야 할 점</h4>${esc(e.feedback.warn)}</div>
          ` : `
            <div class="fb-block fb-block--warn" style="margin-top:12px">
              <h4>🕒 후기 예정</h4>
              방문 예정일은 <b>${esc(e.visit)}</b>입니다. 방문 후 7일 이내에 후기 URL이 등록되면,
              좋았던 점 · 부족한 점 · 주의해야 할 점을 장마키 자동화 AI가 정리해 이 화면에서 보여드립니다.
            </div>
            <div class="fb-block" style="background:#fff;border-color:var(--line);color:#4A4433;margin-top:9px">
              <h4>🎁 제공 내역</h4>${esc(e.provide)}
            </div>`}
          <p class="fb-foot">장마키 자동화 AI가 체험 완료 후 수집한 비공개 매장 개선 리포트입니다.</p>
        </div>
        <div class="sheet__foot">
          <button class="btn btn--ghost" type="button" data-act="close">닫기</button>
          <button class="btn btn--wine" type="button" data-act="feedback-ok">확인했습니다</button>
        </div>
      </div>`);
  }

  /* ---------- 기간 · 방문자 검색 ---------- */
  const searchState = { from: '', to: '', q: '', quick: '' };

  function searchInitRange() {
    const t = new Date();
    const to = todayStr();
    const from = new Date(t.getFullYear(), t.getMonth(), 1);
    searchState.from = from.getFullYear() + '-' + pad2(from.getMonth() + 1) + '-01';
    searchState.to = to;
  }

  function openSearch() {
    if (!searchState.from) searchInitRange();
    openModal(`
      <div class="sheet">
        <div class="sheet__hd">
          <div>
            <span class="kicker">${esc(currentStore().name)} · 체험 완료자만 조회</span>
            <h3>🔍 기간별 체험 완료자 검색</h3>
          </div>
          <button class="sheet__x" type="button" data-act="close" aria-label="닫기">✕</button>
        </div>
        <div class="sheet__body">
          <div class="searchbar2">
            <div class="daterow">
              <button class="datebtn" type="button" data-act="picker"><small>시작일</small><span id="fromLabel">${searchState.from}</span></button>
              <span class="mute">~</span>
              <button class="datebtn" type="button" data-act="picker"><small>마감일</small><span id="toLabel">${searchState.to}</span></button>
              <button class="btn btn--sm btn--green" type="button" data-act="search-run">조회</button>
            </div>
            <input type="text" id="searchQ" placeholder="성함 · 계정명 · 연락처 · 플랫폼 검색" value="${esc(searchState.q)}" />
            <div class="quickchips" id="quickChips">
              ${[['10월', '2026-10-01', '2026-10-31'], ['11월', '2026-11-01', '2026-11-30'], ['11월~12월', '2026-11-01', todayStr()], ['전체 누적', '2026-01-01', todayStr()]].map((q) => `
                <button class="qchip ${searchState.quick === q[0] ? 'is-on' : ''}" type="button" data-act="quick-range" data-label="${q[0]}" data-from="${q[1]}" data-to="${q[2]}">${q[0]}</button>`).join('')}
            </div>
          </div>
          <div id="searchResults"></div>
        </div>
      </div>`);
    renderSearchResults();
    const q = $('#searchQ');
    if (q) q.addEventListener('input', () => { searchState.q = q.value; renderSearchResults(); });
  }

  function renderSearchResults() {
    const el = $('#searchResults');
    if (!el) return;
    const store = currentStore();
    const list = visitsOf(store, { from: searchState.from, to: searchState.to }).filter((v) => {
      const q = searchState.q.trim().toLowerCase();
      if (!q) return true;
      const hay = [v.name, v.account, v.phone, v.party, RP.CHANNEL[v.ch].label, RP.CHANNEL[v.ch].short, v.visit].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    }).sort((a, b) => (a.visit < b.visit ? 1 : -1));
    const people = list.reduce((a, v) => a + (parseInt(String(v.party), 10) || 2), 0);
    el.innerHTML = `
      <div class="summary">
        <span>${esc(searchState.from)} ~ ${esc(searchState.to.slice(5))} 체험 완료</span>
        <span><b>총 ${list.length}팀 (${people}명)</b></span>
      </div>
      ${list.length ? list.slice(0, 60).map((v) => visitCard(v)).join('') : `<p class="exp-empty">조건에 맞는 체험 완료자가 없습니다. 기간을 넓히거나 검색어를 지워 보세요.</p>`}
      ${list.length > 60 ? `<p class="mute" style="text-align:center;font-size:11px">최근 60건만 표시됩니다.</p>` : ''}`;
  }

  const picker = { start: '', end: '', view: '' };

  function openPicker() {
    picker.start = searchState.from;
    picker.end = searchState.to;
    picker.view = (searchState.from || todayStr()).slice(0, 7);
    openModal(`
      <div class="sheet">
        <div class="sheet__hd">
          <div>
            <span class="kicker">과거 달력 포함 · 시작일 & 마감일 직접 선택</span>
            <h3>📅 조회 기간 달력 설정</h3>
          </div>
          <button class="sheet__x" type="button" data-act="close" aria-label="닫기">✕</button>
        </div>
        <div class="sheet__body">
          <div class="picker" id="pickerBody"></div>
        </div>
        <div class="sheet__foot">
          <button class="btn btn--ghost" type="button" data-act="picker-reset">초기화</button>
          <button class="btn btn--wine" type="button" data-act="picker-apply">이 기간으로 조회하기 ✓</button>
        </div>
      </div>`);
    renderPicker();
  }

  function renderPicker() {
    const el = $('#pickerBody');
    if (!el) return;
    const [y, m] = picker.view.split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    const days = new Date(y, m, 0).getDate();
    const today = todayStr();
    const cells = [];
    for (let i = 0; i < first.getDay(); i++) cells.push('<button class="pcell pcell--empty" disabled></button>');
    for (let d = 1; d <= days; d++) {
      const ds = y + '-' + pad2(m) + '-' + pad2(d);
      let cls = 'pcell';
      if (picker.start && picker.end && ds > picker.start && ds < picker.end) cls += ' pcell--in';
      if (ds === picker.start) cls += ' pcell--start';
      if (ds === picker.end) cls += ' pcell--end';
      if (ds === today) cls += ' pcell--today';
      cells.push(`<button class="${cls}" type="button" data-act="pick-day" data-date="${ds}">${d}</button>`);
    }
    el.innerHTML = `
      <div class="picker__sel">
        <div class="picker__box"><small>설정 시작일</small><b>${picker.start || '—'}</b></div>
        <span class="mute">~</span>
        <div class="picker__box picker__box--end"><small>설정 마감일</small><b>${picker.end || '—'}</b></div>
      </div>
      <div class="picker__nav">
        <button type="button" data-act="picker-prev">◀ ${m === 1 ? 12 : m - 1}월</button>
        <b>${y}년 ${m}월</b>
        <button type="button" data-act="picker-next">${m === 12 ? 1 : m + 1}월 ▶</button>
      </div>
      <div class="pgrid">${cells.join('')}</div>
      <p style="font-size:10.5px;color:var(--muted);margin-top:8px">날짜를 두 번 눌러 시작일과 마감일을 정하세요. 다시 누르면 새로 선택됩니다.</p>`;
  }

  /* ============================================================
     마스터 콘솔
     ============================================================ */
  function renderMaster() {
    $('#screenLogin').hidden = true;
    $('#screenStore').hidden = true;
    $('#screenMaster').hidden = false;
    renderRevenue();
    renderFilters();
    renderMstList();
    renderMstCal();
    renderBannerManager();
    renderNoticeManager();
  }

  function counts() {
    const c = { all: S.stores.length, normal: 0, due: 0, unpaid: 0 };
    S.stores.forEach((s) => { c[payStatus(s).group]++; });
    return c;
  }

  function renderRevenue() {
    const all = S.stores.reduce((a, s) => a + s.fee, 0);
    const paid = S.stores.filter((s) => s.paid).reduce((a, s) => a + s.fee, 0);
    const expected = all + RP.CONFIG.newPending * RP.CONFIG.fee;
    const c = counts();
    $('#revPanels').innerHTML = `
      <div class="rev__box">
        <div class="rev__label">이번 달 확정 매출</div>
        <div class="rev__value">${manwon(all)}</div>
        <div class="rev__sub">계약 ${c.all}곳</div>
      </div>
      <div class="rev__box">
        <div class="rev__label">예상 정산 매출</div>
        <div class="rev__value">${manwon(expected)}</div>
        <div class="rev__sub">신규 예정 ${RP.CONFIG.newPending}곳 포함</div>
      </div>
      <div class="rev__box">
        <div class="rev__label">실제 입금 완료</div>
        <div class="rev__value">${manwon(paid)}</div>
        <div class="rev__sub">Gmail 입금 알림 연동</div>
      </div>`;
    const paidCount = S.stores.filter((s) => s.paid).length;
    $('#csvNote').textContent = `결제 완료 ${paidCount}곳 · 홈택스 대량 발행용 · UTF-8(BOM) CSV`;
  }

  function renderFilters() {
    const c = counts();
    const f = S.masterFilter || 'all';
    $('#mstFilters').innerHTML = `
      <div class="filter-row">
        <button class="fbtn ${f === 'all' ? 'is-on' : ''}" type="button" data-act="filter" data-filter="all">전체<small>${c.all}</small></button>
        <button class="fbtn ${f === 'normal' ? 'is-on' : ''}" type="button" data-act="filter" data-filter="normal">정상 거래<small>${c.normal}</small></button>
        <button class="fbtn fbtn--due ${f === 'due' ? 'is-on' : ''}" type="button" data-act="filter" data-filter="due">결제 임박<small>${c.due}</small></button>
        <button class="fbtn fbtn--unpaid ${f === 'unpaid' ? 'is-on' : ''}" type="button" data-act="filter" data-filter="unpaid">미결제<small>${c.unpaid}</small></button>
      </div>
      <div class="searchrow">
        <input type="search" id="mstSearch" placeholder="매장명 · 대표자 · 연락처 · 사업자번호 검색" value="${esc(S.masterSearch || '')}" />
        <button class="btn btn--sm btn--ghost" type="button" data-act="search-clear">지우기</button>
      </div>`;
    const input = $('#mstSearch');
    if (input) {
      input.addEventListener('input', () => {
        S.masterSearch = input.value;
        renderMstList();
      });
    }
  }

  function statusBadge(s) {
    const st = payStatus(s);
    const cls = st.key === 'paid' ? 'badge--ok' : st.key === 'plan' ? 'badge--plan' : st.key === 'due' ? 'badge--due' : 'badge--unpaid';
    return `<span class="badge ${cls}">${esc(st.label)}</span>`;
  }

  function renderMstList() {
    const f = S.masterFilter || 'all';
    const q = (S.masterSearch || '').trim().toLowerCase();
    let list = S.stores.slice();
    list.sort((a, b) => {
      const rank = { unpaid: 0, due: 1, plan: 2, paid: 3 };
      const ra = rank[payStatus(a).key], rb = rank[payStatus(b).key];
      if (ra !== rb) return ra - rb;
      return a.name.localeCompare(b.name, 'ko');
    });
    if (f !== 'all') list = list.filter((s) => payStatus(s).group === f);
    if (q) {
      list = list.filter((s) => [s.name, s.owner, s.phone, s.bizNo, s.email].join(' ').toLowerCase().indexOf(q) >= 0);
    }
    const el = $('#mstList');
    $('#mstListCount').textContent = `${list.length}곳`;
    if (!list.length) { el.innerHTML = '<p class="mst-empty">조건에 맞는 가맹점이 없습니다.</p>'; return; }
    el.innerHTML = list.slice(0, 200).map(storeRow).join('')
      + (list.length > 200 ? `<div class="mst-more"><button class="btn btn--sm btn--ghost" type="button" data-act="noop">${list.length - 200}곳 더 있음 · 검색으로 좁혀 주세요</button></div>` : '');
  }

  function storeRow(s) {
    const st = payStatus(s);
    const rowCls = st.group === 'unpaid' ? 'srow srow--unpaid' : st.group === 'due' ? 'srow srow--due' : 'srow';
    const payBtn = s.paid
      ? `<button class="btn btn--sm btn--ghost" type="button" disabled style="opacity:.55">입금완료</button>`
      : `<button class="btn btn--sm btn--wine" type="button" data-act="mark-paid" data-id="${s.id}">${st.d < 0 ? '잠금해제' : '입금확인'}</button>`;
    return `
      <div class="${rowCls}" data-store="${s.id}">
        <div class="srow__line1">
          <span class="srow__name" title="${esc(s.name)}">${esc(s.name)}</span>
          <span class="srow__day">매월
            <select data-act="payday" data-id="${s.id}" aria-label="${esc(s.name)} 결제일 변경">
              ${Array.from({ length: 28 }, (_, i) => i + 1).map((d) => `<option value="${d}" ${d === s.payDay ? 'selected' : ''}>${d}일</option>`).join('')}
            </select>
          </span>
          ${statusBadge(s)}
        </div>
        <div class="srow__line2">
          <span>☎ ${esc(s.phone)}</span><span class="sep">·</span>
          <span>${esc(s.owner)}</span><span class="sep">·</span>
          <span>${esc(s.bizNo)}</span>
        </div>
        <div class="srow__acts">
          <button class="taxbtn ${s.taxIssued ? 'is-done' : ''}" type="button" data-act="tax-toggle" data-id="${s.id}" title="세금계산서 발행 체크">${s.taxIssued ? '발행완료' : '미발행'}</button>
          ${payBtn}
          <button class="btn btn--sm btn--ghost" type="button" data-act="view-biz" data-id="${s.id}">사업자증</button>
          <button class="btn btn--sm btn--ghost" type="button" data-act="view-store" data-id="${s.id}">화면 ↗</button>
        </div>
      </div>`;
  }

  function renderMstCal() {
    const card = $('#mstCalCard');
    const key = S.ui.mstMonth || monthKey(new Date());
    const [y, m] = key.split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    const days = new Date(y, m, 0).getDate();
    const today = new Date();
    const byDay = {};
    S.stores.forEach((s) => { (byDay[s.payDay] = byDay[s.payDay] || []).push(s); });
    const cells = [];
    for (let i = 0; i < first.getDay(); i++) cells.push('<div class="mcell mcell--empty"></div>');
    for (let d = 1; d <= days; d++) {
      const arr = byDay[d] || [];
      const isToday = today.getFullYear() === y && today.getMonth() === m - 1 && today.getDate() === d;
      cells.push(`
        <button class="mcell ${isToday ? 'mcell--today' : ''}" type="button" data-act="mst-day" data-day="${d}">
          <span class="mcell__d">${d}</span>
          <span class="mcell__dots">
            ${arr.slice(0, 6).map((s) => {
              const st = payStatus(s);
              const color = s.paid ? 'var(--ok)' : st.d < 0 ? 'var(--red)' : 'var(--gold)';
              return `<i class="dot" style="background:${color}"></i>`;
            }).join('')}
          </span>
          ${arr.length ? `<span style="font-size:9px;color:var(--muted)">${arr.length}곳</span>` : ''}
        </button>`);
    }
    const tail = (7 - ((first.getDay() + days) % 7)) % 7;
    for (let i = 0; i < tail; i++) cells.push('<div class="mcell mcell--empty"></div>');

    card.innerHTML = `
      <div class="mstcal__hd">
        <h3>📅 월별 결제 달력</h3>
        <span class="mstcal__legend">
          <span class="legend legend--ok"><i></i>완료</span>
          <span class="legend legend--unpaid"><i></i>미결제</span>
          <span class="legend legend--plan"><i></i>예정</span>
        </span>
      </div>
      <div class="mstcal__hd">
        <button class="cal__nav" type="button" data-act="mstcal-prev" aria-label="이전 달">◀</button>
        <div class="cal__ttl"><strong>${y}년 ${m}월</strong><span>결제일 기준</span></div>
        <button class="cal__nav" type="button" data-act="mstcal-next" aria-label="다음 달">▶</button>
      </div>
      <div class="cal__dow" aria-hidden="true">${WEEK.map((w) => `<span>${w}</span>`).join('')}</div>
      <div class="mcell-row">${cells.join('')}</div>`;
  }

  function openMstDay(day) {
    const key = S.ui.mstMonth;
    const list = S.stores.filter((s) => s.payDay === Number(day));
    openModal(`
      <div class="sheet">
        <div class="sheet__hd">
          <div><span class="kicker">${key.split('-')[0]}년 ${Number(key.split('-')[1])}월 ${day}일 결제 가맹점</span><h3>${list.length}곳 정산 현황</h3></div>
          <button class="sheet__x" type="button" data-act="close" aria-label="닫기">✕</button>
        </div>
        <div class="sheet__body">
          ${list.length ? list.map(storeRow).join('') : '<p class="mst-empty">이 날짜에 결제 예정인 매장이 없습니다.</p>'}
        </div>
      </div>`);
  }

  function openBiz(id) {
    const s = S.stores.find((x) => x.id === id);
    if (!s) return;
    const onb = onboardOf(s.email);
    openModal(`
      <div class="sheet">
        <div class="sheet__hd">
          <div><span class="kicker">${esc(s.name)}</span><h3>사업자등록증 · 세금계산서 정보</h3></div>
          <button class="sheet__x" type="button" data-act="close" aria-label="닫기">✕</button>
        </div>
        <div class="sheet__body">
          ${onb && onb.biz && String(onb.bizType).indexOf('image') === 0
            ? `<div style="border:1px solid var(--line);border-radius:12px;overflow:hidden;background:#fff"><img src="${onb.biz}" alt="사업자등록증" style="width:100%;object-fit:contain;max-height:46vh" /></div>`
            : `<div style="border:1px dashed var(--gold);border-radius:12px;background:#FDF8EA;padding:18px;text-align:center;font-size:12px;color:#7A6224;line-height:1.7">
                 ${onb ? 'PDF 파일이 등록되어 있습니다.<br />원본은 아성투에버 정산 담당자에게 전달되었습니다.' : '점주가 아직 사업자등록증을 등록하지 않았습니다.<br />로그인 온보딩에서 첨부하면 이곳에 표시됩니다.'}
               </div>`}
          <dl style="margin-top:12px;display:grid;grid-template-columns:1fr 1fr;gap:7px">
            ${[['상호', s.name], ['대표자', s.ceo], ['사업자등록번호', s.bizNo], ['연락처', s.phone], ['세금계산서 이메일', s.taxEmail], ['월 이용료', money(s.fee) + '원'], ['결제일', '매월 ' + s.payDay + '일'], ['계산서 상태', s.taxIssued ? '발행완료' : '미발행']].map((r) => `
              <div style="background:#FCFAF4;border:1px solid var(--line-2);border-radius:9px;padding:8px 10px;min-width:0">
                <dt style="font-size:9.5px;color:var(--muted);font-weight:800">${r[0]}</dt>
                <dd style="font-size:12px;font-weight:800;margin-top:1px;word-break:break-all">${esc(r[1])}</dd>
              </div>`).join('')}
          </dl>
          <button class="btn btn--gold btn--block" style="margin-top:12px" type="button" data-act="csv">이 매장 계산서 CSV에 포함 여부 확인</button>
        </div>
      </div>`);
  }

  function openAddStore() {
    openModal(`
      <div class="sheet">
        <div class="sheet__hd">
          <div><span class="kicker">MASTER ADMIN · 신규 가맹 등록</span><h3>+ 신규 매장 추가</h3></div>
          <button class="sheet__x" type="button" data-act="close" aria-label="닫기">✕</button>
        </div>
        <form class="sheet__body" id="addStoreForm">
          <div class="field"><label>매장명 *</label><input type="text" id="nsName" placeholder="예) 송림복장어 수원인계점" /></div>
          <div class="slot__row">
            <div class="field"><label>대표자</label><input type="text" id="nsOwner" placeholder="안세준" /></div>
            <div class="field"><label>연락처</label><input type="tel" id="nsPhone" placeholder="010-0000-0000" /></div>
          </div>
          <div class="field"><label>사업자등록번호</label><input type="text" id="nsBiz" placeholder="000-00-00000" /></div>
          <div class="field"><label>세금계산서 수취 이메일</label><input type="email" id="nsTax" placeholder="tax@example.com" /></div>
          <div class="slot__row">
            <div class="field"><label>결제일</label><input type="number" id="nsDay" min="1" max="28" value="15" /></div>
            <div class="field"><label>월 이용료</label><input type="number" id="nsFee" value="150000" step="10000" /></div>
          </div>
          <p class="errline" id="nsErr" hidden></p>
          <button class="btn btn--wine btn--block" type="submit" style="margin-top:4px">가맹점 등록하기</button>
        </form>
      </div>`);
    $('#addStoreForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = $('#nsName').value.trim();
      if (!name) { $('#nsErr').hidden = false; $('#nsErr').textContent = '매장명을 입력해 주세요.'; return; }
      const s = {
        id: 'new' + Date.now().toString(36),
        name,
        region: '신규',
        category: '신규 가맹',
        email: ($('#nsTax').value.trim() || 'new' + Date.now() + '@rankingpass.kr'),
        owner: $('#nsOwner').value.trim() || '—',
        phone: $('#nsPhone').value.trim() || '—',
        bizNo: $('#nsBiz').value.trim() || '—',
        ceo: $('#nsOwner').value.trim() || '—',
        taxEmail: $('#nsTax').value.trim() || '—',
        payDay: Math.min(28, Math.max(1, Number($('#nsDay').value) || 15)),
        fee: Number($('#nsFee').value) || RP.CONFIG.fee,
        paid: false, taxIssued: false, joined: todayStr(),
      };
      S.stores.push(s);
      S.masterFilter = 'all';
      S.masterSearch = '';
      save();
      closeModal();
      renderRevenue(); renderFilters(); renderMstList(); renderMstCal();
      toast(`${name} 매장을 가맹점으로 등록했습니다.`);
    });
  }

  /* ---------- CSV ---------- */
  function downloadCsv() {
    const paid = S.stores.filter((s) => s.paid);
    const rows = [['사업자등록번호', '상호', '대표자', '세금계산서수취이메일', '공급가액', '세액', '합계', '발행상태', '결제일', '연락처']];
    paid.forEach((s) => {
      const supply = Math.round(s.fee / 1.1);
      rows.push([s.bizNo, s.name, s.ceo, s.taxEmail, supply, s.fee - supply, s.fee, s.taxIssued ? '발행완료' : '미발행', '매월 ' + s.payDay + '일', s.phone]);
    });
    const csv = '\uFEFF' + rows.map((r) => r.map((c) => {
      if (typeof c === 'number') return c;
      return '"' + String(c).replace(/"/g, '""') + '"';
    }).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const d = new Date();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `랭킹패스_세금계산서_${d.getFullYear()}${pad2(d.getMonth() + 1)}.csv`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
    toast(`결제 완료 ${paid.length}곳의 세금계산서 발행용 CSV를 내려받았습니다.`);
  }

  /* ---------- 배너 · 공지 관리 ---------- */
  function renderBannerManager() {
    const card = $('#mstBannerCard');
    const slot = (key, label) => {
      const b = S.banners[key];
      return `
        <div class="slot" data-slot="${key}">
          <div class="slot__hd"><b>${label}</b><span class="slot__state">최근 수정 ${esc(b.updated || '-')}</span></div>
          <div class="slot__preview">
            ${b.img ? `<img src="${esc(b.img)}" alt="${esc(b.title)} 미리보기" />` : '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#8C8778;font-size:12px">이미지를 등록해 주세요</div>'}
            <span class="slot__ov">${esc(b.title || '')}</span>
          </div>
          <div class="slot__form">
            <div class="slot__row">
              <div class="field"><label>제목</label><input type="text" data-bf="title" data-key="${key}" value="${esc(b.title)}" /></div>
              <div class="field"><label>부제</label><input type="text" data-bf="sub" data-key="${key}" value="${esc(b.sub)}" /></div>
            </div>
            <div class="field"><label>이미지 URL (PC·모바일 자동 반응형)</label><input type="text" data-bf="img" data-key="${key}" value="${esc(b.img)}" placeholder="assets/banner-gejang.jpg" /></div>
            <div class="slot__row">
              <div class="field"><label>버튼 문구</label><input type="text" data-bf="cta" data-key="${key}" value="${esc(b.cta)}" /></div>
              <div class="field"><label>연결 링크</label><input type="text" data-bf="link" data-key="${key}" value="${esc(b.link)}" /></div>
            </div>
            <div class="slot__acts">
              <label class="btn btn--sm btn--ghost" style="margin:0">이미지 파일 선택<input type="file" accept="image/*" data-bimg="${key}" hidden /></label>
              <button class="btn btn--sm btn--wine" type="button" data-act="save-banner" data-key="${key}">저장 · 전 매장 반영</button>
            </div>
          </div>
        </div>`;
    };
    card.innerHTML = `
      <div class="slotcard__hd">
        <h3>🖼 상단 고정 배너 2종 관리 <span class="mute">(PC·모바일 자동 반응형)</span></h3>
        <button class="btn btn--sm btn--ghost" type="button" data-act="reset-banners" style="margin-left:auto">기본 배너로 복원</button>
      </div>
      <div class="slots">
        ${slot('login', '① 로그인 상단 배너')}
        ${slot('main', '② 메인 상단 배너')}
      </div>`;
    $$('input[data-bimg]', card).forEach((inp) => {
      inp.addEventListener('change', () => {
        const f = inp.files && inp.files[0];
        if (!f) return;
        if (f.size > 3 * 1024 * 1024) { toast('배너 이미지는 3MB 이하로 올려 주세요.', 'wine'); return; }
        const r = new FileReader();
        r.onload = () => {
          const key = inp.dataset.bimg;
          const field = $(`input[data-bf="img"][data-key="${key}"]`, card);
          if (field) field.value = r.result;
          S.banners[key].img = r.result;
          S.banners[key].imgSm = r.result;
          S.banners[key].updated = todayStr();
          save(); renderBannerManager(); renderBanners();
          toast('배너 이미지를 적용했습니다. 저장을 누르면 전 매장에 반영됩니다.');
        };
        r.readAsDataURL(f);
      });
    });
  }

  function saveBanner(key) {
    const b = S.banners[key];
    ['title', 'sub', 'img', 'cta', 'link'].forEach((f) => {
      const inp = $(`input[data-bf="${f}"][data-key="${key}"]`);
      if (inp) b[f] = inp.value;
    });
    b.imgSm = b.img;
    b.updated = todayStr();
    save();
    renderBannerManager();
    renderBanners();
    toast('배너를 저장했습니다. 전 매장에 즉시 반영됩니다.');
  }

  function renderNoticeManager() {
    const card = $('#mstNoticeCard');
    card.innerHTML = `
      <div class="slotcard__hd"><h3>📢 공지사항 관리</h3><span class="mute">로그인 화면에 즉시 반영</span></div>
      <div class="noticemgr">
        ${S.notices.map((n) => `
          <div class="nmrow">
            <span class="tag ${n.tag === '필독' ? 'tag--must' : n.tag === '점검' ? 'tag--check' : 'tag--info'}">${esc(n.tag)}</span>
            <span class="nmrow__title">${esc(n.title)}</span>
            <span class="mute" style="font-size:10.5px">${md(n.date)}</span>
            <span class="nmrow__acts">
              <button class="btn btn--sm btn--ghost" type="button" data-act="notice-must" data-id="${n.id}">${n.must ? '필독 해제' : '필독 지정'}</button>
              <button class="btn btn--sm btn--ghost" type="button" data-act="notice-del" data-id="${n.id}">삭제</button>
            </span>
          </div>`).join('')}
      </div>
      <div class="notice-add">
        <div class="row2">
          <input type="text" id="nnTitle" placeholder="공지 제목" style="border:1px solid var(--line);border-radius:9px;padding:9px 10px" />
          <select id="nnTag" style="border:1px solid var(--line);border-radius:9px;padding:9px 10px">
            <option>안내</option><option>필독</option><option>점검</option>
          </select>
        </div>
        <textarea id="nnBody" rows="2" placeholder="공지 내용" style="border:1px solid var(--line);border-radius:9px;padding:9px 10px;resize:vertical"></textarea>
        <button class="btn btn--sm btn--green" type="button" data-act="notice-add">공지 추가</button>
      </div>`;
  }

  /* ============================================================
     PWA 설치
     ============================================================ */
  function isStandalone() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  }
  function syncInstallCard() {
    const card = $('#installCard');
    if (!card) return;
    if (isStandalone()) {
      card.querySelector('.install-card__txt strong').textContent = '✅ 앱으로 설치되어 사용 중입니다';
      card.querySelector('.install-card__txt span').textContent = '홈 화면의 랭킹패스 아이콘으로 바로 열 수 있습니다.';
      const btn = $('#btnInstall');
      if (btn) btn.hidden = true;
    }
  }
  function isIOS() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
  }
  async function doInstall() {
    if (installPrompt) {
      installPrompt.prompt();
      const res = await installPrompt.userChoice.catch(() => null);
      installPrompt = null;
      if (res && res.outcome === 'accepted') toast('랭킹패스가 홈 화면에 추가되었습니다.');
      return;
    }
    if (isStandalone()) { toast('이미 앱으로 설치되어 있습니다.'); return; }
    openModal(`
      <div class="alertbox">
        <div class="alertbox__hd">
          <span class="alertbox__tag">📱 홈 화면에 앱으로 설치</span>
          <h3>${isIOS() ? '아이폰 · 아이패드 설치 방법' : '안드로이드 · PC 설치 방법'}</h3>
        </div>
        <div class="alertbox__body">
          ${isIOS() ? `
            <ol style="padding-left:18px;font-size:12.5px;line-height:1.9;color:var(--ink-2)">
              <li>사파리 하단의 <b>공유</b> 버튼(□↑)을 누릅니다.</li>
              <li>목록에서 <b>‘홈 화면에 추가’</b>를 선택합니다.</li>
              <li>이름이 <b>랭킹패스</b>인지 확인하고 <b>추가</b>를 누릅니다.</li>
            </ol>
            <p style="margin-top:8px;font-size:11.5px;color:var(--muted)">사파리에서 열어야 설치할 수 있습니다. 카카오톡·인스타그램 안의 브라우저에서는 설치 메뉴가 보이지 않습니다.</p>`
          : `
            <ol style="padding-left:18px;font-size:12.5px;line-height:1.9;color:var(--ink-2)">
              <li>브라우저 주소창 오른쪽의 <b>⋮ (더보기)</b> 또는 설치 아이콘을 누릅니다.</li>
              <li><b>‘앱 설치’</b> 또는 <b>‘홈 화면에 추가’</b>를 선택합니다.</li>
              <li>설치 후 홈 화면의 <b>랭킹패스</b> 아이콘으로 바로 열 수 있습니다.</li>
            </ol>
            <p style="margin-top:8px;font-size:11.5px;color:var(--muted)">크롬·엣지에서 설치 알림이 한 번만 표시됩니다. 알림이 사라졌다면 주소창의 설치 아이콘을 눌러 주세요.</p>`}
        </div>
        <div class="alertbox__foot" style="grid-template-columns:1fr">
          <button class="btn btn--wine" type="button" data-act="close">확인</button>
        </div>
      </div>`, { noFocus: true });
  }

  /* ============================================================
     이벤트
     ============================================================ */
  function bindGlobal() {
    document.addEventListener('click', (e) => {
      const t = e.target.closest('[data-act]');
      if (!t) return;
      const act = t.dataset.act;
      const id = t.dataset.id;
      switch (act) {
        case 'close': closeModal(); break;
        case 'noop': break;
        case 'google-open': openGoogleSheet(); break;
        case 'pick-account': closeAllModals(); signIn(t.dataset.email); break;
        case 'quick': signIn(t.dataset.email); break;
        case 'other-account': otherAccount(); break;
        case 'signout': closeAllModals(); signOut(); break;
        case 'copy-account': copyAccount(); break;
        case 'notice': openNotice(id); break;
        case 'notice-hide-today': S.seenNotice = todayStr(); save(); closeModal(); break;
        case 'billing-hide-today': S.seenBilling = todayStr(); save(); closeModal(); break;
        case 'platform': S.ui.platform = t.dataset.plat; save(); renderRank(); break;
        case 'keyword': openTrend(currentStore(), t.dataset.plat, t.dataset.kw); break;
        case 'cal-prev': case 'cal-next': shiftMonth(act === 'cal-prev' ? -1 : 1); break;
        case 'day': openDayPopup(t.dataset.date); break;
        case 'day-empty': toast('이 날짜에는 방문 완료 기록이 없습니다.'); break;
        case 'search-open': openSearch(); break;
        case 'search-run': renderSearchResults(); toast('체험 완료자만 집계했습니다.'); break;
        case 'quick-range':
          searchState.quick = t.dataset.label;
          searchState.from = t.dataset.from; searchState.to = t.dataset.to;
          openSearchRefresh(); break;
        case 'picker': openPicker(); break;
        case 'pick-day': pickDay(t.dataset.date); break;
        case 'picker-prev': pickerShift(-1); break;
        case 'picker-next': pickerShift(1); break;
        case 'picker-reset': picker.start = ''; picker.end = ''; renderPicker(); break;
        case 'picker-apply':
          if (picker.start) searchState.from = picker.start;
          if (picker.end) searchState.to = picker.end;
          searchState.quick = '';
          closeModal();
          openSearchRefresh();
          toast('조회 기간을 적용했습니다.');
          break;
        case 'analysis': toggleAnalysis(id, t); break;
        case 'feedback': openFeedback(id); break;
        case 'feedback-ok': closeModal(); toast('확인 처리했습니다.'); break;
        case 'toggle-done':
          S.ui.completedOpen = !(S.ui.completedOpen !== false);
          save(); renderExperiences(currentStore()); break;
        case 'ask-unlock': toast('입금 확인 요청을 아성투에버 정산 담당자에게 전달했습니다.'); break;
        case 'open-mall': window.open(RP.CONFIG.mallUrl, '_blank', 'noopener'); break;
        case 'filter': S.masterFilter = t.dataset.filter; renderFilters(); renderMstList(); break;
        case 'search-clear': S.masterSearch = ''; renderFilters(); renderMstList(); break;
        case 'payday': break; // select change handled separately
        case 'mark-paid': markPaid(id); break;
        case 'tax-toggle': toggleTax(id); break;
        case 'view-biz': openBiz(id); break;
        case 'view-store':
          S.ui.adminStoreId = id; save(); go('store'); break;
        case 'add-store': openAddStore(); break;
        case 'mstcal-prev': case 'mstcal-next': shiftMstMonth(act === 'mstcal-prev' ? -1 : 1); break;
        case 'mst-day': openMstDay(t.dataset.day); break;
        case 'save-banner': saveBanner(t.dataset.key); break;
        case 'reset-banners':
          S.banners = RP.buildSeed().banners; save(); renderBannerManager(); renderBanners();
          toast('기본 배너로 복원했습니다.'); break;
        case 'notice-must': {
          const n = S.notices.find((x) => x.id === id);
          if (n) { n.must = !n.must; save(); renderNoticeManager(); renderNotices(); toast('공지 설정을 변경했습니다.'); }
          break;
        }
        case 'notice-del': {
          S.notices = S.notices.filter((x) => x.id !== id); save(); renderNoticeManager(); renderNotices();
          toast('공지를 삭제했습니다.'); break;
        }
        case 'notice-add': addNotice(); break;
        case 'csv': downloadCsv(); break;
        case 'mst-logout': signOut(); break;
        default: break;
      }
    });

    // 마스터 콘솔 버튼
    const csvBtn = $('#btnCsv');
    if (csvBtn) csvBtn.addEventListener('click', downloadCsv);
    const storeView = $('#btnStoreView');
    if (storeView) storeView.addEventListener('click', () => { S.ui.adminStoreId = 'srk'; save(); go('store'); });
    const mstLogout = $('#btnMstLogout');
    if (mstLogout) mstLogout.addEventListener('click', signOut);
    const backConsole = $('#btnBackConsole');
    if (backConsole) backConsole.addEventListener('click', () => {
      S.ui.adminStoreId = null;
      save();
      go('master');
    });
    const addStore = $('#btnAddStore');
    if (addStore) addStore.addEventListener('click', openAddStore);
    const mstCal = $('#btnMstCal');
    if (mstCal) mstCal.addEventListener('click', () => {
      const card = $('#mstCalCard');
      card.hidden = !card.hidden;
      mstCal.textContent = card.hidden ? '📅 월별 결제 달력' : '📅 달력 접기';
    });

    // 매장 헤더 메뉴
    const menuBtn = $('#btnStoreMenu');
    if (menuBtn) menuBtn.addEventListener('click', openStoreMenu);

    // 계좌 복사 (정적 버튼)
    $$('[data-copy-account]').forEach((b) => b.addEventListener('click', copyAccount));

    // 결제일 변경
    document.addEventListener('change', (e) => {
      const sel = e.target.closest('select[data-act="payday"]');
      if (sel) {
        const s = S.stores.find((x) => x.id === sel.dataset.id);
        if (s) {
          s.payDay = Number(sel.value);
          save();
          renderFilters(); renderMstList(); renderMstCal(); renderRevenue();
          toast(`${s.name} 결제일을 매월 ${s.payDay}일로 변경했습니다. 점주 화면에 즉시 반영됩니다.`);
        }
      }
    });

    // 배너 관리 입력값 실시간 저장은 '저장' 버튼에서 처리
    const installBtn = $('#btnInstall');
    if (installBtn) installBtn.addEventListener('click', doInstall);
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; });
    window.addEventListener('appinstalled', () => { installPrompt = null; toast('랭킹패스 앱 설치가 완료되었습니다.'); syncInstallCard(); });

    const allNotices = $('#btnAllNotices');
    if (allNotices) allNotices.addEventListener('click', () => {
      openModal(`
        <div class="sheet">
          <div class="sheet__hd"><div><span class="kicker">랭킹패스 공지</span><h3>📢 중요 공지사항 전체</h3></div><button class="sheet__x" type="button" data-act="close" aria-label="닫기">✕</button></div>
          <div class="sheet__body">
            ${S.notices.map((n) => `
              <button class="notice-item ${n.must ? 'notice-item--must' : ''}" type="button" data-act="notice" data-id="${n.id}" style="margin-bottom:6px">
                <span class="tag ${n.tag === '필독' ? 'tag--must' : n.tag === '점검' ? 'tag--check' : 'tag--info'}">${esc(n.tag)}</span>
                <span class="notice-item__title">${esc(n.title)}</span>
                <span class="notice-item__date">${md(n.date)}</span>
              </button>`).join('')}
          </div>
        </div>`);
    });
  }

  function copyAccount() {
    const text = RP.CONFIG.account.number;
    const done = () => toast('계좌번호가 복사되었습니다. NH농협 355-0053-2515-23');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else fallbackCopy(text, done);
  }
  function fallbackCopy(text, done) {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { toast('복사에 실패했습니다. 계좌번호를 직접 입력해 주세요.', 'wine'); }
    ta.remove();
  }

  function shiftMonth(delta) {
    const [y, m] = (S.ui.calMonth || monthKey(new Date())).split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    S.ui.calMonth = monthKey(d); save(); renderCalendar();
  }
  function shiftMstMonth(delta) {
    const [y, m] = (S.ui.mstMonth || monthKey(new Date())).split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    S.ui.mstMonth = monthKey(d); save(); renderMstCal();
  }

  function openSearchRefresh() {
    // 검색 팝업이 열려 있으면 내용만 다시 그린다
    const sheet = $('#modalRoot .sheet');
    if (sheet && $('#searchResults')) {
      const f = $('#fromLabel'), t2 = $('#toLabel');
      if (f) f.textContent = searchState.from;
      if (t2) t2.textContent = searchState.to;
      $$('#quickChips .qchip').forEach((c) => c.classList.toggle('is-on', c.dataset.label === searchState.quick));
      renderSearchResults();
    } else {
      openSearch();
    }
  }

  function pickDay(ds) {
    if (!picker.end || (picker.start && picker.end && picker.start !== picker.end)) {
      picker.start = ds;
      picker.end = '';
    } else {
      if (ds < picker.start) { picker.end = picker.start; picker.start = ds; }
      else picker.end = ds;
    }
    renderPicker();
  }
  function pickerShift(delta) {
    const [y, m] = picker.view.split('-').map(Number);
    picker.view = monthKey(new Date(y, m - 1 + delta, 1));
    renderPicker();
  }

  function toggleAnalysis(id, btn) {
    const el = $('#ana-' + id);
    if (!el) return;
    const open = el.hidden;
    if (open) {
      const e = S.exps.find((x) => x.id === id);
      el.innerHTML = e ? analysisHTML(e) : '';
    }
    el.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    btn.textContent = open ? '계정 분석 ▲' : '계정 분석 ▼';
  }

  function markPaid(id) {
    const s = S.stores.find((x) => x.id === id);
    if (!s) return;
    s.paid = true;
    save();
    renderRevenue(); renderFilters(); renderMstList(); renderMstCal();
    if (S.ui.adminStoreId === id) renderStore();
    toast(`${s.name} 입금을 확인했습니다. 잠금이 해제됩니다.`);
  }
  function toggleTax(id) {
    const s = S.stores.find((x) => x.id === id);
    if (!s) return;
    s.taxIssued = !s.taxIssued;
    save();
    renderMstList();
    toast(`${s.name} 세금계산서 ${s.taxIssued ? '발행완료' : '미발행'}로 변경했습니다.`);
  }

  function addNotice() {
    const title = ($('#nnTitle').value || '').trim();
    const body = ($('#nnBody').value || '').trim();
    const tag = $('#nnTag').value;
    if (!title) { toast('공지 제목을 입력해 주세요.', 'wine'); return; }
    S.notices.unshift({ id: 'n' + Date.now(), tag, date: todayStr(), must: tag === '필독', title, body: body || title });
    save();
    renderNoticeManager(); renderNotices();
    $('#nnTitle').value = ''; $('#nnBody').value = '';
    toast('공지를 추가했습니다. 로그인 화면에 반영됩니다.');
  }

  function openStoreMenu() {
    const store = currentStore();
    openModal(`
      <div class="sheet">
        <div class="sheet__hd"><div><span class="kicker">${esc(store.name)}</span><h3>계정 · 앱 설정</h3></div><button class="sheet__x" type="button" data-act="close" aria-label="닫기">✕</button></div>
        <div class="sheet__body" style="display:grid;gap:8px">
          <div class="authed" style="background:#FCFAF4;border-color:var(--line)">
            <span class="authed__ava" style="color:#3A2C0C">${esc((S.session ? S.session.email : '?')[0].toUpperCase())}</span>
            <span><span class="authed__mail" style="color:var(--ink)">${esc(S.session ? S.session.email : '')}</span><span class="authed__sub" style="color:var(--muted)">Google 계정 인증 완료</span></span>
          </div>
          <button class="btn btn--ghost btn--block" type="button" data-act="search-open">🔍 기간 · 방문자 검색</button>
          <button class="btn btn--ghost btn--block" type="button" data-act="open-mall">🛒 장마키 몰 바로가기</button>
          <button class="btn btn--ghost btn--block" type="button" id="menuInstall">📱 홈 화면에 앱으로 설치</button>
          ${isMaster() ? '<button class="btn btn--green btn--block" type="button" data-act="view-master">👑 마스터 콘솔로 이동</button>' : ''}
          <button class="btn btn--wine btn--block" type="button" data-act="signout">로그아웃 / 계정 전환</button>
          <p style="font-size:10.5px;color:var(--muted);text-align:center">랭킹패스 v1.0 · 아성투에버 AI 자동화 시스템</p>
        </div>
      </div>`);
    const mi = $('#menuInstall');
    if (mi) mi.addEventListener('click', () => { closeModal(); setTimeout(doInstall, 120); });
    const vm = $('[data-act="view-master"]');
    if (vm) vm.addEventListener('click', () => { S.ui.adminStoreId = null; save(); go('master'); });
  }

  /* ============================================================
     시작
     ============================================================ */
  function registerSW() {
    const secure = location.protocol === 'https:' || ['localhost', '127.0.0.1'].indexOf(location.hostname) >= 0;
    if (!('serviceWorker' in navigator) || !secure) return;
    const reg = () => navigator.serviceWorker.register('sw.js').catch(() => {});
    if (document.readyState === 'complete') reg();
    else window.addEventListener('load', reg);
  }

  let booted = false;
  function init() {
    if (booted) return;
    booted = true;
    mountWordmarks();
    bindGlobal();
    registerSW();

    const params = new URLSearchParams(location.search);
    if (params.get('src') === 'pwa' || params.get('src') === 'shortcut') {
      toast('랭킹패스 앱으로 열었습니다.');
    }

    if (S.session && S.session.email) {
      if (S.session.email === RP.CONFIG.masterEmail) go('master');
      else if (onboardOf(S.session.email)) go('store');
      else renderLogin();
    } else {
      go('login');
    }

    // 첫 접속 필독 공지 팝업 (하루 1회)
    if (!S.session && S.seenNotice !== todayStr()) {
      setTimeout(() => { if (!currentModal) openNoticePopup(); }, 700);
    }
    syncInstallCard();
    renderBanners();
  }

  document.addEventListener('DOMContentLoaded', init);
  if (document.readyState === 'interactive' || document.readyState === 'complete') init();
})();
