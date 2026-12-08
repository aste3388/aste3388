/* ============================================================
   랭킹패스 — 화면 렌더 & 동작
   · 실데이터 버전(v2): 시연용 샘플 가맹점 제거, 실제 매장 1곳 기준
   · 실시간 DB 계층: GAS 웹앱 URL이 설정되면 원격 동기화,
     없으면 이 브라우저(localStorage) 폴백
   ============================================================ */
(function () {
  'use strict';
  const RP = window.RP;
  const KEY = 'rankingpass.v3';
  const LEGACY_KEYS = ['rankingpass.v1', 'rankingpass.v2'];
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  /* ---------- 상태 ---------- */
  function loadState() {
    try {
      try { LEGACY_KEYS.forEach((k) => localStorage.removeItem(k)); } catch (e0) {}   // 이전 시연용 상태 폐기
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && p.v === RP.VERSION && Array.isArray(p.stores) && p.stores.length) {
          p.ui = p.ui || {};
          p.sync = p.sync || { lastAt: '', mode: 'local', dirty: false };
          if (!p.ranks) p.ranks = {};
          if (!p.rankTrend) p.rankTrend = {};
          if (!p.sales) p.sales = {};
          if (!p.kwConfig || !Object.keys(p.kwConfig).length) p.kwConfig = JSON.parse(JSON.stringify(RP.SEED_KEYWORDS || {}));
          if (!Array.isArray(p.tasks)) p.tasks = [];
          if (!p.ui.calMonth) p.ui.calMonth = monthKey(new Date());
          if (!p.ui.mstMonth) p.ui.mstMonth = monthKey(new Date());
          hydrateState(p);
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

  /** 이미 저장된 브라우저 상태에도 새로 추가된 내부(대표님 전용) 매장·시드 측정값을 채워 넣는다.
      · 사용자가 바꾼 값은 건드리지 않고, 없는 항목만 보충한다. */
  function hydrateState(p) {
    const seed = RP.buildSeed();
    p.stores = p.stores || [];
    seed.stores.filter((s) => s.internal).forEach((s) => {
      if (!p.stores.some((x) => x.id === s.id)) p.stores.push(Object.assign({}, s));
    });
    p.ranks = p.ranks || {};
    seed.stores.filter((s) => s.internal).forEach((s) => {
      const sr = seed.ranks[s.id];
      if (!sr) return;
      const cur = p.ranks[s.id] || {};
      Object.keys(sr).forEach((plat) => {
        if (!cur[plat] || !((cur[plat].main || []).length || cur[plat].measuredAt)) cur[plat] = JSON.parse(JSON.stringify(sr[plat]));
      });
      p.ranks[s.id] = cur;
    });
    p.kwConfig = p.kwConfig || {};
    seed.stores.filter((s) => s.internal).forEach((s) => {
      const sk = (seed.kwConfig || {})[s.id];
      if (!sk) return;
      const cur = p.kwConfig[s.id] || {};
      Object.keys(sk).forEach((plat) => {
        if (!cur[plat] || !((cur[plat].main || []).length + (cur[plat].sub || []).length)) cur[plat] = JSON.parse(JSON.stringify(sk[plat]));
      });
      p.kwConfig[s.id] = cur;
    });
  }
  let installPrompt = null;
  let currentModal = null;
  const SALES_UI = !!(RP.CONFIG && RP.CONFIG.salesUi);   // 일일 매출·분석 UI (디자인 확정 전 숨김)

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); }
    catch (e) { toast('저장 공간이 부족해 일부 내용이 유지되지 않을 수 있습니다.', 'wine'); }
  }

  /* ============================================================
     실시간 DB — Google Sheets + Apps Script
     · GAS 웹앱 URL이 설정되면 시트가 원본(원격 동기화)
     · 설정되지 않으면 이 브라우저(localStorage)만 사용(로컬 폴백)
     ============================================================ */
  const DB = { url: '', key: '', busy: false, error: '' };
  let pushTimer = null;

  function readLocal(k, d) { try { return localStorage.getItem(k) || d; } catch (e) { return d; } }
  function nowStamp() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }
  function dbInit() {
    DB.url = (readLocal('rankingpass.gasUrl', '') || RP.CONFIG.gasUrl || '').trim();
    DB.key = readLocal('rankingpass.adminKey', '');
    const q = new URLSearchParams(location.search);
    if (q.get('gas')) DB.url = q.get('gas').trim();
    if (q.get('key')) DB.key = q.get('key').trim();
  }
  function dbOn() { return !!DB.url; }

  function gasCall(action, payload, timeoutMs) {
    if (!DB.url) return Promise.reject(new Error('no_server'));
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs || 25000);
    return fetch(DB.url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({ action }, payload || {})),
      redirect: 'follow',
      signal: ctrl.signal,
    }).then((res) => res.json()).then((data) => {
      clearTimeout(timer);
      if (!data || data.ok === false) throw new Error((data && data.message) || '서버 응답 오류');
      return data;
    }).catch((err) => {
      clearTimeout(timer);
      throw err;
    });
  }

  function normalizeStore(s) {
    const o = Object.assign({}, s);
    o.fee = Number(o.fee) || RP.CONFIG.fee;
    o.payDay = o.payDay ? Number(o.payDay) : null;
    o.paid = o.paid === true || o.paid === 'TRUE' || o.paid === 'true';
    o.taxIssued = o.taxIssued === true || o.taxIssued === 'TRUE' || o.taxIssued === 'true';
    return o;
  }

  function applyRemote(d) {
    if (Array.isArray(d.stores) && d.stores.length) {
      const internal = S.stores.filter((s) => s.internal);          // 대표님 전용 매장은 시트가 아니라 앱 시드가 기준
      S.stores = d.stores.map(normalizeStore);
      internal.forEach((s) => { if (!S.stores.some((x) => x.id === s.id)) S.stores.push(s); });
    }
    if (d.banners && d.banners.login && d.banners.main) S.banners = d.banners;
    if (Array.isArray(d.notices) && d.notices.length) S.notices = d.notices;
    if (d.ranks && typeof d.ranks === 'object') S.ranks = d.ranks;
    if (d.rankTrend && typeof d.rankTrend === 'object') S.rankTrend = d.rankTrend;
    if (Array.isArray(d.exps)) S.exps = d.exps;
    if (Array.isArray(d.tasks)) S.tasks = d.tasks;
    if (d.sales && typeof d.sales === 'object') S.sales = d.sales;
    if (d.kwConfig && typeof d.kwConfig === 'object' && Object.keys(d.kwConfig).length) S.kwConfig = d.kwConfig;
    if (d.onboard && typeof d.onboard === 'object') Object.assign(S.onboard, d.onboard);
    S.sync.lastAt = nowStamp();
    S.sync.mode = 'remote';
    S.sync.dirty = false;
    save();
    syncChips();
  }

  /** 원격에서 내려받기 — 세션에 따라 마스터/매장 범위가 달라집니다. */
  function dbPull(silent) {
    if (!dbOn()) return Promise.resolve(false);
    const master = S.session && S.session.email === RP.CONFIG.masterEmail;
    const email = S.session && S.session.email ? S.session.email : '';
    const action = master ? 'snapshot' : email ? 'storeData' : 'publicData';
    DB.busy = true;
    return gasCall(action, { key: master ? DB.key : '', email })
      .then((res) => { applyRemote(res.data || {}); DB.error = ''; if (!silent) toast('실시간 DB에서 최신 데이터를 받았습니다.'); return true; })
      .catch((err) => {
        DB.error = err && err.name === 'AbortError' ? '응답 지연' : (err.message || '연결 실패');
        S.sync.mode = S.sync.mode === 'remote' ? 'remote' : 'local';
        syncChips();
        if (!silent) toast('실시간 DB에 연결하지 못했습니다. 이 브라우저 저장값을 계속 사용합니다.', 'wine');
        return false;
      })
      .then((r) => { DB.busy = false; return r; });
  }

  /** 마스터 변경값(배너·공지·결제일·입금·계산서·업무지시) 시트로 올리기 */
  function dbPushMaster() {
    if (!dbOn()) return Promise.resolve(false);
    if (!(S.session && S.session.email === RP.CONFIG.masterEmail)) return Promise.resolve(false);
    return gasCall('saveMaster', {
      key: DB.key, stores: S.stores.filter((s) => !s.internal), banners: S.banners, notices: S.notices, tasks: S.tasks,
    }).then((res) => {
      S.sync.lastAt = nowStamp();
      S.sync.mode = 'remote';
      S.sync.dirty = false;
      S.sync.error = '';
      save(); syncChips();
      return true;
    }).catch((err) => {
      S.sync.dirty = true;
      S.sync.error = err && err.message ? err.message : '전송 실패';
      save(); syncChips();
      toast('실시간 DB 저장에 실패해 이 브라우저에 보관했습니다. 연결 후 [전체 올리기]로 반영하세요.', 'wine');
      return false;
    });
  }
  function dbPushSoon() {
    if (!dbOn()) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(dbPushMaster, 900);
  }

  /** 점주 온보딩(사업자등록증·이메일·폰번호) 시트 반영 */
  function dbSaveOnboard(rec) {
    if (!dbOn()) return Promise.resolve(false);
    return gasCall('saveOnboard', {
      email: S.session ? S.session.email : '',
      storeId: currentStore() ? currentStore().id : '',
      bizName: rec.bizName, bizType: rec.bizType, bizData: rec.biz,
      taxEmail: rec.taxEmail, phone: rec.phone,
    }, 45000).then((res) => {
      if (res && res.data && res.data.fileUrl && S.onboard[(S.session.email || '').toLowerCase()]) {
        S.onboard[(S.session.email || '').toLowerCase()].bizUrl = res.data.fileUrl;
        S.onboard[(S.session.email || '').toLowerCase()].biz = '';
        save();
      }
      return true;
    }).catch(() => {
      toast('사업자등록증은 이 기기에 보관했습니다. 실시간 DB 연결 후 다시 전송됩니다.', 'wine');
      return false;
    });
  }

  function syncChips() {
    const live = S.sync.mode === 'remote' && dbOn();
    const label = !dbOn()
      ? '⚪ 로컬 저장 모드'
      : live
        ? `🟢 실시간 DB · ${S.sync.lastAt ? S.sync.lastAt.slice(11) + ' 동기화' : '연결됨'}`
        : (DB.error ? `🔴 DB 연결 실패 · ${DB.error}` : '🟡 DB 연결 중');
    $$('.js-sync-chip').forEach((el) => {
      el.textContent = label;
      el.classList.toggle('is-live', live);
      el.classList.toggle('is-off', !dbOn());
      el.hidden = false;
    });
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
    if (!store.payDay) return null;
    const t = new Date();
    const today = new Date(t.getFullYear(), t.getMonth(), t.getDate());
    const due = new Date(today.getFullYear(), today.getMonth(), store.payDay);
    return Math.round((due - today) / 86400000);
  }
  function payStatus(store) {
    const d = ddayOf(store);
    if (!store.payDay) return { key: 'plan', group: 'normal', label: '결제일 확인 중', d: null };
    if (store.paid) return { key: 'paid', group: 'normal', label: '정상 거래', d };
    if (d > 3) return { key: 'plan', group: 'normal', label: `결제 예정 D-${d}`, d };
    if (d >= 1) return { key: 'due', group: 'due', label: `D-${d} 임박`, d };
    if (d === 0) return { key: 'unpaid', group: 'unpaid', label: '미결제(결제일)', d };
    return { key: 'unpaid', group: 'unpaid', label: '미결제', d };
  }
  function isLocked(store) {
    const st = payStatus(store);
    return !store.paid && st.d != null && st.d < 0;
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
    // 업무 지시 화면은 대표님(마스터) 전용 — 일반 매장 계정은 진입할 수 없다
    if (screen === 'tasks' && !isMaster()) screen = S.session ? 'store' : 'login';
    closeAllModals();
    S.ui.screen = screen;
    $('#screenLogin').hidden = screen !== 'login';
    $('#screenStore').hidden = screen !== 'store';
    $('#screenMaster').hidden = screen !== 'master';
    $('#screenTasks').hidden = screen !== 'tasks';
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
    if (screen === 'login') renderLogin();
    if (screen === 'store') renderStore();
    if (screen === 'master') renderMaster();
    if (screen === 'tasks') renderTasksScreen();
  }

  function signIn(email) {
    S.session = { email, at: new Date().toISOString() };
    S.ui.adminStoreId = null;
    save();
    if (email === RP.CONFIG.masterEmail) { go('master'); toast(`${RP.CONFIG.masterName} 대표님, 마스터 콘솔로 접속했습니다.`); dbPull(true).then((ok) => { if (ok) refreshScreen(); }); return; }
    const store = S.stores.find((x) => x.email.toLowerCase() === email.toLowerCase());
    if (!store) {
      if (dbOn()) {
        toast('실시간 DB에서 가맹 정보를 확인하고 있습니다…');
        gasCall('login', { email }).then((res) => {
          if (res && res.data && res.data.store) {
            const st = normalizeStore(res.data.store);
            if (!S.stores.some((x) => x.id === st.id)) S.stores.push(st);
            save(); signIn(email);
          } else {
            S.session = null; save(); renderLogin();
            toast('아직 랭킹패스 가맹 등록이 되지 않은 계정입니다. 아성투에버로 문의해 주세요.', 'wine');
          }
        }).catch(() => {
          S.session = null; save(); renderLogin();
          toast('가맹 정보를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.', 'wine');
        });
        return;
      }
      S.session = null; save(); renderLogin();
      toast('아직 랭킹패스 가맹 등록이 되지 않은 계정입니다. 아성투에버로 문의해 주세요.', 'wine');
      return;
    }
    if (!onboardOf(email)) {
      renderLogin();
      toast('최초 로그인입니다. 세금계산서·정산 정보를 등록해 주세요.');
      const el = $('#onboardArea');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      dbPull(true);
      return;
    }
    go('store');
    dbPull(true).then((ok) => { if (ok) refreshScreen(); });
  }

  function refreshScreen() {
    if (!S.session) return;
    if (S.session.email === RP.CONFIG.masterEmail) {
      if (!$('#screenTasks').hidden) { renderTasksScreen(); return; }
      if (!$('#screenMaster').hidden || S.session) renderMaster(); return;
    }
    if (onboardOf(S.session.email) && !$('#screenStore').hidden) renderStore();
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
    $('#screenTasks').hidden = true;
    renderBanners();
    renderAuthArea();
    syncChips();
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
      <p class="login-hint js-sync-chip" style="margin-top:6px;font-size:11px" hidden></p>
      <div class="login-contact">
        <p class="login-contact__title">도입 문의 · 유한회사 아성투에버</p>
        <p class="login-contact__row">상담 시간 <b>09:00 ~ 18:00</b></p>
        <p class="login-contact__row">문의 번호 <a href="tel:01028292837"><b>010-2829-2837</b> (한성욱 대표)</a></p>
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
      dbSaveOnboard(S.onboard[key]).then(() => dbPull(true));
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
          ${S.stores.filter((s) => s.email && s.email.toLowerCase() !== RP.CONFIG.masterEmail).slice(0, 5).map((s) => `
          <button class="gacct" type="button" data-act="pick-account" data-email="${esc(s.email)}">
            <span class="gacct__ava">${esc((s.owner || '·')[0])}</span>
            <span><span class="gacct__name">${esc(s.owner || '점주')}</span><br /><span class="gacct__mail">${esc(s.email)}</span></span>
            <span class="gacct__tag">${esc(s.shortName || s.name)}</span>
          </button>`).join('')}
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
    $('#screenTasks').hidden = true;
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

    $('#hdStoreName').textContent = store.shortName || store.name;
    $('#hdStoreName').title = store.name;

    /* 대표님 전용 블로그 모드 — 결제·매출·체험단 영역을 없애고 순위 보드에만 집중 */
    if (store.blogOnly) return renderBlogStore(store);

    /* 일반(계약) 매장 화면으로 돌아올 때 숨겼던 영역 복원 */
    const hdMeta = $('.store-hd__meta');
    if (hdMeta && !$('#hdToday')) {
      hdMeta.innerHTML = '<span id="hdToday">오늘: ' + todayKo() + '</span> · 장마키 자동화 AI 연동 <span class="mute">(광고 제외 진성 순위)</span>';
    }
    ['#calendarCard', '#kpiRow', '#expSection'].forEach((sel) => { const el = $(sel); if (el) el.hidden = false; });
    const payBox = $('#payBox'); if (payBox) payBox.hidden = false;
    const bannerSlot = $('#mainBannerSlot'); if (bannerSlot) bannerSlot.hidden = false;

    $('#hdToday').textContent = '오늘: ' + todayKo();
    $('#hdAccount').textContent = 'G ' + (S.session ? S.session.email : store.email);
    $('#btnMaster').hidden = !isMaster();
    $('#btnMaster').onclick = () => { S.ui.adminStoreId = null; save(); go('master'); };


    $('#payDueLine').innerHTML = store.payDay
      ? `📅 <b>${esc(store.shortName || store.name)}</b>의 랭킹패스 결제일은 매월 <b>${store.payDay}일</b>입니다.`
        + (store.paid ? ` <span class="mute" style="color:#A9BDAD">· 이번 달 입금 확인 완료</span>` : '')
      : `📅 <b>${esc(store.shortName || store.name)}</b>의 랭킹패스 결제일은 <b>확인 중</b>입니다.`
        + (store.contractDate ? ` <span class="mute" style="color:#A9BDAD">· 계약일 ${esc(store.contractDate)}</span>` : '') ;

    const warn = $('#payWarn');
    if (!store.paid && st.d != null && st.d >= 0 && st.d <= 3) {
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
    if (!isMaster()) { const tc = $('#taskScreenCard'); if (tc) tc.innerHTML = ''; }

    // D-3 자동 결제 안내 팝업 (하루 1회) — 결제일이 확정된 매장만
    const today = todayStr();
    if (!store.paid && store.payDay && st.d != null && st.d >= 0 && st.d <= 3 && S.seenBilling !== today && !S.ui.adminStoreId) {
      setTimeout(() => openBillingPopup(store, st), 420);
    }
  }

  /** 대표님 전용 매장(블로그 단일 모드) 화면 — 네이버 블로그 순위 보드 하나만 보여줍니다. */
  function renderBlogStore(store) {
    const bar = $('#adminBar');
    bar.hidden = false;
    $('#adminBarTxt').textContent = `👑 대표님 전용 · ${store.blogName || store.name}`;
    const back = $('#btnBackConsole');
    if (back) back.hidden = !isMaster();

    $('#hdAccount').textContent = 'G ' + (S.session ? S.session.email : store.email);
    $('#btnMaster').hidden = !isMaster();
    $('#btnMaster').onclick = () => { S.ui.adminStoreId = null; save(); go('master'); };

    const pay = $('#payBox'); if (pay) pay.hidden = true;
    const warn = $('#payWarn'); if (warn) { warn.hidden = true; warn.innerHTML = ''; }
    const banner = $('#mainBannerSlot'); if (banner) banner.hidden = true;
    ['#calendarCard', '#kpiRow', '#expSection'].forEach((sel) => { const el = $(sel); if (el) el.hidden = true; });
    $('#storeBody').hidden = false;
    const lock = $('#lockScreen'); if (lock) lock.hidden = true;
    const meta = $('.store-hd__meta');
    if (meta) meta.innerHTML = '<span id="hdToday">오늘: ' + todayKo() + '</span> · 네이버 블로그 단일 모드 <span class="mute">(광고 제외 진성 순위 · ' + esc(store.blogId || '') + ')</span>';
    renderRank();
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
  function ranksOf(store, plat) {
    const all = (S.ranks || {})[store.id] || {};
    const r = all[plat] || {};
    return {
      main: Array.isArray(r.main) ? r.main : [],
      sub: Array.isArray(r.sub) ? r.sub : [],
      measuredAt: r.measuredAt || '',
      measuredBy: r.measuredBy || '',
      pending: !!r.pending,
      note: r.note || '',
    };
  }

  function trendSeries(store, plat, kw, item, data) {
    const t = ((S.rankTrend || {})[store.id] || {})[plat];
    const arr = t && Array.isArray(t[kw]) ? t[kw].slice().sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0)) : [];
    const numeric = arr.filter((p) => typeof p.rank === 'number');
    if (numeric.length) return numeric;
    if (item && typeof item.rank === 'number' && data.measuredAt) return [{ d: data.measuredAt.slice(0, 10), rank: item.rank }];
    return [];
  }

  /* ---------- 목표 키워드 설정 (점주 직접 추가·삭제 · 시트 키워드설정) ---------- */
  function kwOf(store, plat) {
    const c = (S.kwConfig || {})[store.id] || {};
    const p = c[plat] || {};
    return { main: (p.main || []).slice(), sub: (p.sub || []).slice() };
  }
  /** 키워드 변경은 3대 플랫폼(플레이스·블로그·릴스)에 동시에 반영됩니다. */
  function setKwAll(store, mutate) {
    const plats = Object.keys(RP.PLATFORM);
    const base = kwOf(store, S.ui.platform || 'place');
    mutate(base);
    S.kwConfig = S.kwConfig || {};
    S.kwConfig[store.id] = S.kwConfig[store.id] || {};
    plats.forEach((p) => {
      S.kwConfig[store.id][p] = { main: base.main.slice(0, 10), sub: base.sub.slice(0, 10) };
    });
    save();
    dbSaveKeywords(store, S.kwConfig[store.id]);
  }

  /** 키워드 상한 — 대표님 블로그 전용 매장은 60개 */
  function kwMax(store) { return store && store.blogOnly ? 60 : 20; }

  function addKeyword() {
    const inp = $('#kwNew');
    const kw = (inp && inp.value ? inp.value : '').trim().replace(/\s+/g, ' ');
    if (!kw) { toast('키워드를 입력해 주세요.', 'wine'); return; }
    const store = currentStore();

    /* 대표님 블로그 모드 — 블로그 키워드 목록 하나만 60개까지 관리 */
    if (store.blogOnly) {
      const conf = kwOf(store, 'blog');
      const all = conf.main.concat(conf.sub);
      if (all.indexOf(kw) >= 0) { toast('이미 등록된 키워드입니다.', 'wine'); return; }
      if (all.length >= 60) { toast('키워드는 최대 60개입니다. 하나 삭제 후 등록해 주세요.', 'wine'); return; }
      S.kwConfig = S.kwConfig || {};
      S.kwConfig[store.id] = S.kwConfig[store.id] || {};
      S.kwConfig[store.id].blog = { main: conf.main.concat([kw]), sub: conf.sub };
      save();
      dbSaveKeywords(store, { blog: S.kwConfig[store.id].blog });
      if (inp) inp.value = '';
      renderRank();
      toast(`‘${kw}’를 등록했습니다. 첫 측정 후 순위가 표시됩니다.`);
      return;
    }

    const conf = kwOf(store, S.ui.platform || 'place');
    if (conf.main.indexOf(kw) >= 0 || conf.sub.indexOf(kw) >= 0) { toast('이미 등록된 키워드입니다.', 'wine'); return; }
    if (conf.main.length + conf.sub.length >= 20) { toast('키워드는 최대 20개입니다. 하나 삭제 후 등록해 주세요.', 'wine'); return; }
    if (conf.sub.length >= 10 && conf.main.length >= 10) { toast('메인·서브가 각각 10개로 가득 찼습니다. 하나 삭제 후 등록해 주세요.', 'wine'); return; }

    setKwAll(store, (c) => { if (c.sub.length < 10) c.sub.push(kw); else c.main.push(kw); });
    if (inp) inp.value = '';
    renderRank();
    toast(`‘${kw}’를 3대 플랫폼에 함께 등록했습니다. 첫 측정 후 순위가 표시됩니다.`);
  }

  function removeKeyword(kw) {
    const store = currentStore();
    if (store.blogOnly) {
      const conf = kwOf(store, 'blog');
      S.kwConfig[store.id].blog = {
        main: conf.main.filter((k) => k !== kw), sub: conf.sub.filter((k) => k !== kw),
      };
      save();
      dbSaveKeywords(store, { blog: S.kwConfig[store.id].blog });
      renderRank();
      toast(`‘${kw}’를 삭제했습니다.`);
      return;
    }
    setKwAll(store, (c) => {
      c.main = c.main.filter((k) => k !== kw);
      c.sub = c.sub.filter((k) => k !== kw);
    });
    renderRank();
    toast(`‘${kw}’를 3대 플랫폼에서 함께 삭제했습니다.`);
  }

  /** 삭제는 확인을 한 번 거친다 — 키워드 박스에 상시 ×를 두지 않기 때문에 실수 방지용 */
  function askDeleteKeyword(kw) {
    const store = currentStore();
    const isBlog = !!(store && store.blogOnly);
    openModal(`
      <div class="alertbox">
        <div class="alertbox__hd" style="background:linear-gradient(170deg,#7E2338,#5A1826)">
          <span class="alertbox__tag">🗑 키워드 삭제</span>
          <h3>‘${esc(kw)}’를 삭제할까요?</h3>
        </div>
        <div class="alertbox__body">
          <p>${isBlog ? '이 블로그 키워드 목록에서 <b>삭제</b>되고, 이 키워드의 순위 측정도 중단됩니다.' : '플레이스 · 블로그 · 릴스 <b>3대 플랫폼에서 함께 삭제</b>되고, 이 키워드의 순위 측정도 중단됩니다.'}</p>
          <p style="margin-top:8px;font-size:11.5px;color:var(--muted)">다시 추적하려면 같은 키워드를 [+ 등록]으로 새로 넣으면 됩니다.</p>
        </div>
        <div class="alertbox__foot">
          <button class="btn btn--ghost" type="button" data-act="close">취소</button>
          <button class="btn btn--wine" type="button" data-act="kw-del-yes" data-kw="${esc(kw)}">이 키워드 삭제</button>
        </div>
      </div>`);
  }

  function dbSaveKeywords(store, confAll) {
    const any = confAll.place || confAll.blog || { main: [], sub: [] };
    const total = any.main.length + any.sub.length;
    if (store.internal) return;   // 대표님 전용 매장은 시트·업무 지시에 쓰지 않음(로컬 보관)
    if (!dbOn()) { addKeywordTask(store, confAll, total); return; }
    gasCall('saveKeywords', {
      email: S.session ? S.session.email : '', key: isMaster() ? DB.key : '', storeId: store.id, platforms: confAll,
    }).then(() => { S.sync.lastAt = nowStamp(); save(); syncChips(); })
      .catch(() => {
        addKeywordTask(store, confAll, total);
        toast('키워드는 이 기기에 저장했습니다. 시트 반영은 연결 후 다시 시도해 주세요.', 'wine');
      });
  }

  /** 오프라인에서도 매장 담당 AI가 알 수 있게 업무 지시로 남긴다 (매장 화면에는 표시하지 않고 마스터 [업무 지시 화면]에서만 보인다) */
  function addKeywordTask(store, confAll, total) {
    const conf = confAll.place || confAll.blog || { main: [], sub: [] };
    S.tasks = S.tasks || [];
    const body = `점주가 목표 키워드를 변경했습니다(3대 플랫폼 공통). 현재 ${total}개: ${conf.main.concat(conf.sub).join(', ')}`;
    const same = S.tasks.find((t) => t.kind === '순위 수집' && t.title.indexOf('키워드 목록 변경') === 0 && t.date === todayStr());
    if (same) {                       // 같은 날 여러 번 바꾸면 한 건으로 합친다
      same.body = body;
      same.updated = todayStr();
    } else {
      S.tasks.unshift({
        id: 'K' + Date.now().toString(36).toUpperCase(),
        date: todayStr(), storeId: store.id, owner: '담당 피클', kind: '순위 수집',
        title: '키워드 목록 변경 — 새 목록으로 순위 측정',
        body,
        rule: '시트 [키워드설정] 탭의 사용 키워드만 측정합니다. 삭제된 키워드 측정은 중단합니다.',
        start: todayStr(), due: '', status: '대기', memo: '',
      });
    }
    save();
  }

  function renderRank() {
    const store = currentStore();
    if (store && store.blogOnly) { renderBlogRank(store); return; }
    const plat = S.ui.platform || 'place';
    const data = ranksOf(store, plat);
    const conf = kwOf(store, plat);
    const map = {};
    data.main.concat(data.sub).forEach((it) => { map[it.kw] = it; });
    const listOf = (kind) => conf[kind].map((kw) => map[kw] || { kw, rank: null, out: '측정 대기', delta: null });
    const mains = listOf('main');
    const subs = listOf('sub');
    const total = mains.length + subs.length;
    const el = $('#rankBoard');
    el.classList.remove('rank--blog');
    const top = mains.concat(subs).filter((x) => typeof x.rank === 'number' && x.rank <= 10).length;
    const measured = mains.concat(subs).filter((x) => typeof x.rank === 'number').length;

    el.classList.toggle('rank--editing', !!S.ui.kwEdit);
    el.innerHTML = `
      <div class="rank__tabs" role="tablist">
        ${Object.keys(RP.PLATFORM).map((k) => `
          <button class="rank__tab ${k === plat ? 'is-on' : ''}" type="button" role="tab" aria-selected="${k === plat}" data-act="platform" data-plat="${k}">${RP.PLATFORM[k].label}${ranksOf(store, k).measuredAt ? '' : ' <i class="tab-wait">대기</i>'}</button>`).join('')}
      </div>
      <div class="kwbar">
        <input type="text" id="kwNew" maxlength="30" placeholder="추가할 키워드 (예: 인계동 점심)" aria-label="추가할 키워드" />
        <button class="btn btn--sm btn--wine" type="button" data-act="kw-add">+ 등록</button>
        <button class="btn btn--sm kwbar__del ${S.ui.kwEdit ? 'is-on' : ''}" type="button" data-act="kw-edit" aria-pressed="${S.ui.kwEdit ? 'true' : 'false'}" title="키워드 삭제 모드">${S.ui.kwEdit ? '삭제 완료' : '- 삭제'}</button>
        <span class="kwbar__cnt ${total >= 20 ? 'is-full' : ''}">${total} / 20</span>
      </div>
      <div class="rank__meta">
        <span>${data.measuredAt ? `마지막 측정 <b>${esc(data.measuredAt)}</b> · 광고 제외 진성 순위` : (data.note ? esc(data.note) : '광고 제외 <b>진성 순위</b> · 측정 전')}</span>
        <span class="rank__legend"><span class="delta-up">▲상승</span><span class="delta-down">▼하락</span><span class="delta-same">-측정 전</span></span>
      </div>
      ${total
        ? `<div class="rank-cols">
            ${rankGroup('대표 메인 키워드', mains, plat, store, true)}
            ${rankGroup('서브 키워드', subs, plat, store, false)}
          </div>
          <div class="rank__foot">
            <span>${measured ? `측정 ${measured}개 · 10위 안 <b>${top}개</b> · ` : ''}총 ${total}개 키워드 · 키워드를 누르면 순위 추이</span>
          </div>`
        : `<div class="rank-empty">
            <span class="rank-empty__ico" aria-hidden="true">📊</span>
            <h4>${RP.PLATFORM[plat].short} 키워드를 등록해 주세요</h4>
            <p>위 입력칸에 목표 키워드를 넣고 [+ 등록]을 누르면 최대 20개까지 추적합니다.</p>
          </div>`}
    `;
    const inp = $('#kwNew');
    if (inp) {
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addKeyword(); } });
    }
  }

  /** 대표님 블로그 전용 보드 — 60개 키워드를 2열 30행으로 압축 표시(플랫폼 탭 없음) */
  function renderBlogRank(store) {
    const data = ranksOf(store, 'blog');
    const conf = kwOf(store, 'blog');
    const kws = conf.main.concat(conf.sub);
    const map = {};
    data.main.concat(data.sub).forEach((it) => { map[it.kw] = it; });
    const items = kws.map((kw) => map[kw] || { kw, rank: null, out: '측정 대기', delta: null });
    const groups = RP.BLOG_GROUPS || {};
    const total = items.length;
    const inside = items.filter((x) => typeof x.rank === 'number');
    const firsts = inside.filter((x) => x.rank === 1).length;
    const top10 = inside.filter((x) => x.rank <= 10).length;
    const measured = total - items.filter((x) => !x.rank && x.out === '측정 대기').length;
    const el = $('#rankBoard');
    el.classList.add('rank--blog');
    el.classList.toggle('rank--editing', !!S.ui.kwEdit);
    el.innerHTML = `
      <div class="rank__tabs rank__tabs--single">
        <span class="rank__only"><i class="dot"></i>네이버 블로그 <b>전용</b></span>
        ${store.blogUrl ? `<a class="rank__bloglink" href="${esc(store.blogUrl)}" target="_blank" rel="noopener">blog.naver.com/${esc(store.blogId || '')} ↗</a>` : ''}
      </div>
      <div class="kwbar">
        <input type="text" id="kwNew" maxlength="30" placeholder="추가할 키워드 (예: 업소용 꽃게)" aria-label="추가할 키워드" />
        <button class="btn btn--sm btn--wine" type="button" data-act="kw-add">+ 등록</button>
        <button class="btn btn--sm kwbar__del ${S.ui.kwEdit ? 'is-on' : ''}" type="button" data-act="kw-edit" aria-pressed="${S.ui.kwEdit ? 'true' : 'false'}" title="키워드 삭제 모드">${S.ui.kwEdit ? '삭제 완료' : '- 삭제'}</button>
        <span class="kwbar__cnt ${total >= 60 ? 'is-full' : ''}">${total} / 60</span>
      </div>
      <div class="rank__meta">
        <span>${data.measuredAt ? `마지막 측정 <b>${esc(data.measuredAt)}</b> · 네이버 통합검색 블로그 탭 · 광고 제외 진성 순위` : (data.note ? esc(data.note) : '광고 제외 <b>진성 순위</b> · 측정 전')}</span>
        <span class="rank__legend"><span class="delta-up">▲상승</span><span class="delta-down">▼하락</span><span class="delta-same">– 50위권 밖</span></span>
      </div>
      ${total
        ? `<div class="rank-grid rank-grid--blog">
            ${items.map((it) => {
              const has = typeof it.rank === 'number';
              const g = groups[it.kw] || ['', 0];
              return `
              <div class="kw kw--blog ${has && it.rank <= 10 ? 'is-top' : has ? '' : 'kw--out'}" data-act="keyword" data-kw="${esc(it.kw)}" data-plat="blog" data-g="${g[1]}" role="button" tabindex="0" title="${esc(it.kw)}${g[0] ? ' · ' + esc(g[0]) : ''} · ${esc(has ? it.rank + '위' : (it.out || '측정 대기'))} · 추이 보기">
                <span class="kw__name">${esc(it.kw)}</span>
                <span class="kw__rank ${has ? '' : 'kw__rank--out'}">${has ? it.rank + '<sup>위</sup>' : '–'}</span>${S.ui.kwEdit ? `
                <span class="kw__del" data-act="kw-del" data-kw="${esc(it.kw)}" title="이 키워드 삭제" role="button" tabindex="0" aria-label="${esc(it.kw)} 삭제">×</span>` : ''}
              </div>`;
            }).join('')}
          </div>
          <div class="rank__foot">
            <span>키워드 <b>${total}개</b> · 순위권 내 <b>${inside.length}개</b> (1위 ${firsts}개 · 10위 안 ${top10}개) · 50위권 밖 <b>${total - inside.length}개</b> · 측정 ${measured}개</span>
          </div>`
        : `<div class="rank-empty">
            <span class="rank-empty__ico" aria-hidden="true">📊</span>
            <h4>블로그 키워드를 등록해 주세요</h4>
            <p>위 입력칸에 목표 키워드를 넣고 [+ 등록]을 누르면 최대 60개까지 추적합니다.</p>
          </div>`}
    `;
    const inp = $('#kwNew');
    if (inp) inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addKeyword(); } });
  }

  function rankGroup(title, items, plat, store, isMain) {
    if (!items.length) return '';
    return `
      <div class="rank-group ${isMain ? '' : 'rank-group--sub'}">
        <div class="rank-group__hd"><span class="dot"></span><h4>${title} (${items.length})</h4></div>
        <div class="rank-grid">
          ${items.map((it) => {
            const has = typeof it.rank === 'number';
            const outText = has ? '' : (it.out || '측정 대기');
            const outShort = outText.replace(/\s*\(.*\)$/, '');
            return `
            <div class="kw ${has && it.rank <= 10 ? 'is-top' : has ? '' : 'kw--out'}" data-act="keyword" data-kw="${esc(it.kw)}" data-plat="${plat}" role="button" tabindex="0" title="${esc(it.kw)} ${esc(has ? it.rank + '위' : outText)} · 추이 보기">
              <span class="kw__name">${esc(it.kw)}</span>
              <span class="kw__rank ${has ? '' : 'kw__rank--out'}">${has ? it.rank + '<sup>위</sup>' : esc(outShort)}</span>
              <span class="kw__delta ${it.delta > 0 ? 'delta-up' : it.delta < 0 ? 'delta-down' : 'delta-same'}">${it.delta > 0 ? '▲' + it.delta : it.delta < 0 ? '▼' + Math.abs(it.delta) : '-'}</span>${S.ui.kwEdit ? `
              <span class="kw__del" data-act="kw-del" data-kw="${esc(it.kw)}" title="이 키워드 삭제" role="button" tabindex="0" aria-label="${esc(it.kw)} 삭제">×</span>` : ''}
            </div>`;
          }).join('')}
        </div>
      </div>`;
  }

  function openTrend(store, plat, kw) {
    const data = ranksOf(store, plat);
    const item = data.main.concat(data.sub).find((x) => x.kw === kw) || { kw, rank: null, out: '측정 대기' };
    const pts = trendSeries(store, plat, kw, item, data);
    const ranks = pts.map((p) => p.rank);
    const best = ranks.length ? Math.min.apply(null, ranks) : null;
    const avg = ranks.length ? (ranks.reduce((a, b) => a + b, 0) / ranks.length).toFixed(1) : null;
    const canGraph = ranks.length >= 2;
    const W = 340, H = 170, L = 30, R = 10, T = 14, B = 26;
    let graph = '';

    if (canGraph) {
      const maxR = Math.max.apply(null, ranks) + 1;
      const minR = Math.max(1, best - 1);
      const X = (i) => L + (W - L - R) * (pts.length === 1 ? 0.5 : i / (pts.length - 1));
      const Y = (r) => T + (H - T - B) * ((r - minR) / (maxR - minR || 1));
      const line = pts.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(p.rank).toFixed(1)}`).join(' ');
      const area = `${line} L${X(pts.length - 1).toFixed(1)} ${H - B} L${X(0).toFixed(1)} ${H - B} Z`;
      const mid = Math.floor(pts.length / 2);
      const yTicks = [minR, Math.round((minR + maxR) / 2), maxR];
      graph = `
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
              ${pts.map((p, i) => `<g><circle cx="${X(i).toFixed(1)}" cy="${Y(p.rank).toFixed(1)}" r="${i === pts.length - 1 ? 4.2 : 2.6}" fill="${i === pts.length - 1 ? '#6B1D2F' : '#123124'}" stroke="#fff" stroke-width="1.4"><title>${esc(p.d)} · ${p.rank}위</title></circle>${i === pts.length - 1 ? `<text x="${X(i).toFixed(1)}" y="${(Y(p.rank) - 8).toFixed(1)}" text-anchor="end" font-size="9" font-weight="700" fill="#6B1D2F">${p.rank}위</text>` : ''}</g>`).join('')}
              <text x="${L}" y="${H - 8}" font-size="8" fill="#A9A493">${esc(pts[0].d.slice(5))}</text>
              <text x="${X(mid).toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="8" fill="#A9A493">${esc(pts[mid].d.slice(5))}</text>
              <text x="${W - R}" y="${H - 8}" text-anchor="end" font-size="8" fill="#A9A493">${esc(pts[pts.length - 1].d.slice(5))}</text>
            </svg>
            <div class="trend__foot">
              <span class="trend__now">현재 ${item.rank ? item.rank + '위' : esc(item.out || '측정 대기')}</span>
              <span>· ${esc(pts[0].d)} ~ ${esc(pts[pts.length - 1].d)}</span>
              <span>· 유료 광고 제외 진성 순위</span>
            </div>
          </div>`;
    } else {
      graph = `
          <div class="trend trend--empty">
            <div class="trend-empty__now">
              <b>${item.rank ? item.rank + '위' : esc(item.out || '측정 대기')}</b>
              <span>${data.measuredAt ? esc(data.measuredAt) + ' 측정' : '측정 이력 없음'}</span>
            </div>
            <p>${item.rank
              ? '추이 그래프는 측정이 2회 이상 쌓이면 표시됩니다. 지금은 첫 측정값만 있습니다.'
              : '이 키워드는 아직 순위권에 진입하지 않았습니다. 측정되지 않은 값은 숫자로 만들지 않고 그대로 표기합니다.'}</p>
          </div>`;
    }

    openModal(`
      <div class="sheet">
        <div class="sheet__hd">
          <div>
            <span class="kicker">${RP.PLATFORM[plat].label} · ${data.measuredAt ? esc(data.measuredAt) + ' 측정' : '측정 대기'}</span>
            <h3>‘${esc(kw)}’ 순위 추이</h3>
          </div>
          <button class="sheet__x" type="button" data-act="close" aria-label="닫기">✕</button>
        </div>
        <div class="sheet__body">
          <dl class="kwstat">
            <div><dt>현재 순위</dt><dd style="color:var(--wine)">${item.rank ? item.rank + '위' : esc(item.out || '측정 대기')}</dd></div>
            <div><dt>최고 순위</dt><dd>${best ? best + '위' : '—'}</dd></div>
            <div><dt>평균 순위</dt><dd>${avg ? avg + '위' : '—'}</dd></div>
          </dl>
          ${graph}
          ${item.logNo ? `<a class="kwpost" href="https://blog.naver.com/${esc((store.blogId || 'aste3388'))}/${esc(item.logNo)}" target="_blank" rel="noopener">
            <span class="kwpost__tag">측정된 글</span>
            <span class="kwpost__title">${esc(item.title || '블로그 글 보기')}</span>
            <span class="kwpost__go">열기 ↗</span>
          </a>` : ''}
          <p style="margin-top:10px;font-size:11px;color:var(--muted);line-height:1.6">순위는 같은 시간대·같은 지역 기준으로 측정해 Google Sheets [키워드_순위] 탭에 기록합니다. 측정되지 않은 날은 값을 채우지 않습니다.</p>
          <div class="kwdel-row">
            <button class="btn btn--sm btn--kwdanger" type="button" data-act="kw-del" data-kw="${esc(kw)}">🗑 이 키워드 삭제</button>
          </div>
        </div>
        <div class="sheet__foot">
          <button class="btn btn--ghost" type="button" data-act="close">닫기</button>
          <button class="btn btn--wine" type="button" data-act="open-mall">순위 개선 문의</button>
        </div>
      </div>`);
  }

  /* ---------- 일일 매출 ---------- */
  function salesOf(store) {
    return ((S.sales || {})[store.id]) || {};
  }
  function monthSalesTotal(store, key) {
    const m = salesOf(store);
    let sum = 0, days = 0;
    Object.keys(m).forEach((d) => { if (d.slice(0, 7) === key) { sum += Number(m[d]) || 0; days++; } });
    return { sum, days };
  }
  function shortMoney(n) {
    n = Number(n) || 0;
    if (!n) return '';
    if (n >= 100000000) return (n / 100000000).toFixed(1).replace(/\.0$/, '') + '억';
    if (n >= 10000) return Math.round(n / 10000).toLocaleString('ko-KR') + '만';
    return money(n) + '원';
  }
  function setSale(store, date, amount) {
    S.sales = S.sales || {};
    S.sales[store.id] = S.sales[store.id] || {};
    if (amount == null || amount === '') delete S.sales[store.id][date];
    else S.sales[store.id][date] = Math.max(0, Math.round(Number(amount) || 0));
    save();
    dbSaveSale(store.id, date, amount == null ? '' : Math.round(Number(amount) || 0));
  }

  function dbSaveSale(storeId, date, amount) {
    if (!dbOn()) return Promise.resolve(false);
    return gasCall('saveSale', {
      email: S.session ? S.session.email : '', key: isMaster() ? DB.key : '',
      storeId, date, amount,
    }).then(() => { S.sync.lastAt = nowStamp(); save(); syncChips(); return true; })
      .catch(() => { toast('매출은 이 기기에 저장했습니다. 시트 반영은 연결 후 다시 시도됩니다.', 'wine'); return false; });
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
    const sales = salesOf(store);

    const cells = [];
    for (let i = 0; i < first.getDay(); i++) cells.push('<div class="cal__cell cal__cell--blank"></div>');
    for (let d = 1; d <= daysInMonth; d++) {
      const ds = key + '-' + pad2(d);
      const isToday = isThisMonth && today.getDate() === d;
      const cnt = byDay[d] ? byDay[d].length : 0;
      const amt = SALES_UI ? (Number(sales[ds]) || 0) : 0;
      cells.push(`
        <button class="cal__cell ${isToday ? 'cal__cell--today' : ''} ${cnt ? 'cal__cell--has' : ''} ${amt ? 'cal__cell--money' : ''}" type="button"
          data-act="day" data-date="${ds}" aria-label="${m}월 ${d}일${cnt ? ' 방문 ' + cnt + '팀' : ''}${amt ? ' 매출 ' + money(amt) + '원' : ''}">
          <span class="cal__day">${d}</span>
          ${amt ? `<span class="cal__money">${shortMoney(amt)}</span>` : ''}
          ${cnt ? `<span class="cal__cnt">${cnt}</span>` : ''}
        </button>`);
    }
    const tail = (7 - ((first.getDay() + daysInMonth) % 7)) % 7;
    for (let i = 0; i < tail; i++) cells.push('<div class="cal__cell cal__cell--blank"></div>');

    const rated = visits.filter((v) => v.rating);
    const avg = rated.length ? rated.reduce((a, v) => a + v.rating, 0) / rated.length : null;
    const pending = S.exps.filter((e) => (!e.storeId || e.storeId === store.id) && e.phase === 'scheduled' && e.visit.slice(0, 7) === key).length;
    const people = visits.reduce((a, v) => a + (parseInt(String(v.party), 10) || 2), 0);
    const total = monthSalesTotal(store, key);

    const comment = visits.length
      ? `이번 달 <b>${visits.length}팀·${people}명</b>이 방문했고, 평균 별점 <b>${avg ? avg.toFixed(1) : '-'} / 10</b>입니다.${pending ? ` · 방문 예정 ${pending}건` : ''}`
      : `이번 달에는 아직 체험 완료 기록이 없습니다. 방문 확정된 체험단이 방문을 마치면 이 달력에 자동으로 집계됩니다.`;

    $('#calendarCard').innerHTML = `
      <div class="cal__hd">
        <button class="cal__nav" type="button" data-act="cal-prev" aria-label="이전 달">◀</button>
        <div class="cal__ttl"><strong>${y}년 ${m}월</strong><span>월간 방문 · 매출</span></div>
        <button class="cal__nav" type="button" data-act="cal-next" aria-label="다음 달">▶</button>
      </div>
      ${SALES_UI ? `<div class="cal__acts">
        <button class="cal__actbtn" type="button" data-act="search-open">🔍 기간·방문자</button>
        <button class="cal__actbtn cal__actbtn--wine" type="button" data-act="sales-analysis">📊 매출·순위 분석</button>
      </div>
      <div class="calbanner">
        <div class="calbanner__txt">
          <span>이번 달 누적 매출</span>
          <b>${total.sum ? money(total.sum) + '원' : '0원'}</b>
          <em>${m}월 · ${total.days}일 입력</em>
        </div>
        <button class="btn btn--gold calbanner__btn" type="button" data-act="sale-today">+ 오늘 매출 입력</button>
      </div>` : ''}
      <div class="cal__body">
        <div class="cal__main">
          <div class="cal__dow" aria-hidden="true">${WEEK.map((w) => `<span>${w}</span>`).join('')}</div>
          <div class="cal__grid">${cells.join('')}</div>
        </div>
        <aside class="cal__side">
          <div class="aiq">
            <div class="aiq__hd">
              <strong>✦ ${m}월 체험단 종합 총평</strong>
              <span class="aiq__score">평균 ★ ${avg ? avg.toFixed(1) : '-'} / 10</span>
            </div>
            <div class="aiq__stats">
              <div><span>방문 팀</span><b>${visits.length}</b></div>
              <div><span>방문 인원</span><b>${people}</b></div>
              <div><span>방문 예정</span><b>${pending}</b></div>
            </div>
            <p class="aiq__body">${comment}</p>
          </div>
          <p class="cal__note">날짜를 누르면 그날 방문 체험단과 <b>일일 매출을 입력</b>할 수 있습니다. 매출은 시트 ‘일일매출’ 탭과 동기화됩니다.</p>
        </aside>
      </div>`;
  }

  function openDayPopup(date) {
    const store = currentStore();
    const list = visitsOf(store, { from: date, to: date });
    const people = list.reduce((a, v) => a + (parseInt(String(v.party), 10) || 2), 0);
    const amt = salesOf(store)[date] || '';
    openModal(`
      <div class="sheet">
        <div class="sheet__hd">
          <div>
            <span class="kicker">${esc(store.shortName || store.name)} · ${list.length}팀 · ${people}명 방문</span>
            <h3>📅 ${dateKo(date)}</h3>
          </div>
          <button class="sheet__x" type="button" data-act="close" aria-label="닫기">✕</button>
        </div>
        <div class="sheet__body">
          ${SALES_UI ? `<div class="salebox">
            <div class="salebox__hd"><b>💰 이날 매출</b><span>원 단위 입력 · 시트 ‘일일매출’ 탭과 동기화</span></div>
            <div class="salebox__row">
              <input type="number" id="saleInput" inputmode="numeric" min="0" step="1000" placeholder="예: 1850000" value="${amt || ''}" />
              <span class="salebox__unit">원</span>
            </div>
            <div class="salebox__chips">
              ${[100000, 300000, 500000, 1000000].map((v) => `<button class="qchip" type="button" data-act="sale-chip" data-amount="${v}">${shortMoney(v)}</button>`).join('')}
              <button class="qchip" type="button" data-act="sale-clear">기록 삭제</button>
            </div>
            <p class="salebox__preview" id="salePreview">${amt ? manwon(amt) + '원 저장됨' : '아직 입력된 매출이 없습니다.'}</p>
          </div>` : ''}
          ${list.length ? list.map((v) => visitCard(v)).join('') : '<p class="exp-empty">이 날짜에는 방문 완료 기록이 없습니다.</p>'}
          <p style="font-size:10.5px;color:var(--muted);text-align:center;margin-top:10px">체험 완료자만 집계됩니다.</p>
        </div>
        <div class="sheet__foot">
          <button class="btn btn--ghost" type="button" data-act="close">닫기</button>
          ${SALES_UI ? `<button class="btn btn--wine" type="button" data-act="sale-save" data-date="${date}">매출 저장</button>` : ''}
        </div>
      </div>`);
    const inp = $('#saleInput');
    if (inp) {
      inp.addEventListener('input', () => {
        const v = Number(inp.value) || 0;
        const prev = $('#salePreview');
        if (prev) prev.textContent = v ? manwon(v) + '원' : '아직 입력된 매출이 없습니다.';
      });
      setTimeout(() => { try { inp.focus({ preventScroll: true }); } catch (e) {} }, 120);
    }
  }

  function saveSaleFromModal(date) {
    const store = currentStore();
    const raw = $('#saleInput') ? $('#saleInput').value : '';
    setSale(store, date, raw === '' ? null : Number(raw));
    closeModal();
    renderCalendar();
    toast(raw ? `${date} 매출 ${manwon(Number(raw))}원을 저장했습니다.` : `${date} 매출 기록을 지웠습니다.`);
  }

  /* ---------- 매출 · 순위 분석 ---------- */
  function mktgOf(store) {
    return { start: store.mktgStart || store.contractDate || '', beforeWeek: Number(store.beforeWeek) || 0 };
  }
  function weekStartOf(d) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const wd = (x.getDay() + 6) % 7;           // 월요일 = 0
    x.setDate(x.getDate() - wd);
    return x;
  }
  function ymdOf(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function addDays(d, n) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; }
  function salesSumRange(store, from, to) {
    const m = salesOf(store);
    let sum = 0, days = 0;
    Object.keys(m).forEach((d) => { if (d >= from && d <= to) { sum += Number(m[d]) || 0; days++; } });
    return { sum, days };
  }

  /* ---------- 매출 · 순위 분석 (주 단위) ---------- */
  function openSalesAnalysis() {
    const store = currentStore();
    const mk = mktgOf(store);
    const today = new Date();
    const wStart = weekStartOf(today);
    const wTo = ymdOf(addDays(wStart, 6));
    const week = salesSumRange(store, ymdOf(wStart), wTo);
    const WD = ['월', '화', '수', '목', '금', '토', '일'];

    // 최근 8주 버킷
    const weeks = [];
    for (let i = 7; i >= 0; i--) {
      const s = addDays(wStart, -7 * i);
      weeks.push({
        from: ymdOf(s), to: ymdOf(addDays(s, 6)),
        label: (s.getMonth() + 1) + '/' + s.getDate(),
        sum: salesSumRange(store, ymdOf(s), ymdOf(addDays(s, 6))).sum,
        rank: null, isNow: i === 0,
      });
    }

    // 대표 키워드 (측정된 것 중 첫 번째)
    const place = ranksOf(store, 'place');
    const numeric = place.main.concat(place.sub).filter((k) => typeof k.rank === 'number');
    const kw = (S.ui.anaKw && numeric.some((k) => k.kw === S.ui.anaKw)) ? S.ui.anaKw : (numeric[0] ? numeric[0].kw : '');
    const series = kw ? trendSeries(store, 'place', kw, numeric.find((k) => k.kw === kw) || {}, place) : [];
    weeks.forEach((w) => {
      const pts = series.filter((p) => p.d >= w.from && p.d <= w.to).map((p) => p.rank);
      w.rank = pts.length ? Math.round((pts.reduce((a, b) => a + b, 0) / pts.length) * 10) / 10 : null;
    });

    // 주 단위 차트
    const withSales = weeks.filter((w) => w.sum > 0).length;
    let chart = '';
    if (withSales >= 1) {
      const W = 340, H = 200, L = 36, R = 32, T = 24, B = 34;
      const maxSale = Math.max.apply(null, weeks.map((w) => w.sum)) || 1;
      const rankVals = weeks.map((w) => w.rank).filter((r) => r != null);
      const maxRank = rankVals.length ? Math.max.apply(null, rankVals) : 1;
      const bw = (W - L - R) / weeks.length;
      const X = (i) => L + bw * i + bw / 2;
      const Ys = (v) => H - B - (H - T - B) * (v / maxSale);
      const Yr = (r) => T + (H - T - B) * ((r - 1) / Math.max(1, maxRank - 1));
      const pts = weeks.map((w, i) => (w.rank != null ? `${X(i).toFixed(1)},${Yr(w.rank).toFixed(1)}` : null)).filter(Boolean);
      chart = `
        <div class="anachart">
          <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="주 단위 매출과 대표 키워드 순위 추이">
            ${weeks.map((w, i) => (w.sum ? `<rect x="${(X(i) - bw * 0.3).toFixed(1)}" y="${Ys(w.sum).toFixed(1)}" width="${(bw * 0.6).toFixed(1)}" height="${(H - B - Ys(w.sum)).toFixed(1)}" rx="3" fill="${w.isNow ? '#6B1D2F' : '#C9A449'}" opacity="${w.isNow ? '.95' : '.8'}"><title>${esc(w.from)}~${esc(w.to)} · ${money(w.sum)}원</title></rect><text x="${X(i).toFixed(1)}" y="${(Ys(w.sum) - 4).toFixed(1)}" text-anchor="middle" font-size="7.5" font-weight="700" fill="${w.isNow ? '#6B1D2F' : '#8A7C55'}">${esc(shortMoney(w.sum))}</text>` : '')).join('')}
            ${pts.length >= 2 ? `<polyline points="${pts.join(' ')}" fill="none" stroke="#123124" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />` : ''}
            ${pts.length >= 2 ? weeks.map((w, i) => (w.rank != null ? `<circle cx="${X(i).toFixed(1)}" cy="${Yr(w.rank).toFixed(1)}" r="3" fill="#123124" stroke="#fff" stroke-width="1.2"><title>${esc(w.from)} 주 · 평균 ${w.rank}위</title></circle>` : '')).join('') : ''}
            ${weeks.map((w, i) => `<text x="${X(i).toFixed(1)}" y="${H - 12}" text-anchor="middle" font-size="8" fill="${w.isNow ? '#6B1D2F' : '#A9A493'}" font-weight="${w.isNow ? '700' : '400'}">${esc(w.label)}</text>`).join('')}
            <text x="${L - 4}" y="${T + 2}" text-anchor="end" font-size="8" fill="#A9A493">매출</text>
            <text x="${W - R + 4}" y="${T + 2}" text-anchor="start" font-size="8" fill="#8A7C55">순위</text>
          </svg>
          <div class="anachart__legend">
            <span><i class="lg lg--bar"></i>주 매출</span>
            ${pts.length >= 2
              ? `<span><i class="lg lg--line"></i>‘${esc(kw || '대표 키워드')}’ 주 평균 순위(위로 갈수록 상위)</span>`
              : `<span class="anachart__wait">순위 선은 2주 이상 측정되면 표시됩니다${kw ? ` (‘${esc(kw)}’ 현재 ${esc((numeric[0] || {}).rank + '위')})` : ''}</span>`}
            <span><i class="lg lg--bar lg--now"></i>이번 주</span>
          </div>
        </div>`;
    } else {
      chart = `<div class="ana-empty">📈 매출 데이터 입력 대기 중<br /><span>달력에서 날짜별 매출을 입력하면 주 단위 매출 막대가, 순위가 2주 이상 쌓이면 꺾은선이 함께 그려집니다.</span></div>`;
    }

    // 이번 주 요일별 표 (월~일)
    const rows = WD.map((label, i) => {
      const d = addDays(wStart, i);
      const ds = ymdOf(d);
      const v = Number(salesOf(store)[ds]) || 0;
      const pv = Number(salesOf(store)[ymdOf(addDays(d, -7))]) || 0;
      const diff = (v && pv) ? v - pv : (v && !pv ? null : (pv && !v ? -pv : null));
      const isToday = ymdOf(today) === ds;
      return `<tr class="${isToday ? 'is-today' : ''}">
        <td>${label}${isToday ? ' <span class="ana-today">오늘</span>' : ''}</td>
        <td>${esc(ds.slice(5))}</td>
        <td>${v ? money(v) : '—'}</td>
        <td class="${diff > 0 ? 'up' : diff < 0 ? 'down' : ''}">${diff == null ? '—' : (diff > 0 ? '+' : '') + money(diff)}</td>
      </tr>`;
    }).join('');

    const growth = mk.beforeWeek && week.sum ? ((week.sum / mk.beforeWeek - 1) * 100) : null;

    openModal(`
      <div class="sheet sheet--wide">
        <div class="sheet__hd">
          <div><span class="kicker">${esc(store.shortName || store.name)} · ${esc(ymdOf(wStart))} ~ ${esc(wTo)}</span><h3>📊 매출 · 순위 분석</h3></div>
          <button class="sheet__x" type="button" data-act="close" aria-label="닫기">✕</button>
        </div>
        <div class="sheet__body">
          <div class="ana-cards ana-cards--2">
            <div class="ana-card">
              <span class="ana-card__k">마케팅 시작 전 (주간 평균)</span>
              <b class="ana-card__v">${mk.beforeWeek ? manwon(mk.beforeWeek) + '원' : '미입력'}</b>
              <span class="ana-card__s">${mk.start ? esc(mk.start) + ' 시작' : '시작일 미지정'}</span>
            </div>
            <div class="ana-card ana-card--key">
              <span class="ana-card__k">이번 주 누적 매출</span>
              <b class="ana-card__v">${week.sum ? manwon(week.sum) + '원' : '0원'}</b>
              <span class="ana-card__s">${week.days}일 입력${growth == null ? '' : ` · 전주 기준 ${growth >= 0 ? '+' : ''}${growth.toFixed(1)}%`}</span>
            </div>
          </div>

          <div class="field" style="margin-top:12px">
            <label>분석 기준 — 마케팅 시작일 · 시작 전 주간 평균 매출</label>
            <div class="ana-form">
              <input type="date" id="anaStart" value="${esc((mk.start || '').slice(0, 10))}" />
              <input type="number" id="anaBefore" inputmode="numeric" step="10000" placeholder="시작 전 주간 평균(원)" value="${mk.beforeWeek || ''}" />
              <button class="btn btn--sm btn--wine" type="button" data-act="ana-save">저장</button>
            </div>
          </div>

          <div class="ana-block">
            <div class="ana-block__hd"><b>주 단위 매출 · 순위 추이</b><span>최근 8주</span></div>
            ${chart}
          </div>

          <div class="ana-block">
            <div class="ana-block__hd"><b>이번 주 요일별 매출 체크</b><span>${esc(wStart.getMonth() + 1)}/${esc(wStart.getDate())} ~ ${esc(wTo.slice(5))}</span></div>
            <div class="ana-table-wrap">
              <table class="ana-table">
                <thead><tr><th>요일</th><th>날짜</th><th>당일 매출</th><th>전주 대비</th></tr></thead>
                <tbody>${rows}</tbody>
              </table>
            </div>
            ${week.sum ? '' : '<p class="ana-note" style="margin-top:7px">이번 주 매출이 아직 입력되지 않았습니다. 달력에서 날짜를 누르거나 [+ 오늘 매출 입력]을 눌러 기록해 주세요.</p>'}
          </div>
          <p class="ana-foot">주는 월요일~일요일 기준입니다. 매출은 매장에서 입력한 값, 순위는 유료 광고를 제외한 진성 순위(주 평균)입니다. 표본이 적을 때는 참고용으로만 활용해 주세요.</p>
        </div>
        <div class="sheet__foot">
          <button class="btn btn--ghost" type="button" data-act="close">닫기</button>
          <button class="btn btn--wine" type="button" data-act="sale-today">+ 오늘 매출 입력</button>
        </div>
      </div>`);
  }

  function saveAnalysisMeta() {
    const store = currentStore();
    store.mktgStart = $('#anaStart').value || '';
    store.beforeWeek = Number($('#anaBefore').value) || 0;
    save();
    if (dbOn()) {
      gasCall('saveStoreMeta', { email: S.session ? S.session.email : '', key: isMaster() ? DB.key : '', storeId: store.id, mktgStart: store.mktgStart, beforeWeek: store.beforeWeek })
        .catch(() => {});
    }
    closeModal();
    openSalesAnalysis();
    toast('분석 기준을 저장했습니다.');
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
    const dm = mine.filter((e) => e.dm && e.dm.slice(0, 7) === key).length;
    const scheduled = mine.filter((e) => e.phase === 'scheduled').length;
    const visits = visitsOf(store, { from: key + '-01', to: key + '-31' });
    const reviews = visits.filter((v) => v.review && v.review.slice(0, 7) === key).length;
    const none = mine.length === 0 && visits.length === 0;
    const v = (n) => (none ? '<span class="kpi__wait">집계 대기</span>' : n);

    $('#kpiRow').innerHTML = `
      <div class="kpi__box"><span class="kpi__label">총 DM 발송</span><span class="kpi__value">${v(dm)}</span></div>
      <div class="kpi__box"><span class="kpi__label">방문 확정</span><span class="kpi__value">${v(scheduled)}</span></div>
      <div class="kpi__box kpi__box--key"><span class="kpi__label">실제 방문</span><span class="kpi__value">${v(visits.length)}</span></div>
      <div class="kpi__box kpi__box--wine"><span class="kpi__label">후기 완료</span><span class="kpi__value">${v(reviews)}</span></div>`;
  }

  /* ---------- 체험단 리스트 ---------- */
  function renderExperiences(store) {
    const mine = S.exps.filter((e) => (!e.storeId || e.storeId === store.id));
    const active = mine.filter((e) => e.phase === 'scheduled');
    const done = mine.filter((e) => e.phase === 'completed').sort((a, b) => (a.visit < b.visit ? 1 : -1));
    const waiting = mine.filter((e) => e.phase === 'dm' || e.phase === 'reply');
    const sentDm = mine.filter((e) => e.dm);
    const open = S.ui.completedOpen !== false;

    $('#expSection').innerHTML = `
      <div class="exp__hd">
        <h3>🧑‍🍳 체험단 리스트</h3>
        <span class="cnt">방문 확정 ${active.length} · 완료 ${done.length}</span>
        <button class="linkbtn" type="button" data-act="search-open">기간 검색 ›</button>
      </div>
      ${sentDm.length ? `<p class="exp-note">📨 DM·초대 발송 <b>${sentDm.length}명</b> · 답장 대기 <b>${waiting.length}명</b> — 방문이 확정되면 아래 리스트에 표시됩니다.</p>` : ''}
      ${active.length
        ? `<div class="exp-grid">${active.map(expCard).join('')}</div>`
        : '<p class="exp-empty">방문 확정된 체험단이 없습니다. DM 답장과 방문일이 확정되면 이곳에 자동으로 표시됩니다.</p>'}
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
    const who = e.nick ? `${esc(e.nick)}${e.name ? ' · ' + esc(e.name) : ''}` : (e.name ? esc(e.name) : '—');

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
          <dl class="exp-info"><dt>이름</dt><dd>${who}</dd></dl>
          <dl class="exp-info"><dt>인원</dt><dd>${e.party ? esc(e.party) : '—'}</dd></dl>
          <dl class="exp-info"><dt>핸드폰 번호</dt><dd>${e.phone ? esc(e.phone) : '—'}</dd></dl>
          <dl class="exp-info exp-info--provide"><dt>제공 내역</dt><dd>${e.provide ? esc(e.provide) : '조율 중'}</dd></dl>
        </div>
        <div class="exp-card__foot">
          ${e.url
            ? `<a class="exp-url is-link" href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.url)}</a>`
            : `<span class="exp-url">${done ? '발행 URL 없음' : '후기 URL 등록 대기'}</span>`}
          ${rating}
          <button class="btn btn--sm ${done ? 'btn--wine' : 'btn--ghost'}" type="button" data-act="feedback" data-id="${e.id}">상세 보기</button>
        </div>
      </article>`;
  }

  function analysisHTML(e) {
    const real = typeof e.real === 'number' ? e.real : null;
    const hasData = real != null;
    return `
      <div class="analysis">
        <div class="analysis__hd">✦ 장마키 AI 계정 분석 · ${esc(e.account)}</div>
        ${hasData ? `
        <div class="analysis__grid">
          <dl class="analysis__cell"><dt>팔로워</dt><dd>${esc(e.followers || '—')}</dd></dl>
          <dl class="analysis__cell"><dt>평균 조회</dt><dd>${esc(e.views || '—')}</dd></dl>
          <dl class="analysis__cell"><dt>진성 비율</dt><dd>${real}%</dd></dl>
          <dl class="analysis__cell"><dt>최근 30일</dt><dd>${e.posts ? e.posts + '건' : '—'}</dd></dl>
        </div>
        <div class="analysis__bars">
          ${[['진성 팔로워', real], ['지역 일치', Math.min(99, real + 3)], ['체험단 이력', Math.min(96, 60 + (e.posts || 0) * 2)]].map((b) => `
            <div class="bar"><span style="width:58px">${b[0]}</span><span class="bar__track"><span class="bar__fill" style="width:${b[1]}%"></span></span><span>${b[1]}%</span></div>`).join('')}
        </div>` : `<p class="analysis__empty">계정 데이터 수집 전입니다. 계정 연동·분석이 끝나면 팔로워·진성 비율이 표시됩니다.</p>`}
      </div>`;
  }

  function openFeedback(id) {
    const e = S.exps.find((x) => x.id === id);
    if (!e) return;
    const ch = RP.CHANNEL[e.ch];
    const done = e.phase === 'completed';
    const fb = e.feedback || {};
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
              <div class="fb-hero__kicker">${ch.label} · ${esc(e.nick || e.name || e.account)} (${e.visit ? esc(e.visit) + ' 방문' : '방문일 미정'})</div>
              <div class="fb-hero__title">체험단 솔직 종합 평점</div>
            </div>
            <div class="fb-hero__score">
              <b>${done && e.rating ? e.rating : '예정'}</b> <span>${done ? '/ 10' : ''}</span>
            </div>
          </div>
          ${done ? `
            <div class="fb-block fb-block--good"><h4>👍 좋았던 점</h4>${esc(fb.good || '정리 전입니다.')}</div>
            <div class="fb-block fb-block--bad"><h4>🔧 부족한 점 (개선 요청)</h4>${esc(fb.bad || '정리 전입니다.')}</div>
            <div class="fb-block fb-block--warn"><h4>⚠️ 주의해야 할 점</h4>${esc(fb.warn || '정리 전입니다.')}</div>
          ` : `
            <div class="fb-block fb-block--warn" style="margin-top:12px">
              <h4>🕒 후기 예정</h4>
              방문 예정일은 <b>${e.visit ? esc(e.visit) : '미정'}</b>입니다. 방문 후 7일 이내에 후기 URL이 등록되면,
              좋았던 점 · 부족한 점 · 주의해야 할 점을 장마키 자동화 AI가 정리해 이 화면에서 보여드립니다.
            </div>
            <div class="fb-block" style="background:#fff;border-color:var(--line);color:#4A4433;margin-top:9px">
              <h4>🎁 제공 내역</h4>${e.provide ? esc(e.provide) : '조율 중입니다.'}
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
    $('#screenTasks').hidden = true;
    $('#screenMaster').hidden = false;
    renderSyncPanel();
    renderRevenue();
    renderFilters();
    renderMstList();
    renderMstCal();
    renderBannerManager();
    renderNoticeManager();
    syncChips();
  }

  function counts() {
    const c = { all: S.stores.length, normal: 0, due: 0, unpaid: 0 };
    S.stores.forEach((s) => { if (!s.internal) c[payStatus(s).group]++; });
    return c;
  }

  function renderRevenue() {
    const c = counts();
    const billed = S.stores.filter((s) => !s.internal);
    const all = billed.reduce((a, s) => a + s.fee, 0);
    const paid = billed.filter((s) => s.paid).reduce((a, s) => a + s.fee, 0);
    const paidCount = billed.filter((s) => s.paid).length;
    $('#revPanels').innerHTML = `
      <div class="rev__box">
        <div class="rev__label">이번 달 확정 매출</div>
        <div class="rev__value">${manwon(all)}</div>
        <div class="rev__sub">계약 ${billed.length}곳 · 월 이용료 기준</div>
      </div>
      <div class="rev__box">
        <div class="rev__label">예상 정산 매출</div>
        <div class="rev__value">${manwon(all)}</div>
        <div class="rev__sub">부가세 별도 · 청구 예정</div>
      </div>
      <div class="rev__box">
        <div class="rev__label">실제 입금 완료</div>
        <div class="rev__value">${manwon(paid)}</div>
        <div class="rev__sub">${paidCount ? `입금 확인 ${paidCount}곳` : '입금 확인 전'}</div>
      </div>`;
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
      if (!!a.internal !== !!b.internal) return a.internal ? -1 : 1;   // 대표님 전용 매장은 맨 위
      const rank = { unpaid: 0, due: 1, plan: 2, paid: 3 };
      const ra = rank[payStatus(a).key], rb = rank[payStatus(b).key];
      if (ra !== rb) return ra - rb;
      return a.name.localeCompare(b.name, 'ko');
    });
    if (f !== 'all') list = list.filter((s) => s.internal || payStatus(s).group === f);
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
    if (s.internal) return storeRowInternal(s);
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
              <option value="" ${s.payDay ? '' : 'selected'}>확인 중</option>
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

  /** 대표님 전용 매장 행 — 결제·세금계산서 없이 [화면 ↗]만 */
  function storeRowInternal(s) {
    return `
      <div class="srow srow--internal" data-store="${s.id}">
        <div class="srow__line1">
          <span class="srow__name" title="${esc(s.name)}">${esc(s.name)}</span>
          <span class="badge badge--own">👑 대표님 전용</span>
          <span class="badge badge--plan">네이버 블로그</span>
        </div>
        <div class="srow__line2">
          <span>blog.naver.com/${esc(s.blogId || '')}</span><span class="sep">·</span>
          <span>${esc(s.blogName || '')}</span><span class="sep">·</span>
          <span>60개 키워드 순위 추적</span>
        </div>
        <div class="srow__acts">
          <button class="btn btn--sm btn--gold" type="button" data-act="view-store" data-id="${s.id}">화면 ↗</button>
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
    S.stores.forEach((s) => { if (!s.payDay) return; (byDay[s.payDay] = byDay[s.payDay] || []).push(s); });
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
      ${S.stores.some((s) => !s.internal && !s.payDay) ? `<p class="mstcal__note">결제일 확인 중인 매장 ${S.stores.filter((s) => !s.internal && !s.payDay).length}곳은 달력에 표시되지 않습니다. 가맹점 리스트에서 결제일을 지정하면 바로 반영됩니다.</p>` : ''}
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
            : onb && onb.bizUrl
              ? `<div style="border:1px solid var(--line);border-radius:12px;background:#fff;padding:16px;text-align:center;font-size:12px;line-height:1.7">사업자등록증이 실시간 DB(Drive)에 보관되어 있습니다.<br /><a class="btn btn--sm btn--ghost" style="margin-top:8px" href="${esc(onb.bizUrl)}" target="_blank" rel="noopener">사업자등록증 열기 ↗</a></div>`
              : `<div style="border:1px dashed var(--gold);border-radius:12px;background:#FDF8EA;padding:18px;text-align:center;font-size:12px;color:#7A6224;line-height:1.7">
                 ${onb ? 'PDF 파일이 등록되어 있습니다.<br />원본은 아성투에버 정산 담당자에게 전달되었습니다.' : '점주가 아직 사업자등록증을 등록하지 않았습니다.<br />로그인 온보딩에서 첨부하면 이곳에 표시됩니다.'}
               </div>`}
          <dl style="margin-top:12px;display:grid;grid-template-columns:1fr 1fr;gap:7px">
            ${[['상호', s.name], ['대표자', s.ceo], ['사업자등록번호', s.bizNo], ['연락처', s.phone], ['세금계산서 이메일', s.taxEmail], ['월 이용료', money(s.fee) + '원'], ['계약금', s.contractFee ? money(s.contractFee) + '원' : '—'], ['결제일', s.payDay ? '매월 ' + s.payDay + '일' : '확인 중'], ['계산서 상태', s.taxIssued ? '발행완료' : '미발행']].map((r) => `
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
      save(); dbPushSoon();
      closeModal();
      renderRevenue(); renderFilters(); renderMstList(); renderMstCal(); renderTaskManager();
      toast(`${name} 매장을 가맹점으로 등록했습니다.`);
    });
  }

  /* ---------- 업무 지시 (마스터 전용 화면 · 시트 ‘업무지시_매장피클용’ 탭) ----------
     매장(거래처) 화면에는 업무 지시 UI를 두지 않는다. 대표님 마스터 콘솔의
     [📋 업무 지시 화면] 버튼으로만 진입하는 별도 화면(#screenTasks)에서 관리한다. */
  const TASK_KINDS = ['순위 수집', '체험단', '콘텐츠', '정산', '계정', '기타'];
  const TASK_STATUS = ['대기', '진행중', '완료', '보류'];
  let taskFilter = 'all';

  function taskStatusCls(s) { return s === '완료' ? 'is-done' : s === '진행중' ? 'is-doing' : 'is-wait'; }
  function storeLabel(id) {
    const s = (S.stores || []).find((x) => x.id === id);
    return s ? (s.shortName || s.name) : '전체 매장';
  }

  function taskRow(t) {
    return `
      <div class="task ${taskStatusCls(t.status)}" data-task="${esc(t.id)}">
        <div class="task__top">
          <span class="task__kind">${esc(t.kind || '업무')}</span>
          <b class="task__title">${esc(t.title)}</b>
          <span class="task__status">${esc(t.status || '대기')}</span>
        </div>
        <p class="task__body">${esc(t.body || '')}</p>
        ${t.rule ? `<p class="task__rule"><b>입력·처리 규칙</b> ${esc(t.rule)}</p>` : ''}
        <div class="task__meta">
          <span class="task__store">🏬 ${esc(storeLabel(t.storeId))}</span>
          <span>${esc(t.owner || '—')}</span>
          ${t.due ? `<span>마감 ${esc(t.due)}</span>` : ''}
          ${t.memo ? `<span class="task__memo">회신: ${esc(t.memo)}</span>` : ''}
          <span class="task__acts">
            <select data-act="task-status" data-id="${esc(t.id)}" aria-label="지시 상태">${TASK_STATUS.map((s) => `<option ${s === t.status ? 'selected' : ''}>${s}</option>`).join('')}</select>
            <button class="btn btn--sm btn--ghost" type="button" data-act="task-del" data-id="${esc(t.id)}">삭제</button>
          </span>
        </div>
      </div>`;
  }

  function renderTasksScreen() {
    const card = $('#taskScreenCard');
    if (!card) return;
    renderTaskManager();
  }

  function renderTaskManager() {
    const card = $('#taskScreenCard');
    if (!card) return;
    if (!isMaster()) { card.innerHTML = ''; return; }   // 거래처 계정에는 업무 지시 DOM을 만들지 않는다
    const all = S.tasks || [];
    const list = taskFilter === 'all' ? all : all.filter((t) => t.storeId === taskFilter);
    const doing = all.filter((t) => t.status === '진행중').length;
    const addStoreId = taskFilter !== 'all' ? taskFilter : ((S.stores[0] || {}).id || '');
    card.innerHTML = `
      <div class="slotcard__hd">
        <h3>📌 업무 지시 <span class="mute">(매장 피클용)</span></h3>
        <span class="cnt">전체 ${all.length}건 · 진행 ${doing}건</span>
        <span class="task__src">시트 ‘업무지시_매장피클용’ 탭과 동기화</span>
      </div>
      <div class="task-filter">
        <label for="tkFilter">매장 선택</label>
        <select id="tkFilter">
          <option value="all"${taskFilter === 'all' ? ' selected' : ''}>전체 매장 (${all.length})</option>
          ${S.stores.map((s) => `<option value="${esc(s.id)}"${taskFilter === s.id ? ' selected' : ''}>${esc(s.shortName || s.name)} (${all.filter((t) => t.storeId === s.id).length})</option>`).join('')}
        </select>
      </div>
      <div class="task-list">${list.length ? list.map((t) => taskRow(t)).join('')
        : `<p class="mst-empty">${taskFilter === 'all' ? '등록된 지시가 없습니다.' : '이 매장에 등록된 지시가 없습니다.'}</p>`}</div>
      <div class="task-add">
        <div class="row2">
          <select id="tkStore">${S.stores.map((s) => `<option value="${esc(s.id)}"${s.id === addStoreId ? ' selected' : ''}>${esc(s.shortName || s.name)}</option>`).join('')}</select>
          <select id="tkKind">${TASK_KINDS.map((k) => `<option>${k}</option>`).join('')}</select>
        </div>
        <input type="text" id="tkTitle" placeholder="지시 제목 (예: 플레이스 20개 키워드 순위 기록)" />
        <textarea id="tkBody" rows="2" placeholder="지시 내용"></textarea>
        <input type="text" id="tkRule" placeholder="입력·처리 규칙 (예: 75위 밖은 '75위권 밖'으로 기재, 추정 금지)" />
        <div class="row2">
          <input type="text" id="tkOwner" placeholder="담당 피클 (예: 안세은 대리)" />
          <input type="date" id="tkDue" />
        </div>
        <button class="btn btn--sm btn--green" type="button" data-act="task-add">지시 추가</button>
      </div>`;
  }

  function addTask() {
    const title = ($('#tkTitle').value || '').trim();
    if (!title) { toast('지시 제목을 입력해 주세요.', 'wine'); return; }
    const t = {
      id: 'T' + Date.now().toString(36).toUpperCase(),
      date: todayStr(),
      storeId: $('#tkStore').value,
      owner: ($('#tkOwner').value || '').trim() || '—',
      kind: $('#tkKind').value,
      title,
      body: ($('#tkBody').value || '').trim(),
      rule: ($('#tkRule').value || '').trim(),
      start: todayStr(),
      due: $('#tkDue').value || '',
      status: '대기',
      memo: '',
    };
    S.tasks = S.tasks || [];
    S.tasks.unshift(t);
    if (taskFilter !== 'all' && taskFilter !== t.storeId) taskFilter = t.storeId;   // 필터 밖에 추가해도 바로 보이게
    save(); dbPushSoon();
    renderTaskManager();
    toast(`${storeLabel(t.storeId)} 업무 지시를 추가했습니다. 시트와 동기화됩니다.`);
  }

  function openTaskReply(id) {
    const t = (S.tasks || []).find((x) => x.id === id);
    if (!t) return;
    openModal(`
      <div class="sheet">
        <div class="sheet__hd">
          <div><span class="kicker">${esc(t.kind || '업무')} · ${esc(t.owner || '—')}</span><h3>${esc(t.title)}</h3></div>
          <button class="sheet__x" type="button" data-act="close" aria-label="닫기">✕</button>
        </div>
        <div class="sheet__body">
          <p style="font-size:12.5px;line-height:1.65;color:var(--ink-2)">${esc(t.body || '')}</p>
          ${t.rule ? `<p class="task__rule" style="margin-top:8px"><b>입력·처리 규칙</b> ${esc(t.rule)}</p>` : ''}
          <div class="field" style="margin-top:12px">
            <label for="tkStatusSel">처리 상태</label>
            <select id="tkStatusSel">${TASK_STATUS.map((s) => `<option ${s === t.status ? 'selected' : ''}>${s}</option>`).join('')}</select>
          </div>
          <div class="field">
            <label for="tkMemo">회신 · 메모</label>
            <textarea id="tkMemo" rows="3" placeholder="처리 결과·진행 상황을 적어 주세요">${esc(t.memo || '')}</textarea>
          </div>
        </div>
        <div class="sheet__foot">
          <button class="btn btn--ghost" type="button" data-act="close">닫기</button>
          <button class="btn btn--wine" type="button" data-act="task-reply-save" data-id="${esc(t.id)}">회신 저장</button>
        </div>
      </div>`);
  }

  function saveTaskReply(id) {
    const t = (S.tasks || []).find((x) => x.id === id);
    if (!t) return;
    t.status = $('#tkStatusSel').value;
    t.memo = ($('#tkMemo').value || '').trim();
    t.updated = todayStr();
    save();
    closeModal();
    renderTaskManager();
    toast('회신을 저장했습니다.');
    if (dbOn()) {
      gasCall('replyTask', { email: S.session ? S.session.email : '', key: isMaster() ? DB.key : '', storeId: currentStore().id, id: t.id, status: t.status, memo: t.memo })
        .then(() => { S.sync.lastAt = nowStamp(); save(); syncChips(); })
        .catch(() => toast('시트 반영은 연결 후 다시 시도됩니다.', 'wine'));
    }
  }

  /* ---------- 실시간 DB 설정 카드 (마스터) ---------- */
  function renderSyncPanel() {
    const el = $('#syncPanel');
    if (!el) return;
    const sheetUrl = RP.CONFIG.sheetUrl;
    el.innerHTML = `
      <div class="sync__hd">
        <h3>🔗 실시간 DB</h3>
        <span class="js-sync-chip chip chip--sync" hidden></span>
      </div>
      <div class="sync__grid">
        <div><span>중앙 시트</span><b>${esc(RP.CONFIG.sheetName)}</b>${sheetUrl ? `<a href="${esc(sheetUrl)}" target="_blank" rel="noopener">열기 ↗</a>` : '<em>주소 미등록</em>'}</div>
        <div><span>Apps Script</span><b>${DB.url ? '연결됨' : '미설정 · 로컬 모드'}</b></div>
        <div><span>마지막 동기화</span><b>${esc(S.sync.lastAt || '—')}</b></div>
      </div>
      <div class="sync__form">
        <input type="url" id="dbUrl" placeholder="https://script.google.com/macros/s/.../exec" value="${esc(DB.url)}" />
        <input type="password" id="dbKey" placeholder="관리자 키(ADMIN_KEY)" value="${esc(DB.key)}" autocomplete="off" />
        <div class="sync__acts">
          <button class="btn btn--sm btn--wine" type="button" data-act="db-save">연결 저장</button>
          <button class="btn btn--sm btn--ghost" type="button" data-act="db-pull">지금 내려받기</button>
          <button class="btn btn--sm btn--gold" type="button" data-act="db-push">전체 올리기</button>
        </div>
      </div>
      <p class="sync__note">주소가 비어 있으면 이 브라우저 저장값만 쓰입니다. 주소·키는 이 기기에만 저장되고 공개되지 않습니다.</p>`;
  }

  function saveDbSettings() {
    const url = ($('#dbUrl').value || '').trim();
    const key = ($('#dbKey').value || '').trim();
    try {
      if (url) localStorage.setItem('rankingpass.gasUrl', url); else localStorage.removeItem('rankingpass.gasUrl');
      if (key) localStorage.setItem('rankingpass.adminKey', key); else localStorage.removeItem('rankingpass.adminKey');
    } catch (e) {}
    DB.url = url; DB.key = key;
    S.sync.mode = url ? 'remote' : 'local';
    S.sync.error = '';
    save();
    renderSyncPanel();
    syncChips();
    if (url) dbPull(false).then((ok) => { if (ok) { renderRevenue(); renderFilters(); renderMstList(); renderMstCal(); renderTaskManager(); renderBannerManager(); renderNoticeManager(); } });
    else toast('로컬 저장 모드로 전환했습니다.');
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
    save(); dbPushSoon();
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
        case 'kw-add': addKeyword(); break;
        case 'kw-edit': S.ui.kwEdit = !S.ui.kwEdit; save(); renderRank(); break;
        case 'kw-del': askDeleteKeyword(t.dataset.kw); break;
        case 'kw-del-yes': { const kw = t.dataset.kw; closeAllModals(); removeKeyword(kw); break; }
        case 'cal-prev': case 'cal-next': shiftMonth(act === 'cal-prev' ? -1 : 1); break;
        case 'day': openDayPopup(t.dataset.date); break;
        case 'day-empty': openDayPopup(t.dataset.date); break;
        case 'sale-today': if (SALES_UI) openDayPopup(todayStr()); break;
        case 'sales-analysis': if (SALES_UI) openSalesAnalysis(); break;
        case 'sale-chip': {
          if (!SALES_UI) break;
          const inp = $('#saleInput');
          if (inp) { inp.value = String(Number(t.dataset.amount) || 0); inp.dispatchEvent(new Event('input')); }
          break;
        }
        case 'sale-clear': {
          if (!SALES_UI) break;
          const inp = $('#saleInput');
          if (inp) { inp.value = ''; inp.dispatchEvent(new Event('input')); }
          break;
        }
        case 'sale-save': if (SALES_UI) saveSaleFromModal(t.dataset.date); break;
        case 'ana-save': saveAnalysisMeta(); break;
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
          if (n) { n.must = !n.must; save(); dbPushSoon(); renderNoticeManager(); renderNotices(); toast('공지 설정을 변경했습니다.'); }
          break;
        }
        case 'notice-del': {
          S.notices = S.notices.filter((x) => x.id !== id); save(); dbPushSoon(); renderNoticeManager(); renderNotices();
          toast('공지를 삭제했습니다.'); break;
        }
        case 'notice-add': addNotice(); break;
        case 'task-add': addTask(); break;
        case 'task-reply': openTaskReply(id); break;
        case 'task-reply-save': saveTaskReply(id); break;
        case 'task-del': {
          S.tasks = (S.tasks || []).filter((x) => x.id !== id);
          save(); dbPushSoon(); renderTaskManager();
          toast('업무 지시를 삭제했습니다.'); break;
        }
        case 'db-save': saveDbSettings(); break;
        case 'db-pull':
          dbPull(false).then((ok) => {
            if (!ok) return;
            renderSyncPanel(); renderRevenue(); renderFilters(); renderMstList(); renderMstCal();
            renderTaskManager(); renderBannerManager(); renderNoticeManager();
          });
          break;
        case 'db-push':
          if (!dbOn()) { toast('먼저 Apps Script 웹앱 주소를 저장해 주세요.', 'wine'); break; }
          dbPushMaster().then((ok) => { if (ok) toast('마스터 콘솔 값 전체를 시트에 올렸습니다.'); });
          break;
        case 'csv': downloadCsv(); break;
        case 'mst-logout': signOut(); break;
        default: break;
      }
    });

    // 마스터 콘솔 버튼
    const csvBtn = $('#btnCsv');
    if (csvBtn) csvBtn.addEventListener('click', downloadCsv);
    const storeView = $('#btnStoreView');
    if (storeView) storeView.addEventListener('click', () => { S.ui.adminStoreId = S.stores[0].id; save(); go('store'); });
    const taskScreenBtn = $('#btnTaskScreen');
    if (taskScreenBtn) taskScreenBtn.addEventListener('click', () => go('tasks'));
    const tasksBack = $('#btnTasksBack');
    if (tasksBack) tasksBack.addEventListener('click', () => go('master'));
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

    // 결제일 · 업무 지시 상태 변경
    document.addEventListener('change', (e) => {
      const sel = e.target.closest('select[data-act="payday"]');
      if (sel) {
        const s = S.stores.find((x) => x.id === sel.dataset.id);
        if (s) {
          s.payDay = sel.value ? Number(sel.value) : null;
          save(); dbPushSoon();
          renderFilters(); renderMstList(); renderMstCal(); renderRevenue();
          toast(s.payDay ? `${s.name} 결제일을 매월 ${s.payDay}일로 변경했습니다.` : `${s.name} 결제일을 ‘확인 중’으로 변경했습니다.`);
        }
      }
      const tf = e.target.closest('#tkFilter');
      if (tf) { taskFilter = tf.value; renderTaskManager(); }
      const ts = e.target.closest('select[data-act="task-status"]');
      if (ts) {
        const t = (S.tasks || []).find((x) => x.id === ts.dataset.id);
        if (t) {
          t.status = ts.value; t.updated = todayStr();
          save(); dbPushSoon(); renderTaskManager();
          toast(`지시 상태를 ‘${ts.value}’로 변경했습니다.`);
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
    save(); dbPushSoon();
    renderRevenue(); renderFilters(); renderMstList(); renderMstCal();
    if (S.ui.adminStoreId === id) renderStore();
    toast(`${s.name} 입금을 확인했습니다. 잠금이 해제됩니다.`);
  }
  function toggleTax(id) {
    const s = S.stores.find((x) => x.id === id);
    if (!s) return;
    s.taxIssued = !s.taxIssued;
    save(); dbPushSoon();
    renderMstList();
    toast(`${s.name} 세금계산서 ${s.taxIssued ? '발행완료' : '미발행'}로 변경했습니다.`);
  }

  function addNotice() {
    const title = ($('#nnTitle').value || '').trim();
    const body = ($('#nnBody').value || '').trim();
    const tag = $('#nnTag').value;
    if (!title) { toast('공지 제목을 입력해 주세요.', 'wine'); return; }
    S.notices.unshift({ id: 'n' + Date.now(), tag, date: todayStr(), must: tag === '필독', title, body: body || title });
    save(); dbPushSoon();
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
    dbInit();
    syncChips();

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

    // 실시간 DB — 접속 시 1회 + 30분마다 + 화면 복귀 시 자동 최신값 반영 (수동 새로고침 없음)
    if (dbOn()) {
      dbPull(true).then((ok) => { if (ok) refreshScreen(); });
      // 30분 주기 자동 동기화 — 입력 중인 팝업이 있으면 화면 갱신은 팝업을 닫을 때 반영
      setInterval(() => {
        if (!dbOn() || DB.busy) return;
        dbPull(true).then((ok) => { if (ok && !currentModal) refreshScreen(); });
      }, 30 * 60 * 1000);
      // 앱·탭으로 돌아올 때마다 즉시 최신값 반영
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible' || !dbOn() || DB.busy) return;
        dbPull(true).then((ok) => { if (ok && !currentModal) refreshScreen(); });
      });
    }
  }

  document.addEventListener('DOMContentLoaded', init);
  if (document.readyState === 'interactive' || document.readyState === 'complete') init();
})();
