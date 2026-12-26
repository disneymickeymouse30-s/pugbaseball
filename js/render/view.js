// 試合の状態を読んで描くだけ。試合の結果には一切影響しない。
import { clamp, lerp } from '../core/util.js';
import { BASES, HOME_POS, pathPoint, wallR } from '../game/field.js';
import { pitchAt, atBody } from '../game/pitching.js';
import { SWING_LAG } from '../game/batting.js';
import { sprite, UMP, UMP_UNI, MASCOT, MANAGER, OX as SX, OY as SY } from './sprites.js';
import { buildStadium, BOARD, PX, W, H, bgX, bgY } from './stadium.js';

const ZX = 7, ZY = 7.5, ZC = 12; // コース座標 → ドット
const FONT = "'DotGothic16', monospace";

/** 1 列の画素から等間隔に n 色（まわりをならす） */
export function pick(d, n, rev) { const L = d.length / 4, out = []; for (let i = 0; i < n; i++) { const a = Math.floor((i / n) * L), b = Math.max(a + 1, Math.floor(((i + 1) / n) * L)), s = [0, 0, 0]; for (let k = a; k < b; k++) for (let j = 0; j < 3; j++) s[j] += d[k * 4 + j]; out.push(s.map(v => v / (b - a))); } return rev ? out.reverse() : out; }

export class View {
  constructor(canvas, overlay = false) { this.cv = canvas; this.g = canvas.getContext('2d', { alpha: overlay }); this.cam = { x: 0, y: 6.8, z: 3 }; this.t = 0; this.parts = []; this.cheer = 0; this.shake = 0; this.pops = []; this.trail = []; }

  resize(aspect, tall) {
    this.tall = null;
    if (tall) { this.cv.width = 540; this.cv.height = Math.round(540 / clamp(aspect, 1 / 2.4, 1)); this.band(0.12, 0.72); return; }
    this.cv.height = 540; this.cv.width = Math.round(540 * clamp(aspect, 1.2, 2.4));
  }
  /** 縦画面で、得点表示とボタンにはさまれた見える範囲（画面の高さに対する割合） */
  band(top, bot) { const H = this.cv.height; this.tall = { top: top * H, bot: Math.max(bot, top + 0.2) * H }; }

  setMatch(m, opt = {}) {
    this.m = m; this.opt = opt; const time = opt.time || 'day', key = [time, m.sides[0].team.id, m.sides[1].team.id].join();
    if (this.key !== key) { this.key = key; this.st = buildStadium(time, opt.homeTeam, opt.awayTeam); }
    this.night = time === 'night'; this.cam = { x: 0, y: 6.8, z: this.tall ? 2.4 : 3 }; this.parts = []; this.pops = []; this.cheer = 0; this.trail = []; this.attract = opt.attract;
  }

