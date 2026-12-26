import { save, persist } from './core/storage.js';
import { unlock, volume, suspend, se, bgm } from './core/audio.js';
import { View } from './render/view.js';
import { Match } from './game/match.js';
import { Derby } from './game/derby.js';
import { buildTeam } from './game/team.js';
import { TEAMS, teamById } from './data/teams.js';
import { MatchUI } from './ui/matchui.js';
import { Screens } from './ui/screens.js';
import { setStudio } from './ui/art.js';

const load3D = () => import('./render3d/index.js');

class App {
  /** three: 3D 表示の部品（読み込めなければ null でドット絵になる） */
  constructor(three) {
    this.root = document.getElementById('app'); this.canvas = document.getElementById('game'); this.three = three; this.makeView(); this.paused = false; this.freeze = 0; this.acc = 0; this.last = 0; this.boot = document.getElementById('boot');
    this.ui = new MatchUI(this); this.screens = new Screens(this); volume(save.settings);
    this.resize(); for (const e of ['resize', 'orientationchange']) addEventListener(e, () => { this.resize(); setTimeout(() => this.resize(), 250); });
    for (const e of ['pointerdown', 'pointerup', 'keydown']) addEventListener(e, unlock, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { suspend(document.hidden); if (document.hidden && this.match && !this.attract && !this.match.over) this.ui.pause(); this.last = 0; });
    addEventListener('scroll', () => { if (this.ext && (scrollX || scrollY)) scrollTo(0, 0); });
    document.addEventListener('gesturestart', e => e.preventDefault()); document.addEventListener('dblclick', e => e.preventDefault());
    this.startAttract(); this.screens.title(); requestAnimationFrame(t => this.frame(t));
  }

  makeView() {
    this.cg = false; this.view = null;
    if (this.three && save.settings.gfx !== 'retro') try { this.view = new this.three.View3D(this.canvas); this.studio = this.studio || new this.three.Studio(); this.cg = true; } catch (e) { console.warn('3D 表示を使えないため、ドット絵で表示します', e); document.getElementById('gl')?.remove(); this.fresh(); this.view = null; }
    this.view = this.view || new View(this.canvas); setStudio(this.cg ? this.studio : null); document.documentElement.classList.toggle('three', this.cg);
    this.view.onFire = () => { if (!this.attract) se('firework'); };
  }
  /** キャンバスは一度使うと種類を変えられないので、切り替えるときは新しくする */
  fresh() { const c = this.canvas.cloneNode(false); this.canvas.replaceWith(c); this.canvas = c; }
  /** 設定の「グラフィック」を反映する */
  async graphics() {
    if (save.settings.gfx !== 'retro' && !this.three) this.three = await load3D().catch(() => null);
    this.view.dispose(); this.fresh(); this.makeView(); this.startAttract(); this.resize();
  }

