// 3D 版の画面。選手の姿勢や位置を決める処理は 2D 版（View）をそのまま使い、描くところだけを差し替える。
import * as T from '../../vendor/three.min.js';
import { clamp, lerp } from '../core/util.js';
import { pathPoint } from '../game/field.js';
import { pitchAt, atBody } from '../game/pitching.js';
import { SWING_LAG } from '../game/batting.js';
import { View, pick } from '../render/view.js';
import { PX } from '../render/stadium.js';
import { Pug, TOY } from './pug.js';
import { Park } from './park.js';

const ZX = 0.62, ZY = 0.6, ZC = 1.38, BX = 1.62, SIZE = 1.18; // コース座標 → m、打席の位置、パグの大きさ
const v = new T.Vector3(), M = new T.Matrix4(), Q0 = new T.Quaternion(), SC = new T.Vector3(), COL = new T.Color();

export class View3D extends View {
  constructor(canvas) {
    const gl = document.createElement('canvas'); gl.id = 'gl'; const R = new T.WebGLRenderer({ canvas: gl, antialias: true, powerPreference: 'high-performance' });
    super(canvas, true); canvas.before(gl); this.R = R; this.gl = gl; R.toneMapping = T.ACESFilmicToneMapping; R.outputColorSpace = T.SRGBColorSpace; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap;
    gl.addEventListener('webglcontextrestored', () => { if (this.gone) return; this.key = null; if (this.m) this.setMatch(this.m, this.opt); }); // 他のアプリから戻ったとき
    this.scene = new T.Scene(); this.C = new T.PerspectiveCamera(32, 1.7, 0.5, 1400); this.eye = new T.Vector3(0, 9, 26); this.look = new T.Vector3(0, 1, -20); this.fov = 40;
    this.sun = new T.DirectionalLight('#fff', 3); this.sun.castShadow = true; this.sun.shadow.mapSize.set(1024, 1024); const s = this.sun.shadow.camera; s.left = s.bottom = -19; s.right = s.top = 19; s.near = 10; s.far = 170; this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.05; this.hemi = new T.HemisphereLight('#fff', '#888', 1); this.scene.add(this.sun, this.sun.target, this.hemi);
    this.chars = new Map(); this.quality = Math.min(devicePixelRatio || 1, 2); this.ms = 16; this.slow = 0;
    const inst = (g, m, n) => { const o = new T.InstancedMesh(g, m, n); o.frustumCulled = false; o.count = 0; this.scene.add(o); return o; };
    this.bits = inst(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial(), 420); this.blob = inst(new T.CircleGeometry(1, 20).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#0a1408', transparent: true, opacity: 0.26, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), 60);
    this.tail = inst(new T.SphereGeometry(1, 10, 8), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.2, depthWrite: false }), 12);
    this.orb = new T.Mesh(new T.SphereGeometry(1, 18, 14), new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4, emissive: '#ffffff', emissiveIntensity: 0.35 })); this.orb.castShadow = true; this.scene.add(this.orb);
  }
  resize(aspect, tall) {
    super.resize(aspect, tall); const p = this.cv.parentElement; this.w = p.clientWidth || 960; this.h = p.clientHeight || 540; this.R.setPixelRatio(this.quality); this.R.setSize(this.w, this.h, false);
  }
  setMatch(m, opt = {}) {
    this.m = m; this.opt = opt; const time = opt.time || 'day', key = [time, m.sides[0].team.id, m.sides[1].team.id].join();
    if (this.key !== key) {
      this.key = key; this.park?.dispose(); this.park = new Park(time, opt.homeTeam, opt.awayTeam); this.scene.add(this.park.group); const L = this.park.L;
      this.sun.color.set(L.sun); this.sun.intensity = L.sunI; this.hemi.color.set(L.hs); this.hemi.groundColor.set(L.hg); this.hemi.intensity = L.hI; this.scene.fog = new T.Fog(L.fog, 130, 620); this.R.toneMappingExposure = L.expo;
      for (const c of this.chars.values()) c.dispose(); this.chars.clear();
      // 映り込み用の簡単な環境（つやを出す）
      const pm = new T.PMREMGenerator(this.R), es = new T.Scene(); es.background = new T.Color(L.sky[1]); const lamp = new T.Mesh(new T.SphereGeometry(3, 12, 8), new T.MeshBasicMaterial({ color: new T.Color(L.sun).multiplyScalar(9) })); lamp.position.set(-8, 14, 9); const fl = new T.Mesh(new T.CircleGeometry(30, 16).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: L.g[1] })); fl.position.y = -4; es.add(lamp, fl); this.env?.dispose(); this.env = pm.fromScene(es, 0.03); TOY.envMap = this.env.texture; TOY.envMapIntensity = 0.45; TOY.needsUpdate = true; pm.dispose();
    }
    this.night = time === 'night'; this.cam = { x: 0, y: 6.8, z: 3 }; this.parts = []; this.pops = []; this.cheer = 0; this.trail = []; this.attract = opt.attract; this.cut = true;
  }
  firework() { const c = ['#ff6a7a', '#ffe060', '#7ae0ff', '#a0ff90', '#ffa0ff'][Math.floor(Math.random() * 5)], x = (Math.random() - 0.5) * 110 * PX, y = 118 * PX, z = (34 + Math.random() * 22) * PX; for (let i = 0; i < 34; i++) { const a = Math.random() * 6.283, e = Math.acos(2 * Math.random() - 1), w = 62 + Math.random() * 14; this.parts.push({ x, y, z, vx: Math.cos(a) * Math.sin(e) * w, vy: Math.sin(a) * Math.sin(e) * w, vz: Math.cos(e) * w, g: 26, life: 1.1, c, s: 5 }); } this.onFire && this.onFire(); }
  batter(out, pose, who) { const n = out.length; super.batter(out, pose, who); const a = out[n]; a.x = Math.sign(a.x) * (BX + Math.max(0, Math.abs(a.x) - 3.3) * 0.7); a.y = 0; a.lefty = a.x > 0; }

  /** 画面上の位置（文字を出すための 540 基準） */
  at(x, y, z) { v.set(x, z, -y).project(this.C); return [(v.x * 0.5 + 0.5) * this.cv.width, (0.5 - v.y * 0.5) * this.cv.height, v.z < 1]; }

  camera(dt) {
    const m = this.m, C = this.C, pl = m.state === 'live' || (m.play && m.state === 'call') ? m.play : null, tall = this.tall; let e = [0, 4.7, 13], l = [0, 0.15, -9], f = 26, fit = !!tall && !this.attract, hm = tall ? 21 : 25, k = 5;
    if (pl || ['intro', 'change', 'over'].includes(m.state)) fit = false;
    if (fit) { l = [0, 0.76, -9]; f = (2 * Math.atan((0.15 * this.cv.height) / Math.max(80, tall.bot - tall.top)) * 180) / Math.PI; } // 縦画面：投手の頭からストライクゾーンの下までを、表示とボタンの間に収める
    if (pl && pl.kind !== 'steal') {
      const b = pl.ball, far = Math.max(0, b.y - 14);
      if (pl.hr && (b.z <= 0.01 || pl.t > 5.4)) { const r = pl.r.find(q => q.isBatter), [x, y] = r ? pathPoint(r.pos) : [0, 0]; e = [x * 0.55, 5, -y + 13]; l = [x, 1.6, -y]; f = 36; k = 3; }
      else { e = [b.x * 0.36, 15 + far * 0.1, 23 - far * 0.74]; l = [b.x * 0.86, Math.min(b.z, 30) * 0.62, -(b.y * 0.86 + 5)]; f = 42; hm = 34; k = 4.2; }
      if (m.state === 'call' && !pl.hr) k = 2.4;
    } else if (pl) { e = [0, 13, 17]; l = [0, 0, -19]; f = 42; hm = 44; }
    else if (this.attract) { const a = this.t * 0.16; e = [Math.sin(a) * 13, 7 + Math.sin(a * 0.7) * 2, 13 + Math.cos(a) * 3]; l = [Math.sin(a) * -2, 2.2, -24]; f = 36; hm = 30; k = 2; }
    if (m.state === 'intro' || m.state === 'change') { const a = this.t * 0.22; e = [Math.sin(a) * 34, 17, 20 + Math.cos(a) * 6]; l = [0, 3, -42]; f = 46; hm = 40; k = 1.6; }
    if (m.state === 'over') { const a = this.t * 0.3; e = [Math.sin(a) * 19, 7, -18 + Math.cos(a) * 19]; l = [0, 1.6, -18]; f = 40; hm = 36; k = 1.6; }
    const q = this.cut ? 1 : 1 - Math.exp(-k * dt); this.cut = false; this.eye.lerp(v.set(...e), q); this.look.lerp(v.set(...l), q);
    C.aspect = this.w / this.h; const want = Math.max(f, (2 * Math.atan(Math.tan((hm * Math.PI) / 360) / C.aspect) * 180) / Math.PI); this.fov = lerp(this.fov, want, q); C.fov = this.fov;
    const s = this.shake * 0.5; C.position.copy(this.eye); C.position.x += (Math.random() - 0.5) * s; C.position.y += (Math.random() - 0.5) * s; C.lookAt(this.look);
    const off = tall ? (this.cv.height / 2 - (tall.top + tall.bot) / 2) / this.cv.height : 0; this.off = lerp(this.off || 0, off, q); if (Math.abs(this.off) > 0.001) C.setViewOffset(this.w, this.h, 0, this.off * this.h, this.w, this.h); else { C.clearViewOffset(); } C.updateProjectionMatrix(); C.updateMatrixWorld();
    // 影は見ている場所のまわりだけに落とす
    const c = this.sun.target.position, L = this.park.L.sunP; if (pl && pl.kind !== 'steal') c.set(this.look.x, 0, this.look.z + 4); else c.set(0, 0, -8); this.sun.position.set(c.x + L[0], L[1], c.z + L[2]);
  }

  update(dt) {
    super.update(dt); if (!this.m || !this.park) return; const m = this.m; this.dt = dt; this.park.wave.t.value = this.t; this.park.wave.c.value = lerp(this.park.wave.c.value, this.cheer > 0 ? 1 : 0, Math.min(1, dt * 4)); this.park.board(m); this.camera(dt);
    // 選手
    const list = [], used = new Set(); this.actors(list); const aim = !(m.play && (m.state === 'live' || m.state === 'call')) && !this.attract && ['ready', 'windup', 'flight', 'call'].includes(m.state); let n = 0;
    for (const a of list) {
      let { x, y, pose } = a, role = a.role, size = SIZE; if (role === 'run' || role === 'bat') role = 'off'; if (role === 'coach') role = 'field';
      if (role === 'ump' && y < -5) { if (aim) continue; x = 3.4; y = -5.4; } if (role === 'catcher' && pose === 'crouch') { y = -3.1; size = 0.98; }
      if (a.role === 'coach') x *= 0.86;
      let key = `${role}|${a.p.id}|${a.uni.jersey}` + (role === 'ump' ? Math.sign(a.x) * (a.y > 40 ? 3 : a.y > 0 ? 2 : 1) : ''); while (used.has(key)) key += '+'; used.add(key);
      let c = this.chars.get(key); if (!c) { c = new Pug(a.p, a.uni, role); this.chars.set(key, c); this.scene.add(c.root); }
      const bat = a.role === 'bat' && pose !== 'sad', yaw = bat ? (a.lefty ? -1 : 1) * Math.PI / 2 : a.face === 'side' ? (a.flip ? -1 : 1) * Math.PI / 2 : a.face === 'back' ? Math.PI : a.role === 'coach' ? 0 : Math.atan2(-x, y);
      const mir = bat ? a.lefty : a.p.throws === 'L', md = Math.hypot(x, y - 18.44), up = md < 3 ? 0.62 * Math.max(0, 1 - (md / 2.9) ** 2) : 0;
      if (role === 'catcher') c.ghost(aim); c.root.visible = true; c.seen = this.t; c.update(dt, x, y, pose, yaw, size, mir, up); M.compose(v.set(x, up + 0.05, -y), Q0, SC.set(0.62 * size, 1, 0.55 * size)); this.blob.setMatrixAt(n++, M);
    }
    for (const [k, c] of this.chars) if (!used.has(k)) { c.root.visible = false; c.a = null; if (this.t - c.seen > 40) { c.dispose(); this.chars.delete(k); } }
    this.throwBall(n); let i = 0;
    for (const p of this.parts) { if (i >= 420) break; const s = p.s * 0.055; M.compose(v.set(p.x / PX, p.z / PX, -p.y / PX), Q0, SC.set(s, s, s)); this.bits.setMatrixAt(i, M); this.bits.setColorAt(i++, COL.set(p.c)); }
    this.bits.count = i; this.bits.instanceMatrix.needsUpdate = true; if (this.bits.instanceColor) this.bits.instanceColor.needsUpdate = true;
  }
  throwBall(n) {
    const m = this.m; let x, y, h, show = true;
    if (m.state === 'flight' && m.pitch) { const p = m.pitch, u = Math.min(m.flightT / p.T, 1.12), c = pitchAt(p, Math.min(u, 1.05)), hand = m.def.pitcher.p.throws === 'L' ? 1 : -1; x = lerp(0.55 * hand, 0, u) + c.x * ZX * Math.min(1, u * 1.1); y = lerp(16.6, 0, u); h = lerp(2.5, ZC, u) + c.y * ZY * u; }
    else if (m.state === 'live' && m.play) { const b = m.play.ball; x = b.x; y = b.y; h = b.z + 0.15; if (m.play.holder) { h = 1.5; x += 0.3; } if (b.over && b.z <= 0) show = false; } else show = false;
    this.orb.visible = show; if (!show) { this.trail.length = 0; this.tail.count = 0; } else {
      v.set(x, h, -y); const r = Math.max(0.15, this.C.position.distanceTo(v) * 0.0062); this.orb.position.copy(v); this.orb.scale.setScalar(r); this.trail.push([x, h, -y, r]); if (this.trail.length > 11) this.trail.shift();
      let i = 0; if (!(m.play && m.play.holder)) for (const [a, b, c, r] of this.trail) { const s = r * (0.35 + i * 0.05); M.compose(v.set(a, b, c), Q0, SC.set(s, s, s)); this.tail.setMatrixAt(i++, M); } this.tail.count = i; this.tail.instanceMatrix.needsUpdate = true;
      if (!(m.play && m.play.ball.over)) { M.compose(v.set(x, 0.06, -y), Q0, SC.set(r * 1.5, 1, r * 1.5)); this.blob.setMatrixAt(n++, M); }
    }
    this.blob.count = n; this.blob.instanceMatrix.needsUpdate = true;
  }

  draw() {
    const { g, cv, m } = this; if (!m || !cv.width || !this.park) return; const now = performance.now(); if (this.last) this.pace(now - this.last); this.last = now;
    this.R.render(this.scene, this.C); g.clearRect(0, 0, cv.width, cv.height); this.over();
    for (const p of this.pops) { const [x, y, ok] = p.fixed ? [cv.width / 2, cv.height * 0.34, true] : this.at(p.x, p.y, p.z / 14); if (ok) this.text(p.text, clamp(x, 60, cv.width - 60), y - p.t * 26, p.color, 30); }
    if (m.state === 'live') this.radar();
  }
  edge(frac, rot, n) { const gl = this.R.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, d = new Uint8Array((rot ? h : w) * 4); if (rot) gl.readPixels(Math.floor(w * (1 - frac)) - 3, 0, 1, h, gl.RGBA, gl.UNSIGNED_BYTE, d); else gl.readPixels(0, Math.ceil(h * frac) + 2, w, 1, gl.RGBA, gl.UNSIGNED_BYTE, d); return pick(d, n, false); }
  /** 重い端末では、なめらかさを優先して細かさを自動で落とす。省電力モードなど、端末側が 30 枚に抑えていて効果がないときは元へ戻す */
  pace(ms) {
    if (ms > 200 || this.locked) return; this.ms += (ms - this.ms) * 0.04; this.slow = this.ms > 23 ? this.slow + ms : 0; if (this.slow < 1800) return;
    this.slow = 0; const L = (this.level = (this.level || 0) + 1), full = Math.min(devicePixelRatio || 1, 2); if (L === 1) this.before = this.ms;
    if (L === 3 && this.ms > this.before * 0.88 && this.ms < 36) { this.locked = true; this.scale(full); return; }
    if (L <= 4) this.scale(Math.max(0.75, full * 0.78 ** L)); else { this.locked = true; this.R.shadowMap.enabled = false; this.sun.castShadow = false; }
  }
  scale(q) { this.quality = q; this.R.setPixelRatio(q); this.R.setSize(this.w, this.h, false); }
  text(s, x, y, color, size) { const g = this.g; g.font = `800 ${size}px 'M PLUS Rounded 1c','Hiragino Maru Gothic ProN',sans-serif`; g.textAlign = 'center'; g.lineWidth = 7; g.lineJoin = 'round'; g.strokeStyle = '#1d1420'; g.strokeText(s, x, y); g.fillStyle = color; g.fillText(s, x, y); }
  dispose() { this.gone = true; this.park?.dispose(); for (const c of this.chars.values()) c.dispose(); this.env?.dispose(); this.R.dispose(); this.R.forceContextLoss(); this.gl.remove(); }
  over() {
    const m = this.m, g = this.g, st = m.state; if (this.attract || !(st === 'ready' || st === 'windup' || st === 'flight') || !(m.humanBats || m.humanPitches)) return;
    const P = (x, y) => this.at(x * ZX, 0, ZC + y * ZY), box = (a, b, c, d) => { g.beginPath(); for (const [x, y] of [[a, b], [c, b], [c, d], [a, d]]) g.lineTo(...P(x, y).slice(0, 2)); g.closePath(); g.stroke(); }, line = (a, b, c, d) => { g.beginPath(); g.moveTo(...P(a, b).slice(0, 2)); g.lineTo(...P(c, d).slice(0, 2)); g.stroke(); };
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 2.5; box(-1.1, -1.1, 1.1, 1.1); g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 1.2; for (const q of [-0.37, 0.37]) { line(q, -1.1, q, 1.1); line(-1.1, q, 1.1, q); }
    const u = P(1, 0)[0] - P(0, 0)[0], ring = (x, y, r, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); };
    if (m.humanPitches && !m.humanBats) { const a = m.pitch || { aimX: m.pick.x, aimY: m.pick.y }, [x, y] = P(a.aimX, a.aimY); ring(x, y, u * 0.42, '#ff5a4a', 3.5); g.fillStyle = '#ff5a4a'; g.fillRect(x - 1.5, y - u * 0.62, 3, u * 1.24); g.fillRect(x - u * 0.62, y - 1.5, u * 1.24, 3); }
    if (m.humanBats && st === 'flight' && m.assist && !m.swing) { const p = m.pitch, left = p.T - SWING_LAG - m.flightT, [x, y] = P(p.x, p.y), hit = Math.abs(left) < 0.05; g.globalAlpha = 0.95; ring(x, y, u * 0.36, hit ? '#ffe040' : '#ffffff', hit ? 7 : 2.5); if (left > 0) ring(x, y, u * (0.36 + left * 2.6), hit ? '#ffe040' : left < 0.2 ? '#ffb040' : '#7ae0ff', 3.5); g.globalAlpha = 1; }
  }
}
