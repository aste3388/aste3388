/* 랭킹패스 서비스 워커 — 홈 화면 설치(PWA) 및 오프라인 최소 지원
   정책: 네트워크 우선, 실패 시 캐시. HTML은 캐시를 갱신하며 항상 최신을 우선한다. */
const VERSION = 'rankingpass-v2.0.0';
const CORE = [
  './',
  './index.html',
  './style.css',
  './js/data.js',
  './js/app.js',
  './manifest.webmanifest',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/apple-touch-icon.png',
  './assets/favicon.png',
  './assets/banner-gejang.jpg',
  './assets/banner-gejang-sm.jpg',
  './assets/PretendardVariable.woff2'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
  );
});
