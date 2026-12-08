/* 랭킹패스 서비스 워커 — 홈 화면 설치(PWA) 전용
   정책(2026-12-08 개정): 실시간 DB 웹앱이므로 캐시를 일절 사용하지 않는다.
   - install/activate 시 기존 rankingpass-* 캐시를 전부 삭제하고 CORE 사전 캐시도 하지 않는다.
   - fetch 는 항상 cache: 'no-store' 로 네트워크에서 직접 받아 브라우저 HTTP 캐시까지 우회한다.
   덕분에 HTML/JS/CSS 가 구버전으로 남지 않는다(오프라인 지원은 포기). */
const VERSION = 'rankingpass-v2.2.0-nocache';
const CACHE_PREFIX = 'rankingpass-';

/* 남아 있는 모든 랭킹패스 캐시 삭제 */
function clearOldCaches() {
  return caches.keys().then((keys) =>
    Promise.all(
      keys
        .filter((k) => k.indexOf(CACHE_PREFIX) === 0)
        .map((k) => caches.delete(k))
    )
  );
}

self.addEventListener('install', (e) => {
  e.waitUntil(clearOldCaches().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    clearOldCaches()
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'CLEAR_CACHES') {
    e.waitUntil(clearOldCaches());
  }
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  let url;
  try {
    url = new URL(req.url);
  } catch (err) {
    return;
  }
  if (url.origin !== self.location.origin) return;

  /* 브라우저 HTTP 캐시까지 우회해 항상 최신 응답을 받는다 */
  e.respondWith(
    fetch(new Request(req, { cache: 'no-store' })).catch(() =>
      caches.match(req).then((hit) => hit || Response.error())
    )
  );
});
