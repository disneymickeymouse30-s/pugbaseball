// Safari と同じ系統のエンジン（WebKitGTK）で全画面と試合を通す： npm run test:webkit
// 必要なもの（Ubuntu）： apt-get install webkit2gtk-driver xvfb
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
// GFX=3d で 3D 表示のまま確認。PART=ui | hud | tall | match で分けて実行できる
const THREE = process.env.GFX === '3d', PART = process.env.PART || '', on = k => !PART || PART === k, Z = Math.max(0, ['', 'ui', 'hud', 'tall', 'match'].indexOf(PART)), PORT = 8190 + Z * 10, DRV = 8191 + Z * 10, DISP = ':' + (97 - Z), kids = [], sleep = ms => new Promise(r => setTimeout(r, ms));
const run = (c, a, env = {}) => { const p = spawn(c, a, { stdio: 'ignore', env: { ...process.env, ...env } }); p.on('error', e => { console.error(`${c} を起動できません: ${e.message}`); process.exitCode = 1; }); kids.push(p); };
run(process.execPath, [new URL('../tools/serve.mjs', import.meta.url).pathname, PORT]); run('Xvfb', [DISP, '-screen', '0', '1400x1000x24']); await sleep(800);
run('WebKitWebDriver', ['-p', DRV], { DISPLAY: DISP, WEBKIT_DISABLE_COMPOSITING_MODE: '1', LIBGL_ALWAYS_SOFTWARE: '1', WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS: '1', no_proxy: 'localhost', NO_PROXY: 'localhost' }); await sleep(800);
let sid; const fails = [], ok = (c, n) => { console.log(c ? '  ok ' : '  NG ', n); if (!c) fails.push(n); };
const wd = async (path, body, method = body ? 'POST' : 'GET') => { const r = await fetch(`http://127.0.0.1:${DRV}/session${sid ? '/' + sid + path : ''}`, { method, body: body && JSON.stringify(body), signal: AbortSignal.timeout(55000) }), j = await r.json(); if (j.value?.error) throw new Error(j.value.error + ': ' + j.value.message); return j.value; };
const js = (fn, ...args) => wd('/execute/async', { script: `const done = arguments[arguments.length - 1]; (${fn})(...[...arguments].slice(0, -1)).then(v => done({ v }), e => done({ e: String(e) }));`, args }).then(r => { if (r.e) throw new Error(r.e); return r.v; });
const shot = async n => process.env.SHOTS && writeFileSync(`${process.env.SHOTS}/${n}.png`, Buffer.from(await wd('/screenshot'), 'base64'));
try {
  sid = (await wd('', { capabilities: { alwaysMatch: { 'webkitgtk:browserOptions': { binary: process.env.MINIBROWSER || '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser', args: ['--automation'] } } } })).sessionId;
  await wd('/timeouts', { script: 50000, pageLoad: 20000 }); await wd('/window/rect', { width: 844, height: 440 }); await wd('/url', { url: `http://localhost:${PORT}/` }); for (let i = 0; i < 40; i++) { await sleep(500); if (await js(async () => !!document.querySelector('.press') && !document.getElementById('boot'))) break; }
  const s = await js(async () => ({ ua: navigator.userAgent, boot: document.getElementById('boot')?.innerText || '', title: !!document.querySelector('.press') }));
  console.log(s.ua); ok(s.title && !s.boot, 'タイトルが出る ' + s.boot.replace(/\s+/g, ' ')); await shot('title');
  if (s.title) {
    await js(async () => { (await import('./js/core/storage.js')).save.seenTutorial = true; window.__err = []; addEventListener('error', e => __err.push(e.message)); addEventListener('unhandledrejection', e => __err.push(String(e.reason))); });
    if (!THREE) await js(async () => { (await import('./js/core/storage.js')).save.settings.gfx = 'retro'; await pugStadium.graphics(); pugStadium.screens.title(); }); ok(await js(async t => pugStadium.cg === t, THREE), THREE ? '3D 表示' : 'レトロ表示');
    if (on('ui')) for (const [n, a] of [['menu', []], ['setup', ['open']], ['setup', ['exhibition']], ['leagueNew', []], ['cupNew', []], ['derby', []], ['lineup', []], ['scout', []], ['zukan', []], ['teams', []], ['records', []], ['trophies', []], ['tutorial', [0]], ['settings', []]]) {
      const e = await js(async (n, a) => { pugStadium.screens[n](...a); await new Promise(r => setTimeout(r, 60)); const el = pugStadium.screens.el, W = el.getBoundingClientRect(); if (!el.children.length) return '画面が空'; const out = [...el.querySelectorAll('footer *,header *')].find(x => { const r = x.getBoundingClientRect(); return r.width && (r.left < W.left - 1 || r.right > W.right + 1); }); return out ? 'はみ出し: ' + out.textContent.slice(0, 20) : ''; }, n, a).catch(e => e.message); ok(!e, `画面 ${n} ${a} ${e}`); await shot(n + a);
    }
    if (on('ui')) for (const [w, ht, tall] of [[447, 664, true], [447, 560, true], [447, 900, true], [447, 664, false], [447, 560, false], [447, 740, false], [844, 390, false]]) { // アプリ内表示の縦持ち、小さい機種など
      await wd('/window/rect', { width: w, height: ht + 38 }); await sleep(400);
      const e = await js(async tall => { (await import('./js/core/storage.js')).save.settings.tall = tall; pugStadium.resize(); const out = []; for (const [n, a] of [['menu', []], ['setup', ['exhibition']], ['leagueNew', []], ['cupNew', []], ['derby', []], ['lineup', []], ['scout', []], ['zukan', []], ['teams', []], ['records', []], ['trophies', []], ['tutorial', [3]], ['settings', []]]) { pugStadium.screens[n](...a); await new Promise(r => setTimeout(r, 60)); const el = pugStadium.screens.el, W = el.getBoundingClientRect(); for (const x of el.querySelectorAll('footer *,header *,.vsb')) { if (x.matches('.vsb') && x.scrollWidth > x.clientWidth + 1) { out.push('対戦カード'); break; } const r = x.getBoundingClientRect(); if (r.width && (r.left < W.left - 1 || r.right > W.right + 1 || r.top < W.top - 1 || r.bottom > W.bottom + 1)) { out.push(n + ':' + x.textContent.slice(0, 12)); break; } } } pugStadium.screens.setup('exhibition'); return [innerWidth, innerHeight, ...out]; }, tall);
      ok(e.length === 2, `はみ出しなし ${tall ? '縦画面' : ''} ${e.join(' ')}`); await shot(`size${w}_${ht}_${tall}`);
    }
    await js(async () => { (await import('./js/core/storage.js')).save.settings.tall = false; pugStadium.resize(); });
    if (on('hud')) for (const [w, ht, notch] of [[447, 794, 59], [447, 664, 0], [844, 390, 0], [844, 390, 59]]) { // 時計やノッチを避けて右へ寄っても投手を隠さない
      await wd('/window/rect', { width: w, height: ht + 38 }); await sleep(400);
      const r = await js(async notch => { const a = pugStadium; document.documentElement.style.setProperty('--sl', notch + 'px'); a.screens.go('open', { me: 'kuro', op: 'carp', first: 0 }); for (let i = 0; i < 90 && !document.querySelector('.act.big'); i++) await new Promise(r => setTimeout(r, 200)); await new Promise(r => setTimeout(r, a.cg ? 2500 : 3000)); const W = a.root.clientWidth, k = W / a.view.cv.width, pitcher = (a.cg ? a.view.at(-0.8, 18.44, 2)[0] : a.view.sx(0) - 40) * k, box = a.root.getBoundingClientRect(), end = s => { const q = document.querySelector(s).getBoundingClientRect(); return a.rot ? q.bottom - box.top : q.right - box.left; }; return [Math.round(Math.max(end('.sb'), end('.info'))), Math.round(pitcher)]; }, notch);
      ok(r[0] <= r[1], `得点表示が投手に重ならない ${w}x${ht} 余白${notch}：${r.join(' ≦ ')}`); await shot(`hud${w}_${ht}_${notch}`);
    }
    if (on('tall')) for (const [ht, st, sb] of [[664, 0, 0], [560, 0, 0], [900, 59, 34]]) for (const first of [0, 1]) { // 縦画面：投手から捕手までが得点表示とボタンの間に見える
      await wd('/window/rect', { width: 447, height: ht + 38 }); await sleep(300);
      const r = await js(async (st, sb, first) => { const a = pugStadium, D = document.documentElement.style; D.setProperty('--sl', '0px'); D.setProperty('--st', st + 'px'); D.setProperty('--sb', sb + 'px'); (await import('./js/core/storage.js')).save.settings.tall = true; a.resize(); a.screens.go('open', { me: 'kuro', op: 'giants', first }); for (let i = 0; i < 90 && !document.querySelector('.act.big'); i++) await new Promise(r => setTimeout(r, 200)); await new Promise(r => setTimeout(r, a.cg ? 2500 : 3000));
        const k = a.root.clientHeight / a.view.cv.height, q = s => document.querySelector(s).getBoundingClientRect(), z = a.view.cam.z; return { top: Math.max(q('.sb').bottom, q('.info').bottom), head: (a.cg ? a.view.at(0, 18.44, 3.4)[1] : a.view.sy(18.44) - 34 * z) * k, foot: (a.cg ? a.view.at(0, 0, 0.72)[1] : a.view.sy(-1.2)) * k, ctl: first ? q('.types').top : q('.act.big').top, right: q('.info').right, sb: q('.sb').right, pause: q('.pausebtn').left, W: innerWidth, bottom: Math.max(...[...document.querySelectorAll('.act')].map(e => e.getBoundingClientRect().bottom)), H: innerHeight - sb }; }, st, sb, first);
      ok(r.top <= r.head + 2 && r.foot <= r.ctl + 8 && r.right <= r.W && r.sb <= r.pause && r.bottom <= r.H, `縦画面の試合が収まる ${ht} ${first ? '投球' : '打撃'}：表示${Math.round(r.top)} 投手${Math.round(r.head)} 下端${Math.round(r.foot)} ボタン${Math.round(r.ctl)}`); await shot(`tall${ht}_${first}`);
    }
    await js(async () => { for (const k of ['--st', '--sb']) document.documentElement.style.removeProperty(k); (await import('./js/core/storage.js')).save.settings.tall = false; });
    await js(async () => document.documentElement.style.removeProperty('--sl')); await wd('/window/rect', { width: 844, height: 440 }); await sleep(400);
    if (on('match')) for (const first of [0, 1]) {
      const r = await js(async first => {
        const a = pugStadium; a.screens.go('open', { me: 'fawn', op: 'bay', first }); for (let i = 0; i < 90 && !document.querySelector('#hud .act.big'); i++) await new Promise(r => setTimeout(r, 200)); await new Promise(r => setTimeout(r, a.cg ? 2500 : 3000)); const m = a.match, used = new Set(), press = s => { const e = document.querySelector('#hud ' + s); if (e && !e.disabled) { e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); used.add(s); } };
        window.__go = async () => { let n = 0, last; while (!m.over && n++ < 144000) { m.step(1 / 60); for (const e of m.drain()) { a.view.onEvent(e); a.ui.onEvent(e); } a.ui.update(); if (n % 30 === 0) a.view.update(0.5); if (n % (a.cg ? 600 : 30) === 0) a.view.draw(); if (m.humanBats && m.state === 'flight' && last !== m.pitch && m.flightT > m.pitch.T - 0.06) { last = m.pitch; press('.batpad .gold'); } if (m.humanPitches && m.state === 'ready' && m.stateT > 0.3) press('.act.big.red'); if (n % 600 === 0) await new Promise(r => setTimeout(r)); } return { over: m.over, score: m.sides.map(s => s.score), used: [...used] }; };
        return document.querySelectorAll('#hud button').length;
      }, first); ok(r >= 3, '操作ボタンが出る'); await shot('match' + first);
      const g = await js(async () => window.__go()); ok(g.over && g.used.length === 2, `試合が終わる ${g.score.join('-')}`); await sleep(3200); ok(await js(async () => !!document.querySelector('.result')), '結果画面が出る'); await shot('result' + first);
    }
    await js(async () => { pugStadium.startAttract(); pugStadium.screens.title(); }); await wd('/window/rect', { width: 420, height: 800 }); await sleep(800);
    ok(await js(async () => pugStadium.rot && document.getElementById('app').clientWidth > document.getElementById('app').clientHeight), '縦持ちで回転表示'); await shot('portrait');
    const errs = await js(async () => window.__err); ok(!errs.length, 'エラーなし ' + errs.slice(0, 3).join(' / '));
  }
} catch (e) { ok(false, e.message); }
finally { if (sid) await wd('', null, 'DELETE').catch(() => {}); for (const k of kids) k.kill(); }
console.log(fails.length ? `失敗 ${fails.length} 件` : 'すべて合格'); process.exit(fails.length ? 1 : 0);
