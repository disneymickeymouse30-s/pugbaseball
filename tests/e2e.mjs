// 実ブラウザで通し確認： npm run test:e2e（Playwright が必要）
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const PORT = +process.env.PORT || 8123, URL_ = `http://localhost:${PORT}/`, srv = spawn(process.execPath, [new URL('../tools/serve.mjs', import.meta.url).pathname, PORT]);
await new Promise(r => srv.stdout.once('data', r));
// 既定はレトロ表示。GFX=3d で 3D 表示のまま通す（描画が遅い環境では ONLY=名前の先頭 で分けて実行）
const GFX = process.env.GFX || 'retro', SLOW = GFX === '3d' ? 12 : 1, GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const b = await chromium.launch({ args: GL }), fails = []; const ok = (c, n) => { console.log(c ? '  ok ' : '  NG ', n); if (!c) fails.push(n); };
const open = async (ctx = {}, save) => {
  const c = await b.newContext({ ...devices['iPhone 13 landscape'], ...ctx, ...(SLOW > 1 && { deviceScaleFactor: 1 }) }), p = await c.newPage(); p.setDefaultTimeout(save?.settings?.gfx === '3d' ? 40000 : 5000 * SLOW);
  p.on('pageerror', e => ok(false, 'ページエラー: ' + e.message)); await p.addInitScript(() => { for (const [o, k] of [[Document.prototype, 'createElement'], [Element.prototype, 'setAttribute']]) { const f = o[k]; o[k] = function (n, ...a) { if (!/^[A-Za-z_:][\w:.-]*$/.test(n)) throw new Error(`Safari では使えない名前: ${n}`); return f.call(this, n, ...a); }; } });
  if (save !== null) await p.addInitScript(s => { if (!localStorage['pugstadium.save.v1']) localStorage['pugstadium.save.v1'] = s; }, JSON.stringify({ v: 1, seenTutorial: true, bones: 150, ...save, settings: { innings: 3, gfx: GFX, ...save?.settings } }));
  await p.goto(URL_); await p.waitForFunction(() => window.pugStadium); return [p, c];
};
/** 試合を早送りしつつ、人間の操作を画面のボタンで行う */
const autoplay = p => p.evaluate(async () => {
  const a = pugStadium, m = a.match, press = s => { const e = document.querySelector('#hud ' + s); if (e && !e.disabled) e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return !!e; };
  let last = null, n = 0, used = new Set();
  while (!m.over && n++ < 60 * 60 * 40) {
    m.step(1 / 60); for (const e of m.drain()) { a.view.onEvent(e); a.ui.onEvent(e); } a.ui.update(); if (n % 20 === 0) a.view.update(1 / 3); if (n % (a.cg ? 400 : 20) === 0) a.view.draw();
    if (m.humanBats && m.state === 'flight' && last !== m.pitch && m.flightT > m.pitch.T - 0.08 + m.rng.gauss(0.03)) { last = m.pitch; if (Math.abs(last.x) < 1.2 && Math.abs(last.y) < 1.2) { const s = n % 3 ? '.batpad .gold' : '.batpad .red'; if (press(s)) used.add('swing'); } }
    if (m.humanPitches && m.state === 'ready' && m.stateT > 0.3) { press('.type:nth-child(' + (1 + (n % 5)) + ')'); m.command('aim', [((n % 7) - 3) / 3, ((n % 5) - 2) / 2]); if (press('.act.big.red')) used.add('pitch'); }
    if (n % 600 === 0) await new Promise(r => setTimeout(r));
  }
  return { over: m.over, score: m.sides.map(s => s.score), used: [...used], inning: m.inning };
});
const tests = {
  '3D：立体表示・図鑑・レトロ切替': async () => {
    const [p] = await open({ deviceScaleFactor: 1 }, { settings: { innings: 3, gfx: '3d' } }); p.setDefaultTimeout(40000); ok(await p.evaluate(() => pugStadium.cg && !!document.getElementById('gl')), '3D で起動');
    await p.evaluate(async () => { const { save } = await import('./js/core/storage.js'), { PLAYERS } = await import('./js/data/players.js'); for (const x of PLAYERS) save.met[x.id] = 1; pugStadium.view.draw = () => {}; pugStadium.screens.zukan(); }); await p.waitForFunction(() => !pugStadium.studio.jobs.length);
    const drawn = () => p.evaluate(() => [...document.querySelectorAll('.pbtn canvas,.tmini canvas,.pcard canvas')].map(c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) n += d[i] > 200; return n / (d.length / 4); })); const a = await drawn(); ok(a.length > 25 && a.every(x => x > 0.08 && x < 0.95), `図鑑のパグと球団マークがすべて写る（${a.length}枚）`);
    await p.locator('.pcard canvas').tap(); ok(!(await p.locator('.flash').count()), '大きいパグをタップできる'); const e = await p.evaluate(async () => { const { PLAYERS, SPECIALS } = await import('./js/data/players.js'), { UMP, UMP_UNI } = await import('./js/render/sprites.js'), { TEAMS } = await import('./js/data/teams.js'); let n = 0; for (const x of [...PLAYERS, ...SPECIALS, UMP]) for (const mood of ['normal', 'happy', 'sad']) { const m = pugStadium.studio.model(x, x === UMP ? UMP_UNI : TEAMS[0].uni[0], 'field', mood); m.update(0, 0, 0, 'stand', 0, 1, false); m.root.traverse(o => { if (o.isMesh && o.geometry.attributes.position.array.some(v => !isFinite(v))) n++; }); m.dispose(); } return n; }); ok(e === 0, '全選手の形が作れる');
    await p.evaluate(() => pugStadium.screens.settings()); await p.locator('.opt', { hasText: 'レトロ' }).tap(); await p.waitForFunction(() => !pugStadium.cg && !document.getElementById('gl')); await p.waitForSelector('.setlist'); ok(await p.evaluate(() => { const v = pugStadium.view; v.draw(); return v.g.getImageData(400, 300, 1, 1).data[3] === 255 && !document.documentElement.classList.contains('three'); }), 'レトロに切り替わる');
    await p.locator('.opt', { hasText: '3D' }).tap(); await p.waitForFunction(() => pugStadium.cg && document.getElementById('gl')); ok(await p.evaluate(() => JSON.parse(localStorage['pugstadium.save.v1']).settings.gfx === '3d'), '3D に戻せて、設定が残る');
  },
  '3D とレトロ：カウントと走者の表示': async () => {
    for (const gfx of ['3d', 'retro']) {
      const [p, c] = await open({ deviceScaleFactor: 1 }, { settings: { innings: 3, gfx } }); await p.evaluate(() => { const a = pugStadium; a.screens.go('open', { me: 'kuro', op: 'carp', first: 1 }); a.paused = true; }); // 点灯と消灯の色が実際に違うこと
      const lit = await p.evaluate(() => { const a = pugStadium, m = a.match, bg = s => [...document.querySelectorAll(s)].map(e => getComputedStyle(e).backgroundColor), look = () => { a.ui.update(); return [...bg('.lamp i'), ...bg('.dia i')]; }; const off = look(); m.balls = 2; m.strikes = 1; m.outs = 1; m.bases = [m.off.lineup?.[0] || {}, null, {}]; const on = look(); return on.map((x, i) => (x !== off[i] ? 1 : 0)).join(''); });
      ok(lit === '1101010011', `カウントと走者が点灯する（${gfx} ${lit}）`); if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/lamp-${gfx}.png` }); await c.close();
    }
  },
  'ホーム画面起動：下の帯まで絵を広げる': async () => {
    const at = async (ext, tall) => {
      const c = await b.newContext({ viewport: { width: 402, height: 874 }, screen: { width: 402, height: 874 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' }), p = await c.newPage(); p.setDefaultTimeout(30000);
      await p.addInitScript(([ext, tall, gfx]) => { Object.defineProperty(window, 'innerHeight', { get: () => 812 }); if (ext) Object.defineProperty(navigator, 'standalone', { get: () => true }); localStorage['pugstadium.save.v1'] = JSON.stringify({ v: 1, seenTutorial: true, settings: { gfx, tall } }); }, [ext, tall, GFX]);
      await p.goto(URL_); await p.waitForFunction(() => window.pugStadium); await p.evaluate(() => pugStadium.screens.go('open', { me: 'kuro', op: 'carp', first: 1 })); await p.waitForSelector('.act.big'); await p.waitForTimeout(300);
      const r = await p.evaluate(() => { const q = s => document.querySelector(s).getBoundingClientRect(), v = s => ['left', 'top', 'width', 'height'].map(k => Math.round(q(s)[k])).join(); return { app: Math.round(q('#app').bottom), cv: Math.round(q('#game').bottom), ui: ['.act.big', '.course', '.sb', '.tip', '.types'].map(v).join(' ') }; }); if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/ext-${tall}-${ext}.png` }); if (ext) { // 広げた絵が切り取られる端末でも、背景の色で帯がなじむこと
        r.bg = await p.evaluate(() => { const s = getComputedStyle(document.documentElement); document.getElementById('app').style.clipPath = pugStadium.rot ? 'inset(0 62px 0 0)' : 'inset(0 0 62px 0)'; return s.backgroundImage.split('rgb').length - 1; }); r.page = await p.evaluate(() => document.documentElement.scrollHeight); await p.waitForTimeout(400); if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/clip-${tall}.png` });
      }
      await c.close(); return r;
    };
    for (const tall of [true, false]) { const x = await at(false, tall), y = await at(true, tall); ok(x.app === 812 && y.app === 874 && y.cv === 874, `絵が下端まで届く（${tall ? '縦画面' : '回転表示'} ${x.app}→${y.app}）`); ok(y.bg === 14 && y.page === 874, `帯の背景に下端の色が入る（${y.bg}色 高さ${y.page}）`); ok(tall ? x.ui === y.ui : x.ui.split(' ')[0] === y.ui.split(' ')[0], 'ボタンの位置と大きさは変わらない' + (x.ui === y.ui ? '' : ` ${x.ui} / ${y.ui}`)); }
  },
  '3D が使えない端末': async () => {
    const [p] = await open({}, { settings: { innings: 3, gfx: '3d' } }); await p.addInitScript(() => { const f = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : f.call(this, t, ...a); }; }); await p.reload(); await p.waitForFunction(() => window.pugStadium); await p.waitForSelector('#boot', { state: 'detached' }); ok(await p.evaluate(() => !pugStadium.cg && !document.getElementById('gl') && !!document.querySelector('.press')), 'WebGL がなければドット絵で動く');
    const c = await b.newContext({ serviceWorkers: 'block' }), q = await c.newPage(); await q.route('**/vendor/*', r => r.abort()); await q.goto(URL_); await q.waitForSelector('#boot', { state: 'detached' }); ok(await q.evaluate(() => !pugStadium.cg && !document.getElementById('boot-btn')), '3D の部品が届かなくてもドット絵で動く');
  },
  '通し：タイトル→オープン戦→結果→保存': async () => {
    const [p] = await open(); await p.tap('.press'); await p.tap('.c1'); await p.tap('text=後攻'); await p.tap('text=試合開始'); const r = await autoplay(p);
    ok(r.over && r.used.length === 2, `試合が成立（${r.score.join('-')} ${r.inning}回）`); await p.waitForSelector('.result .line'); ok(await p.locator('.mvp b').innerText(), 'MVP 表示');
    const s = await p.evaluate(() => JSON.parse(localStorage['pugstadium.save.v1'])); ok(s.totals.games === 1 && s.trophies.first && s.bones > 150 && Object.keys(s.career).length >= 9, '成績・トロフィー・ほねが保存される');
    await p.tap('text=メニューへ'); await p.reload(); ok((await p.evaluate(async () => (await import('./js/core/storage.js')).save.totals.games)) === 1, '再読み込みしても残る');
  },
  'ペナント：1 試合プレイ＋残りおまかせで閉幕': async () => {
    const [p] = await open(); await p.evaluate(() => pugStadium.screens.league()); await p.tap('text=開幕'); await p.tap('text=試合開始'); ok((await autoplay(p)).over, 'リーグ戦の試合が成立'); await p.waitForSelector('.result'); await p.tap('text=つぎへ');
    for (let i = 0; i < 10; i++) await p.tap('text=おまかせで進める'); const L = await p.evaluate(() => JSON.parse(localStorage['pugstadium.save.v1']).league); ok(L.done && L.titles.length === 8, 'タイトル 8 部門が決まる'); ok(Object.values(L.table).every(t => t.w + t.l + t.d === 11), '全球団 11 試合'); ok(Object.values(L.table).reduce((a, t) => a + t.w - t.l, 0) === 0, '勝敗の合計が一致'); await p.tap('text=個人成績'); await p.tap('text=順位表');
  },
  'トーナメント・ホームラン競争・スカウト・編成': async () => {
    const [p] = await open(); await p.evaluate(() => pugStadium.screens.cup()); await p.tap('text=抽選して出場'); await p.tap('text=試合開始'); ok((await autoplay(p)).over, 'トーナメントの試合が成立'); await p.waitForSelector('.result'); await p.tap('text=つぎへ'); const c = await p.evaluate(() => JSON.parse(localStorage['pugstadium.save.v1']).cup); ok(c.over || c.round === 1, '勝てば次へ、負ければ終了'); 
    await p.evaluate(() => pugStadium.screens.scout()); await p.tap('text=スカウトに行く'); await p.waitForSelector('text=なかまになった'); await p.evaluate(() => pugStadium.screens.lineup()); const s = await p.evaluate(() => JSON.parse(localStorage['pugstadium.save.v1'])); ok(s.owned.length === 1, 'スペシャルパグ獲得');
    const pit = await p.evaluate(async id => (await import('./js/data/players.js')).playerById[id].pos === 0, s.owned[0]); await p.locator(pit ? '.lineup>div:nth-child(2) .lrow' : '.lineup>div:nth-child(1) .lrow').first().tap(); await p.locator('.lrow', { hasText: '外' }).first().tap(); ok(await p.evaluate(id => Object.values(JSON.parse(localStorage['pugstadium.save.v1']).lineups).some(l => JSON.stringify(l).includes(id)), s.owned[0]), '獲得したパグを起用できる');
    await p.evaluate(() => pugStadium.screens.derby()); await p.tap('text=スタート！'); await p.waitForTimeout(200); ok((await autoplay(p)).over, 'ホームラン競争が時間で終わる'); await p.waitForSelector('text=もう一回');
  },
  'ポーズ・交代・縦持ち・キーボード': async () => {
    const [p] = await open(); await p.evaluate(() => pugStadium.screens.go('open', { me: 'dragon', op: 'bay', first: 1 })); await p.waitForSelector('.course'); await p.tap('.pausebtn'); await p.tap('text=投手交代'); await p.locator('.pickp').first().tap(); ok(await p.evaluate(() => pugStadium.match.def.pitcher.starter === false && !pugStadium.paused), '投手交代');
    await p.waitForSelector('.course'); await p.tap('.type.curve'); const box = await p.locator('.course').boundingBox(); await p.touchscreen.tap(box.x + box.width * 0.8, box.y + box.height * 0.3); const a = await p.evaluate(() => ({ ...pugStadium.match.pick })); ok(a.type === 'curve' && a.x > 0.7 && a.y > 0.4, 'タッチで球種とコースを選べる'); await p.keyboard.press('1'); await p.keyboard.press('Space'); ok(await p.evaluate(() => pugStadium.match.state === 'windup' && pugStadium.match.chosen.type === 'straight'), 'キーボードで投球');
    const [q] = await open(devices['iPhone 13'], { settings: { innings: 3, tall: false } }); await q.evaluate(() => pugStadium.screens.go('open', { me: 'dragon', op: 'bay', first: 1 })); await q.waitForSelector('.course'); await q.waitForTimeout(100); const r = await q.locator('.course').boundingBox(); await q.touchscreen.tap(r.x + r.width * 0.7, r.y + r.height * 0.8); const v = await q.evaluate(() => ({ ...pugStadium.match.pick, rot: pugStadium.rot })); ok(v.rot && v.x > 0.7 && v.y > 0.4, '縦持ちでも回転表示でコースが正しく選べる');
  },
  '縦画面：傾けて切り替え・1 試合・コース選び': async () => {
    const P = devices['iPhone 13'].viewport, [p] = await open(devices['iPhone 13']), st = () => p.evaluate(() => { const a = document.getElementById('app'); return { tall: pugStadium.tall, rot: pugStadium.rot, up: a.clientHeight > a.clientWidth, cls: document.documentElement.className }; });
    let s = await st(); ok(s.tall && !s.rot && s.up, '縦に持つと縦画面'); await p.tap('.press'); await p.tap('.c1'); await p.tap('text=後攻'); await p.tap('text=試合開始'); await p.waitForSelector('.course');
    const r = await p.locator('.course').boundingBox(); await p.touchscreen.tap(r.x + r.width * 0.8, r.y + r.height * 0.3); let v = await p.evaluate(() => ({ ...pugStadium.match.pick })); ok(v.x > 0.7 && v.y > 0.4, '縦画面でコースが正しく選べる'); await p.tap('.type.fork');
    const id = await p.evaluate(() => (pugStadium.match.__same = 1)); await p.setViewportSize({ width: P.height, height: P.width }); await p.waitForTimeout(500); s = await st(); v = await p.evaluate(() => ({ same: pugStadium.match.__same, t: pugStadium.match.pick.type, x: pugStadium.match.pick.x }));
    ok(!s.tall && !s.rot && !s.up && !/tall|rot/.test(s.cls), '横にすると今までの横画面'); ok(v.same === id && v.t === 'fork' && v.x > 0.7, '試合と選んだ球種・コースはそのまま'); await p.setViewportSize(P); await p.waitForTimeout(500); ok((await st()).tall, 'もう一度縦にすると縦画面へ戻る');
    ok((await autoplay(p)).over, '縦画面で 1 試合できる'); await p.waitForSelector('.result .line'); await p.tap('text=メニューへ'); await p.locator('.sub', { hasText: '設定' }).tap(); await p.locator('.set', { hasText: '縦持ちのとき' }).locator('.opt', { hasText: 'OFF' }).tap(); await p.waitForTimeout(200); s = await st(); ok(s.rot && !s.tall && !s.up, '設定で今までの回転表示にできる');
  },
  '起動：大きさが後から決まる・古いブラウザ・読み込み失敗': async () => {
    const boot = async (init, route) => { const c = await b.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1, serviceWorkers: 'block' }), p = await c.newPage(); p.setDefaultTimeout(30000); if (init) await p.addInitScript(init); if (route) await p.route('**/js/ui/screens.js', route); await p.goto(URL_); return p; };
    const p = await boot(() => { window.__zero = true; for (const k of ['innerWidth', 'innerHeight']) { const g = Object.getOwnPropertyDescriptor(window, k).get; Object.defineProperty(window, k, { get() { return window.__zero ? 0 : g.call(window); } }); } for (const k of ['clientWidth', 'clientHeight']) { const g = Object.getOwnPropertyDescriptor(Element.prototype, k).get; Object.defineProperty(Element.prototype, k, { get() { return window.__zero ? 0 : g.call(this); } }); } });
    await p.waitForFunction(() => window.pugStadium); await p.waitForTimeout(200); ok(await p.locator('#boot').count(), '大きさが 0 の間は読み込み表示'); await p.evaluate(() => { window.__zero = false; }); await p.waitForSelector('#boot', { state: 'detached' }); await p.tap('.press'); ok(await p.evaluate(() => document.getElementById('app').clientWidth > 300 && document.getElementById('game').width > 300), 'resize が来なくても大きさが直る');
    await p.context().close();
    const o = await boot(() => { delete Element.prototype.replaceChildren; delete window.structuredClone; }); await o.waitForSelector('#boot', { state: 'detached' }); await o.evaluate(() => { pugStadium.screens.lineup(); pugStadium.screens.setup('open'); }); ok(await o.locator('.tbtn').count() === 12, '新しい機能がなくても動く'); await o.context().close();
    for (const [n, r] of [['取得失敗', x => x.abort()], ['構文エラー', x => x.fulfill({ contentType: 'text/javascript', body: 'let let = 1' })]]) { const q = await boot(null, r); await q.waitForSelector('#boot-btn'); ok((await q.innerText('#boot-msg')).includes('起動できませんでした'), n + 'でも説明が出る'); }
  },
  'オフライン起動': async () => {
    const [p, c] = await open(); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForFunction(() => navigator.serviceWorker.controller); await c.setOffline(true); await p.reload(); await p.waitForFunction(() => window.pugStadium); await p.waitForSelector('.press'); ok(await p.evaluate(() => document.fonts.load("16px 'DotGothic16'").then(f => f.length > 0)), '通信なしで起動しフォントも出る');
  },
};
const only = process.env.ONLY, list = Object.entries(tests).filter(([n]) => !only || only.split(',').some(o => n.startsWith(o)));
const run = async ([n, f]) => { try { await f(); console.log('✔', n); } catch (e) { ok(false, `${n}: ${e.message.split('\n').slice(0, 3).join(' ')}`); } };
// 3D を使う項目は処理が重く、同時に動かすと他の項目まで時間切れになるので後から順番に
const heavy = ([n]) => /^3D|^起動/.test(n); await Promise.all(list.filter(t => !heavy(t)).map(run)); for (const t of list.filter(heavy)) await run(t);
await b.close(); srv.kill(); console.log(fails.length ? `失敗 ${fails.length} 件` : 'すべて合格'); process.exit(fails.length ? 1 : 0);
