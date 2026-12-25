// オフライン対応。ファイルを変えたら `node tools/build-sw.mjs` で一覧と版番号を作り直す。
/* BUILD */
const VERSION = '4152dcca0d';
const FILES = [
  "./",
  "css/style.css",
  "fonts/dotgothic16-ja.woff2",
  "fonts/dotgothic16-latin.woff2",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "index.html",
  "js/core/audio.js",
  "js/core/storage.js",
  "js/core/util.js",
  "js/data/players.js",
  "js/data/teams.js",
  "js/data/trophies.js",
  "js/game/ai.js",
  "js/game/batting.js",
  "js/game/derby.js",
  "js/game/field.js",
  "js/game/match.js",
  "js/game/physics.js",
  "js/game/pitching.js",
  "js/game/play.js",
  "js/game/progress.js",
  "js/game/quicksim.js",
  "js/game/team.js",
  "js/main.js",
  "js/render/sprites.js",
  "js/render/stadium.js",
  "js/render/view.js",
  "js/ui/dom.js",
  "js/ui/matchui.js",
  "js/ui/screens.js",
  "manifest.webmanifest"
];
/* /BUILD */
const CACHE = 'pugstadium-' + VERSION;
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('pugstadium-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // 版ごとに丸ごと保存しているので、同じ版のファイルだけで動くようキャッシュ優先
  e.respondWith(caches.open(CACHE).then(async c => (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' && (await c.match('./'))) || fetch(e.request)));
});
