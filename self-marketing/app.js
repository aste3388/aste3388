/* 장사 마스터키 랜딩 — 인터랙션 & 신청 폼 */
(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;

  /* ---------- 1. 모션 준비 ---------- */
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduce) root.classList.add('anim');

  /* ---------- 2. 헤더 상태 ---------- */
  var hd = doc.getElementById('hd');
  function onScroll() {
    if (!hd) return;
    hd.classList.toggle('is-scrolled', window.scrollY > 12);
    toggleBar();
  }

  /* ---------- 3. 모바일 메뉴 ---------- */
  var burger = doc.getElementById('burger');
  var mnav = doc.getElementById('mnav');
  function closeMenu() {
    if (!mnav) return;
    mnav.classList.remove('is-open');
    mnav.setAttribute('aria-hidden', 'true');
    if (burger) burger.setAttribute('aria-expanded', 'false');
    doc.body.style.overflow = '';
  }
  if (burger && mnav) {
    burger.addEventListener('click', function () {
      var open = mnav.classList.toggle('is-open');
      mnav.setAttribute('aria-hidden', open ? 'false' : 'true');
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
      doc.body.style.overflow = open ? 'hidden' : '';
    });
    mnav.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', closeMenu);
    });
  }

  /* ---------- 4. 스크롤 등장 ---------- */
  var revealEls = [].slice.call(doc.querySelectorAll('.reveal'));
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          e.target.classList.add('in');
          io.unobserve(e.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    revealEls.forEach(function (el) { io.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add('in'); });
  }

  /* ---------- 5. 모바일 하단 바 (신청 섹션에서는 숨김) ---------- */
  var mbar = doc.getElementById('mbar');
  var applySec = doc.getElementById('apply');
  function toggleBar() {
    if (!mbar) return;
    var narrow = window.innerWidth <= 760;
    if (!narrow) { mbar.classList.remove('is-on'); return; }
    var passedHero = window.scrollY > 320;
    var inApply = false;
    if (applySec) {
      var r = applySec.getBoundingClientRect();
      inApply = r.top < window.innerHeight * 0.55 && r.bottom > 0;
    }
    mbar.classList.toggle('is-on', passedHero && !inApply);
  }

  /* ---------- 6. 수강료 카드 → 희망 과정 자동 선택 ---------- */
  var courseSel = doc.getElementById('f-course');
  doc.querySelectorAll('.js-pick').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var v = btn.getAttribute('data-course');
      if (courseSel && v) courseSel.value = v;
    });
  });

  /* ---------- 7. 신청 폼 ---------- */
  var form = doc.getElementById('applyForm');
  var err = doc.getElementById('formErr');
  var done = doc.getElementById('done');
  var btn = doc.getElementById('formBtn');
  var nameEl = doc.getElementById('f-name');
  var phoneEl = doc.getElementById('f-phone');
  var indEl = doc.getElementById('f-industry');
  var agreeEl = doc.getElementById('f-agree');
  var honey = doc.getElementById('f-company');
  var ENDPOINT = form ? form.getAttribute('action') : '';

  function fail(msg) {
    if (err) err.textContent = msg;
    if (btn) { btn.disabled = false; btn.textContent = '수강 신청 완료하기'; }
  }

  function digits(s) { return (s || '').replace(/[^0-9]/g, ''); }

  if (form) {
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (err) err.textContent = '';

      if (honey && honey.value) return; /* 봇 */

      var name = (nameEl.value || '').trim();
      var tel = digits(phoneEl.value);
      var industry = indEl.value;
      var course = courseSel ? courseSel.value : '';

      if (name.length < 2) { nameEl.focus(); return fail('성함을 정확히 입력해 주세요.'); }
      if (tel.length < 9 || tel.length > 11) { phoneEl.focus(); return fail('연락처를 숫자로 정확히 입력해 주세요. (예: 010-0000-0000)'); }
      if (!industry) { indEl.focus(); return fail('업종을 선택해 주세요.'); }
      if (!course) { courseSel.focus(); return fail('희망 과정을 선택해 주세요.'); }
      if (!agreeEl.checked) { agreeEl.focus(); return fail('개인정보 수집 및 이용에 동의해 주세요.'); }

      var body = new URLSearchParams();
      body.append('entry.349047482', name);
      body.append('entry.969346464', phoneEl.value.trim());
      body.append('entry.1696382822', industry);
      body.append('entry.1481893773', course);
      body.append('entry.1020951302', '동의합니다');

      btn.disabled = true;
      btn.textContent = '신청 중…';

      fetch(ENDPOINT, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: body.toString()
      }).then(function () {
        showDone();
      }).catch(function () {
        /* 구글 응답을 읽을 수 없는 환경(오프라인·차단) 대비 2차 시도: 폼 직접 전송 */
        try {
          var f = doc.createElement('form');
          f.action = ENDPOINT; f.method = 'POST'; f.target = 'hiddenSink';
          f.style.display = 'none';
          body.forEach(function (v, k) {
            var i = doc.createElement('input');
            i.type = 'hidden'; i.name = k; i.value = v; f.appendChild(i);
          });
          doc.body.appendChild(f); f.submit();
          setTimeout(showDone, 900);
        } catch (e) {
          fail('전송에 실패했습니다. 번거롭지만 010-2829-2837 로 전화 주시면 바로 안내드리겠습니다.');
        }
      });
    });
  }

  function showDone() {
    if (form) form.hidden = true;
    if (done) {
      done.hidden = false;
      done.setAttribute('tabindex', '-1');
      done.focus({ preventScroll: true });
      var top = done.getBoundingClientRect().top + window.scrollY - 90;
      window.scrollTo({ top: top, behavior: reduce ? 'auto' : 'smooth' });
    }
  }

  var again = doc.getElementById('againBtn');
  if (again) {
    again.addEventListener('click', function () {
      if (done) done.hidden = true;
      if (form) {
        form.hidden = false;
        form.reset();
        if (err) err.textContent = '';
        if (btn) { btn.disabled = false; btn.textContent = '수강 신청 완료하기'; }
      }
    });
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', toggleBar);
  onScroll();
})();