  measure() { const d = document.documentElement; return [innerWidth || d.clientWidth, innerHeight || d.clientHeight]; }
  /** iPhone のホーム画面から開くと、画面の高さが実際より短く伝わり下に帯が残る。その足りない分（縦持ちのときだけ） */
  hidden(w, ht) { const d = screen.height - ht; return navigator.standalone === true && w === screen.width && d > 0 && d <= 100 ? d : 0; }
  /** 帯の部分には背景しか映らない端末があるので、背景にも絵の下端の色を流しておく */
  band(t) {
    if (!this.ext || t - (this.bandT || 0) < 120) return; this.bandT = t; const el = this.screens.el, veil = !el ? null : el.classList.contains('title') ? [20, 16, 50, 0.45] : el.classList.contains('result') ? [22, 18, 48, 0.35] : this.cg ? [30, 20, 70, 0.78] : [22, 18, 48, 0.72];
    const c = this.view.edge(this.ext / this.root[this.rot ? 'clientWidth' : 'clientHeight'], this.rot, 14).map(p => `rgb(${p.map((v, i) => Math.round(veil ? v + (veil[i] - v) * veil[3] : v))})`); document.documentElement.style.backgroundImage = `linear-gradient(90deg,${c})`;
  }
  /** 縦持ちなら縦画面用の配置（tall）。設定で切ると、画面全体を 90 度回して横画面のまま遊べる（rot） */
  resize() {
    const [w, ht] = this.size = this.measure(); if (!w || !ht) return; // まだ大きさが決まっていない。frame() が決まりしだい呼び直す
    const touch = matchMedia('(pointer:coarse)').matches, portrait = ht > w * 1.05 && (touch || w < 700), tall = portrait && save.settings.tall, rot = portrait && !tall; this.rot = rot;
    if (this.tall !== undefined && this.tall !== tall && this.match && !this.attract) this.freeze = 0.8; // 傾けた瞬間の投球を見逃さないよう一息おく
    this.tall = tall;
    const W = rot ? ht : w, H = rot ? w : ht; document.documentElement.classList.toggle('rot', rot); document.documentElement.classList.toggle('narrow', !tall && W / H < 2.12); document.documentElement.classList.toggle('tall', tall);
    const ext = (this.ext = this.hidden(w, ht)), root = document.documentElement; if (ext) { root.style.setProperty('--page', screen.height + 'px'); root.classList.add('fullpage'); } else if (w !== screen.width) root.classList.remove('fullpage'); if (!ext) root.style.backgroundImage = '';
    const fullW = W + (rot ? ext : 0), fullH = H + (rot ? 0 : ext); document.documentElement.style.setProperty('--ext', ext + 'px'); // 絵だけ帯まで広げ、ボタンの位置と大きさは変えない
    this.root.style.width = fullW + 'px'; this.root.style.height = fullH + 'px'; document.documentElement.style.fontSize = Math.max(10, Math.min(30, tall ? Math.min(W / 25, H / 38) : Math.min(H / 24.4, W / 45))) + 'px';
    this.view.resize(fullW / fullH, tall); this.ui.fit(); this.view.opt && (this.view.opt.inset = this.inset());
  }
  inset() { const s = getComputedStyle(this.root).paddingRight; return 14 + (parseFloat(s) || 0) * (540 / (this.root.clientHeight || 540)); }
  /** 要素内の位置 0..1（回転を考慮） */
  localPoint(e, el) { const r = el.getBoundingClientRect(); return this.rot ? [(e.clientY - r.top) / r.height, (r.right - e.clientX) / r.width] : [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; }

  startAttract() {
    const i = Math.floor(Math.random() * 12), j = (i + 1 + Math.floor(Math.random() * 11)) % 12; this.attract = true; this.ui.stop();
    this.setMatch(new Match({ teams: [buildTeam(TEAMS[i].id), buildTeam(TEAMS[j].id, { uni: 0 })], innings: 9 }), ['day', 'dusk', 'night'][Math.floor(Math.random() * 3)]);
  }
  setMatch(m, time) { this.match = m; this.acc = 0; this.freeze = 0; this.paused = false; this.view.setMatch(m, { time, awayTeam: teamById[m.sides[0].team.id], homeTeam: teamById[m.sides[1].team.id], attract: this.attract, inset: this.inset() }); }

  /** cfg: { teams, side, innings, level, time, tieBreak, onEnd(match), onQuit } */
  play(cfg) {
    const S = save.settings; this.attract = false; this.screens.clear();
    const human = [cfg.side === 0, cfg.side === 1];
    const m = new Match({ teams: cfg.teams, innings: cfg.innings, human, level: cfg.level, assist: S.assist, autoThrow: S.autoThrow, autoPitch: S.autoPitch, tieBreak: cfg.tieBreak, maxExtra: cfg.tieBreak ? 1 : 3 });
    this.onEnd = cfg.onEnd; this.endT = 0; this.setMatch(m, cfg.time); this.ui.start(m, cfg);
  }
  derby(cfg) {
    this.attract = false; this.screens.clear(); const S = save.settings;
    const m = new Derby({ batter: cfg.batter, teams: cfg.teams, assist: S.assist, level: 'easy', seconds: cfg.seconds, slow: cfg.slow });
    this.onEnd = cfg.onEnd; this.endT = 0; this.setMatch(m, cfg.time || S.time); this.ui.start(m, cfg);
  }

  frame(t) {
    requestAnimationFrame(x => this.frame(x)); let dt = this.last ? Math.min(0.1, (t - this.last) / 1000) : 0; this.last = t;
    // アプリ内ブラウザなどでは起動時の大きさが 0 だったり、resize が届かなかったりするので毎フレーム見張る
    const [w, ht] = this.measure(); if (w !== this.size[0] || ht !== this.size[1]) this.resize(); if (!w || !ht) return;
    const m = this.match; if (!m || this.paused) return;
    if (this.freeze > 0) { this.freeze -= dt; } else {
      // 投球中はテンポを変えない（タイミングが変わってしまうため）
      this.acc += dt * (save.settings.fast && !this.attract && m.state !== 'flight' && m.state !== 'windup' ? 1.45 : 1);
      let n = 0; while (this.acc >= 1 / 60 && n++ < 8 && this.freeze <= 0) {
        this.acc -= 1 / 60; m.step(1 / 60);
        for (const e of m.drain()) { this.view.onEvent(e); if (!this.attract) this.ui.onEvent(e); if (e.t === 'hit' && e.q > 0.75 && !this.attract) this.freeze = 0.07; if (e.t === 'strike' || e.t === 'out' || e.t === 'strikeout') this.view.callT = 0.7; }
      }
      if (n >= 8) this.acc = 0;
    }
    this.view.callT = Math.max(0, (this.view.callT || 0) - dt); this.view.update(dt); this.view.draw(); this.band(t); if (this.boot) { this.boot.remove(); this.boot = null; }
    if (this.attract) { if (m.over) this.startAttract(); return; }
    this.ui.update();
    if (m.over && !this.endT) { this.endT = 1; const w = m.derby || m.human[m.winner]; bgm(null); setTimeout(() => { if (this.match === m) { this.ui.stop(); this.onEnd(m); } }, m.derby ? 1300 : 2600); if (!m.derby) { this.ui.toast(m.winner < 0 ? '引き分け' : m.walkoff ? 'サヨナラ！！' : 'ゲームセット！', true); if (w) se('cheerL'); } else this.ui.toast('しゅうりょう！', true); }
  }
}
addEventListener('error', () => persist());
document.fonts?.load("16px 'DotGothic16'").catch(() => {});
// 起動の失敗を index.html の案内に伝えるため、Promise の外で動かす
const start = three => setTimeout(() => { window.pugStadium = new App(three); });
if (save.settings.gfx === 'retro') start(null); else load3D().catch(e => { console.warn(e); return null; }).then(start);
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  // 新しい版が入ったら、タイトル画面にいるときだけ開き直す（試合中は次に開いたとき）
  if (navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', () => { if (document.querySelector('.press')) location.reload(); }, { once: true });
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
