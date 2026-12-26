// オフライン対応。ファイルを変えたら `node tools/build-sw.mjs` で一覧と版番号を作り直す。
/* BUILD */
const VERSION = 'c3af1653a5';
const FILES = [
  "./",
  "css/style.css",
  "fonts/dotgothic16-ja.woff2",
  "fonts/dotgothic16-latin.woff2",
  "fonts/mplus-rounded-latin.woff2",
  "fonts/mplus-rounded.woff2",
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
  "js/render3d/index.js",
  "js/render3d/park.js",
  "js/render3d/pug.js",
  "js/render3d/studio.js",
  "js/render3d/view3d.js",
  "js/ui/art.js",
  "js/ui/dom.js",
  "js/ui/matchui.js",
  "js/ui/screens.js",
  "manifest.webmanifest",
  "vendor/three.min.js"
];
/* /BUILD */
const CACHE = 'pugstadium-' + VERSION;
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
// 起動時に真っ黒になることがあった版。残っている端末では、新しい版が入りしだい一度だけ開き直す
const BROKEN = ['4fe2f92a3b', '4152dcca0d'].map(v => 'pugstadium-' + v);
self.addEventListener('activate', e => e.waitUntil((async () => {
  const old = (await caches.keys()).filter(k => k.startsWith('pugstadium-') && k !== CACHE);
  await Promise.all(old.map(k => caches.delete(k))); await self.clients.claim();
  // 完了を待つと activate と開き直しが互いに待ち合うので、待たない
  if (old.some(k => BROKEN.includes(k))) for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => {});
})()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // 版ごとに丸ごと保存しているので、同じ版のファイルだけで動くようキャッシュ優先
  e.respondWith(caches.open(CACHE).then(async c => (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' && (await c.match('./'))) || fetch(e.request)));
});