  // ───── 演出の入口 ─────
  onEvent(e) {
    const m = this.m, b = m.play && m.play.ball;
    if (e.t === 'hit') { this.shake = e.q > 0.75 ? 0.22 : 0.08; this.burst(0, 0.6, 12, e.q > 0.75 ? 14 : 6, ['#ffffff', '#ffe060', '#ff9a40']); if (e.q > 0.82) this.pop('カキーン！', 0, 6, 12, '#ffe060'); }
    if (e.t === 'hbp') { const s = m.plunked.bats === 'L' ? 3.3 : -3.3; this.shake = 0.12; this.burst(s, 0, 14, 8, ['#ffffff', '#ffe060']); this.pop('ゴツン！', s, 1, 40, '#ffb0a0'); }
    if (e.t === 'homerun') { this.cheer = 9; this.pop(`推定 ${e.dist}m`, 0, 10, 50, '#ffffff', true); this.fire = 6; }
    if (e.t === 'run') { this.cheer = Math.max(this.cheer, 2.4); this.confetti(0, 2, 26); }
    if (e.t === 'land' && b) this.dust(b.x, b.y, 5);
    if (e.t === 'dive' && b) this.dust(b.x, b.y, 12);
    if (e.t === 'wall' && b) this.dust(b.x, b.y, 8);
    if (e.t === 'out' && m.play) { const r = m.play.r.find(q => q.out && q.outAt && q.p === e.p); if (r) { const p = r.outAt; if (e.how !== 'fly') this.dust(p[0], p[1], 8); this.pop('アウト！', p[0], p[1], 40, '#ff6a5a'); } }
    if (e.t === 'error' && b) this.pop('ポロリ…', b.x, b.y, 38, '#8fd0ff');
    if (e.t === 'end') { this.cheer = 20; this.fire = 12; }
  }
  pop(text, x, y, z, color, fixed) { this.pops.push({ text, x, y, z, color, t: 0, fixed }); }
  burst(x, y, z, n, cols) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.3, v = 20 + Math.random() * 60; this.parts.push({ x: x * PX, y: y * PX, z, vx: Math.cos(a) * v, vy: 0, vz: Math.sin(a) * v, g: 60, life: 0.35 + Math.random() * 0.25, c: cols[i % cols.length], s: 2 }); } }
  dust(x, y, n) { for (let i = 0; i < n; i++) this.parts.push({ x: x * PX, y: y * PX, z: 1, vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 14, vz: 12 + Math.random() * 20, g: 70, life: 0.4 + Math.random() * 0.3, c: i % 2 ? '#e8c89a' : '#c8a070', s: 2 }); }
  confetti(x, y, n) { const c = ['#ff5a6a', '#ffd84a', '#5ac8ff', '#7ae07a', '#ff9af0']; for (let i = 0; i < n; i++) this.parts.push({ x: x * PX + (Math.random() - 0.5) * 60, y: y * PX, z: 30 + Math.random() * 40, vx: (Math.random() - 0.5) * 60, vy: 0, vz: 20 + Math.random() * 50, g: 55, life: 1.2 + Math.random(), c: c[i % 5], s: 2 }); }
  firework() {
    const c = ['#ff6a7a', '#ffe060', '#7ae0ff', '#a0ff90', '#ffa0ff'][Math.floor(Math.random() * 5)], x = this.cam.x * PX + (Math.random() - 0.5) * 260, y = this.cam.y * PX, z = 20 + Math.random() * 60;
    for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283, v = 46 + (i % 2) * 22; this.parts.push({ x, y, z, vx: Math.cos(a) * v, vy: 0, vz: Math.sin(a) * v, g: 26, life: 0.9, c, s: 2 }); }
    this.onFire && this.onFire();
  }

  dispose() {}
  /** 画面の下端（回転表示では右端）から frac の位置の色を、画面の左から順に n 個 */
  edge(frac, rot, n) { const { width: w, height: h } = this.cv, d = rot ? this.g.getImageData(Math.floor(w * (1 - frac)) - 3, 0, 1, h).data : this.g.getImageData(0, Math.floor(h * (1 - frac)) - 3, w, 1).data; return pick(d, n, rot); }

  update(dt) {
    this.t += dt; const m = this.m; if (!m) return;
    this.cheer = Math.max(0, this.cheer - dt); this.shake = Math.max(0, this.shake - dt);
    for (const p of this.parts) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vz -= p.g * dt; if (p.z < 0) { p.z = 0; p.vx *= 0.8; } }
    this.parts = this.parts.filter(p => p.life > 0);
    for (const p of this.pops) p.t += dt; this.pops = this.pops.filter(p => p.t < 1.3);
    if (this.fire > 0) { this.fire -= dt; if ((this.nextFire = (this.nextFire || 0) - dt) <= 0) { this.nextFire = 0.55; this.firework(); } }
    // カメラ
    let tx = 0, ty = 6.8, tz = 3, k = 4;
    const pl = m.state === 'live' || (m.play && m.state === 'call') ? m.play : null;
    if (pl && pl.kind !== 'steal') {
      const b = pl.ball; tz = pl.hr ? 1.7 : 2; k = 5;
      if (pl.hr && (b.z <= 0.01 || pl.t > 5.4)) { const r = pl.r.find(q => q.isBatter); if (r) { [tx, ty] = pathPoint(r.pos); ty += 3; tz = 2.4; k = 3; } }
      else { tx = b.x * 0.9; ty = b.y + Math.min(b.z, 26) * 0.55; }
      if (m.state === 'call' && !pl.hr) k = 2;
    } else if (pl) { ty = 19; tz = 2.2; }
    if (m.state === 'intro' || m.state === 'change' || m.state === 'over') { ty = 30; tz = 1.6; k = 1.6; }
    if (this.attract && !pl) { tz = 2.3; ty = 15; }
    if (this.tall) { // 横幅がせまいぶん、投手から捕手までが見える範囲にちょうど入る大きさにする
      const { top, bot } = this.tall, H = this.cv.height, room = bot - top;
      if (!pl && ty === 6.8) { tz = clamp(room / 148, 2, 3.6); ty = (top + (room - 148 * tz) / 2 + 133 * tz - H / 2) / (PX * tz); }
      else { tz = Math.max(tz * 0.76, H / (175 * PX) + 0.005); ty += ((top + bot) / 2 - H / 2) / (PX * tz); }
    }
    const e = 1 - Math.exp(-k * dt), c = this.cam;
    c.z = lerp(c.z, tz, e); if (Math.abs(c.z - tz) < 0.004) c.z = tz;
    if (this.tall) c.z = Math.max(c.z, this.cv.height / (175 * PX) + 0.005);
    const hw = this.cv.width / 2 / c.z / PX, hh = this.cv.height / 2 / c.z / PX;
    tx = clamp(tx, -103 + hw, 103 - hw); ty = clamp(ty, -31 + hh, 144 - hh);
    if (103 - hw < 0) tx = 0;
    c.x = lerp(c.x, tx, e); c.y = lerp(c.y, ty, e); if (this.tall) c.y = clamp(c.y, -31 + hh, 144 - hh); // 動いている途中も球場の外を映さない
  }

  // ───── 描画 ─────
  sx(x) { return Math.round((x - this.cam.x) * PX * this.cam.z + this.cv.width / 2 + this.jx); }
  sy(y, z = 0) { return Math.round((this.cam.y - y) * PX * this.cam.z - z * this.cam.z + this.cv.height / 2 + this.jy); }

  draw() {
    const { g, cv, cam, m } = this; if (!m || !cv.width) return;
    const z = cam.z; this.jx = this.shake ? Math.round((Math.random() - 0.5) * this.shake * 40) : 0; this.jy = this.shake ? Math.round((Math.random() - 0.5) * this.shake * 40) : 0;
    g.imageSmoothingEnabled = false;
    g.fillStyle = this.st.sky; g.fillRect(0, 0, cv.width, cv.height);
    const f = this.cheer > 0 ? 1 + (Math.floor(this.t * 7) % 2) : Math.floor(this.t * 1.2) % 9 === 0 ? 1 : 0;
    g.drawImage(this.st.frames[f], 0, 0, W, H, this.sx(0) - bgX(0) * z, this.sy(0) - bgY(0) * z, W * z, H * z);
    this.board();
    const list = []; this.actors(list); list.sort((a, b) => b.y - a.y);
    for (const a of list) if (a.sh !== false) this.shadow(a.x, a.y, 7);
    this.under(); for (const a of list) this.actor(a);
    this.ball(); this.over();
    for (const p of this.parts) { g.fillStyle = p.c; const s = p.s * z; g.fillRect(Math.round((p.x / PX - cam.x) * PX * z + cv.width / 2), Math.round((cam.y * PX - p.y) * z - p.z * z + cv.height / 2), s, s); }
    for (const p of this.pops) this.text(p.text, p.fixed ? cv.width / 2 : this.sx(p.x), p.fixed ? cv.height * 0.34 : this.sy(p.y, p.z) - p.t * 26, p.color, 30);
    if (m.state === 'live') this.radar();
  }
  text(s, x, y, color, size) { const g = this.g; g.font = `${size}px ${FONT}`; g.textAlign = 'center'; g.lineWidth = 6; g.lineJoin = 'round'; g.strokeStyle = '#1d1420'; g.strokeText(s, x, y); g.fillStyle = color; g.fillText(s, x, y); }
  shadow(x, y, r) { const g = this.g, z = this.cam.z; g.fillStyle = 'rgba(20,16,40,.28)'; const X = this.sx(x), Y = this.sy(y); g.fillRect(X - r * z, Y - 1.5 * z, r * 2 * z, 3 * z); g.fillRect(X - (r - 2) * z, Y - 2.5 * z, (r - 2) * 2 * z, 5 * z); }
  actor(a) {
    const g = this.g, z = this.cam.z, X = this.sx(a.x), Y = this.sy(a.y, a.z || 0); if (X < -150 || X > this.cv.width + 150 || Y < -20 || Y > this.cv.height + 180) return;
    const c = sprite(a.p, a.uni, a.face, a.pose, a.role), w = c.width * z;
    if (a.flip) { g.save(); g.translate(X, 0); g.scale(-1, 1); g.drawImage(c, -SX * z, Y - SY * z, w, w); g.restore(); } else g.drawImage(c, X - SX * z, Y - SY * z, w, w);
  }

  actors(out) {
    const m = this.m, t = this.t, dU = m.def.team.uni, oU = m.off.team.uni, live = m.play && (m.state === 'live' || m.state === 'call') ? m.play : null;
    const happy = m.state === 'over' || (live && live.hr);
    const F = live && live.f ? live.f : m.fielders().map((p, i) => ({ i, p, x: HOME_POS[i][0], y: HOME_POS[i][1], act: 'idle' }));
    const st = m.state, frame = Math.floor(t * 11) % 4;
    for (const f of F) {
      if (!f || !f.p) continue;
      let face = 'front', pose = 'stand', flip = false; const role = f.i === 1 ? 'catcher' : 'field';
      if (f.act === 'dive') { face = 'side'; pose = 'dive'; flip = (f.dx ?? 1) < 0; }
      else if (f.act === 'throw') { face = Math.abs(f.dx) > Math.abs(f.dy) * 0.5 ? 'side' : f.dy > 0 ? 'back' : 'front'; flip = f.dx < 0; pose = 'throw'; }
      else if (f.act === 'catch' || f.act === 'tag') { pose = 'catch'; face = f.y > 45 ? 'front' : 'side'; flip = f.x > 0; }
      else if (f.act === 'oops' || f.act === 'sad') pose = 'sad';
      else if (f.moving) { pose = 'run' + frame; if (Math.abs(f.dx) > Math.abs(f.dy) * 0.75) { face = 'side'; flip = f.dx < 0; } else face = f.dy > 0 ? 'back' : 'front'; }
      else if (live) { const b = live.ball, dx = b.x - f.x, dy = b.y - f.y; if (Math.abs(dx) > Math.abs(dy)) { face = 'side'; flip = dx < 0; } else face = dy > 0 ? 'back' : 'front'; }
      else if (f.i === 1) { face = 'back'; pose = 'crouch'; }
      else if (f.i === 0) {
        if (st === 'windup') pose = m.stateT < 0.36 ? 'wind1' : m.stateT < 0.78 ? 'wind2' : 'throw'; else if (st === 'flight') pose = 'throw';
        if (pose !== 'stand' && f.p.throws === 'L') flip = true;
      } else if (st === 'windup' || st === 'flight') pose = 'squat';
      if (m.over) pose = m.sides[m.winner] === m.def ? 'cheer' + (Math.floor(t * 5 + f.i * 0.4) % 2) : m.winner < 0 ? pose : 'sad';
      if (m.over && (pose[0] === 'c' || pose === 'sad')) face = 'front';
      out.push({ x: f.x, y: f.y, p: f.p, uni: dU, face, pose, flip, role });
    }
    // 走者
    const runner = (p, pos, dir, moving, r) => {
      const [x, y] = pathPoint(pos), i = Math.min(3, Math.floor(pos)); let right = i === 0 || i === 3; if (dir < 0) right = !right;
      let pose = moving ? 'run' + (Math.floor(t * 13 + pos) % 4) : 'stand';
      if (happy && live && live.hr) pose = Math.floor(t * 4) % 3 === 0 ? 'cheer1' : pose;
      const left = r && !moving ? r.goal !== undefined && i > 0 : false;
      out.push({ x, y: y + (r && !moving ? 0.4 : 0), p, uni: oU, face: pose[0] === 'c' ? 'front' : 'side', pose, flip: pose[0] === 'c' ? false : left ? i !== 3 : !right, role: 'run' });
    };
    if (live && live.r) {
      for (const r of live.r) {
        if (r.scored) { if (!live.hr) continue; continue; }
        if (r.out) { if (live.t - r.outT < 0.7) out.push({ x: r.outAt[0], y: r.outAt[1], p: r.p, uni: oU, face: 'front', pose: 'sad', role: 'run' }); continue; }
        if (r.isBatter && r.pos < 0.01) { this.batter(out, 'swing3'); continue; }
        runner(r.p, r.pos, r.dir, r.moving, r);
      }
      if (live.hr) { // 本塁でお出迎え
        const n = live.t > 3 ? 6 : 0;
        for (let i = 0; i < n; i++) { const p = m.off.order[(m.off.bat + 2 + i) % 9].p, a = 0.5 + i * 0.9; out.push({ x: Math.cos(a) * 5.4, y: Math.sin(a) * 3.4 - 1, p, uni: oU, face: 'front', pose: 'cheer' + (Math.floor(t * 5 + i * 0.6) % 2) }); }
      }
      if (live.kind === 'steal' && !m.afterK) this.batter(out, 'bat');
    } else if (st !== 'intro' && st !== 'change') {
      const hurt = st === 'call' && m.stateT < 0.85 ? m.plunked : null; // 当たった直後はまだ打席にいる
      if (hurt) this.batter(out, 'sad', hurt);
      const R = m.stealing ? m.previewRunners() : m.bases.map((ref, i) => ref && { p: ref.p, pos: i + 1.07 }).filter(Boolean).filter(r => !(hurt && r.p === hurt));
      for (const r of R) runner(r.p, r.pos, 1, r.stealing && r.pos - Math.floor(r.pos) > 0.11 && st !== 'ready', { goal: 0 });
      if (!m.over && !(st === 'call' && m.next === 'batter')) {
        let pose = 'bat'; const s = m.swing;
        if (m.buntSign && (st === 'windup' || st === 'flight')) pose = 'bunt';
        if (s) { const e = m.flightT - s.at; pose = s.kind === 'bunt' ? 'bunt' : st === 'call' ? 'swing3' : e < 0.045 ? 'swing1' : e < 0.17 ? 'swing2' : 'swing3'; }
        this.batter(out, pose);
      }
    }
    // 審判・監督・マスコット（みんなパグ）
    const mid = live && live.kind === 'hit';
    const ump = (x, y, face, pose = 'stand', flip) => out.push({ x, y, p: UMP, uni: UMP_UNI, face, pose, flip, role: 'ump' });
    const lp = this.callT > 0 ? 'cheer0' : 'squat';
    if (!m.derby || st !== 'x') { ump(mid ? -6 : 4, -6.6, 'back', lp); ump(24.5, 24, 'side', 'stand', true); ump(-24.5, 24, 'side'); if (!m.derby) ump(5, 48, 'front'); }
    const bounce = i => (this.cheer > 0 ? 'cheer' + (Math.floor(t * 5 + i) % 2) : 'stand');
    const [a, h] = m.sides;
    out.push({ x: 22, y: 2.6, p: MASCOT, uni: h.team.uni, face: 'front', pose: this.cheer > 0 || Math.floor(t * 1.5) % 6 === 0 ? 'cheer' + (Math.floor(t * 5) % 2) : 'stand', role: 'coach' });
    out.push({ x: 26.5, y: 6.4, p: MANAGER, uni: h.team.uni, face: 'front', pose: bounce(1), role: 'coach' }, { x: -26.5, y: 6.4, p: { ...MANAGER, id: 'manager2', look: { ...MANAGER.look, coat: 'black' } }, uni: a.team.uni, face: 'front', pose: bounce(2), role: 'coach' });
  }
  batter(out, pose, who) {
    const m = this.m, p = who || m.batterNow || m.batter, L = p.bats === 'L', q = m.pitch;
    const back = !who && pose === 'bat' && m.state === 'flight' && !q.hbp && atBody(q, p.bats) ? clamp((m.flightT / q.T - 0.6) * 5, 0, 1) * 1.3 : 0; // 体に近い球はのけぞってよける
    const x = 3.3 + back;
    out.push({ x: L ? x : -x, y: -0.2, p, uni: m.off.team.uni, face: who ? 'front' : 'side', pose, flip: L, role: 'bat' });
  }

  /** ストライクゾーンやカーソル（選手の下に敷くもの） */
  under() {}
  over() {
    const m = this.m, g = this.g, z = this.cam.z, st = m.state;
    if (this.attract || !(st === 'ready' || st === 'windup' || st === 'flight') || !(m.humanBats || m.humanPitches)) return;
    const X = x => this.sx(0) + x * ZX * z, Y = y => this.sy(0, ZC + y * ZY);
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2; g.strokeRect(X(-1.1), Y(1.1), 2.2 * ZX * z, 2.2 * ZY * z);
    g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 1; for (const q of [-0.37, 0.37]) { g.beginPath(); g.moveTo(X(q), Y(1.1)); g.lineTo(X(q), Y(-1.1)); g.moveTo(X(-1.1), Y(q)); g.lineTo(X(1.1), Y(q)); g.stroke(); }
    const ring = (x, y, r, c, w = 3) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); };
    if (m.humanPitches && !m.humanBats) { const a = m.pitch || { aimX: m.pick.x, aimY: m.pick.y }, x = X(a.aimX), y = Y(a.aimY); ring(x, y, 4 * z, '#ff5a4a'); g.fillStyle = '#ff5a4a'; g.fillRect(x - 1.5, y - 6 * z, 3, 12 * z); g.fillRect(x - 6 * z, y - 1.5, 12 * z, 3); }
    if (m.humanBats && st === 'flight' && m.assist && !m.swing) {
      const p = m.pitch, left = p.T - SWING_LAG - m.flightT, x = X(p.x), y = Y(p.y), now = Math.abs(left) < 0.05;
      g.globalAlpha = 0.85; ring(x, y, 3.4 * z, now ? '#ffe040' : '#ffffff', now ? 6 : 2);
      if (left > 0) ring(x, y, (3.4 + left * 26) * z, now ? '#ffe040' : left < 0.2 ? '#ffb040' : '#7ae0ff', 3); g.globalAlpha = 1;
    }
  }

  ball() {
    const m = this.m, z = this.cam.z, g = this.g; let x, y, h, r = 2;
    if (m.state === 'flight' && m.pitch) {
      const p = m.pitch, u = m.flightT / p.T, c = pitchAt(p, Math.min(u, 1.05)), hand = p.bx !== undefined && m.def.pitcher.p.throws === 'L' ? -1 : 1;
      x = lerp(-1.4 * hand, 0, u) + (c.x * ZX * Math.min(1, u * 1.1)) / PX; y = lerp(17, 0, u); h = lerp(17, ZC, u) + c.y * ZY * u; r = lerp(2, 3, u);
    } else if (m.state === 'live' && m.play) { const b = m.play.ball; x = b.x; y = b.y; h = b.z * PX; if (m.play.holder) { x += 0.8; h = 10; if (m.play.holder.act === 'catch') h = 12; } r = 2 + clamp(b.z / 18, 0, 1.4); if (b.over && b.z <= 0) return; }
    else { this.trail.length = 0; return; }
    if (h > 0 && !(m.play && m.play.ball.over)) { const R = 1.8 * z; g.fillStyle = 'rgba(20,16,40,.4)'; g.fillRect(this.sx(x) - R, this.sy(y) - R * 0.5, R * 2, R); }
    const X = this.sx(x), Y = this.sy(y, h), q = Math.round(r * z);
    this.trail.push([x, y, h]); if (this.trail.length > 7) this.trail.shift();
    if (!(m.play && m.play.holder && m.state === 'live')) this.trail.forEach(([a, b, c], i) => { g.fillStyle = `rgba(255,255,255,${i * 0.06})`; const s = q * (0.4 + i * 0.07); g.fillRect(this.sx(a) - s, this.sy(b, c) - s, s * 2, s * 2); });
    g.fillStyle = '#1d1420'; g.fillRect(X - q, Y - q + 2, q * 2, q * 2 - 4); g.fillRect(X - q + 2, Y - q, q * 2 - 4, q * 2);
    g.fillStyle = '#ffffff'; g.fillRect(X - q + 2, Y - q + 2, q * 2 - 4, q * 2 - 4); g.fillStyle = '#ff5a5a'; g.fillRect(X - q + 3, Y - 1, 2, 2); g.fillRect(X + q - 5, Y - 1, 2, 2);
  }

  /** センターのスコアボード */
  board() {
    const m = this.m, g = this.g, z = this.cam.z, X = this.sx(0) + (BOARD.x - bgX(0)) * z, Y = this.sy(0) + (BOARD.y - bgY(0)) * z; if (Y + BOARD.h * z < 0 || Y > this.cv.height) return;
    g.save(); g.translate(X, Y); g.scale(z, z); g.font = `11px ${FONT}`; g.textBaseline = 'alphabetic';
    const T = (s, x, y, c = '#fff8e0') => { g.fillStyle = c; g.textAlign = 'center'; g.fillText(s, x, y); };
    if (m.derby) { T('ホームラン競争', 117, 26, '#ffe060'); g.font = `26px ${FONT}`; T(`${m.count}本`, 117, 60); g.restore(); return; }
    const n = Math.max(9, m.inning), from = Math.max(0, n - 9);
    for (let i = 0; i < 9; i++) T(from + i + 1, 66 + i * 15, 15, '#9ad0a8'); T('計', 214, 15, '#ffe060');
    m.sides.forEach((s, j) => { const y = 36 + j * 22; g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(4, y - 15, 226, 1); T(s.team.short, 28, y, s === m.off ? '#ffe060' : '#fff8e0'); for (let i = 0; i < 9; i++) { const v = s.line[from + i]; if (v !== undefined) T(v, 66 + i * 15, y); } T(s.score, 214, y, '#ffe060'); });
    g.restore();
  }

  radar() {
    const m = this.m, g = this.g, pl = m.play, R = 122, x0 = this.cv.width - R - (this.opt.inset || 14), y0 = this.tall ? this.tall.top + 10 : 78, k = R / 172, X = x => x0 + R / 2 + x * k, Y = y => y0 + R - 13 - y * k;
    g.fillStyle = 'rgba(16,28,30,.62)'; g.fillRect(x0, y0, R, R - 12); g.strokeStyle = '#fff8e0'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(X(0), Y(0));
    for (let a = -45; a <= 45; a += 6) { const t = (a * Math.PI) / 180, w = wallR(t); g.lineTo(X(w * Math.sin(t)), Y(w * Math.cos(t))); } g.lineTo(X(0), Y(0)); g.stroke();
    g.beginPath(); BASES.forEach((b, i) => (i ? g.lineTo(X(b[0]), Y(b[1])) : g.moveTo(X(0), Y(0)))); g.stroke();
    const dot = (x, y, c, s) => { g.fillStyle = c; g.fillRect(X(x) - s, Y(y) - s, s * 2, s * 2); };
    for (const f of pl.f || []) dot(f.x, f.y, '#7ac0ff', 2.5); for (const r of pl.r || []) if (!r.out && !r.scored) dot(...pathPoint(r.pos), '#ff7a5a', 3.2); dot(pl.ball.x, pl.ball.y, '#ffffff', 3);
  }
}
