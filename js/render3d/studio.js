// 撮影スタジオ：メニューや図鑑に置くパグ・球団マークを、立体のモデルから撮影する。
import * as T from '../../vendor/three.min.js';
import { emblem } from '../render/sprites.js';
import { Pug, Shape, TOY } from './pug.js';

const SIZE = 448, FACE = { front: 0.32, side: 1.05, back: Math.PI }, TALL = /wizard|chef|halo|antenna|robot|crown|tiara/;
const SKIN = TOY.clone(), DIM = new T.MeshBasicMaterial({ color: '#4a4e6a' });

export class Studio {
  constructor() {
    const c = document.createElement('canvas'), R = (this.R = new T.WebGLRenderer({ canvas: c, antialias: true, alpha: true })); R.setPixelRatio(1); R.setSize(SIZE, SIZE, false); R.setScissorTest(true); R.toneMapping = T.ACESFilmicToneMapping; this.gl = c;
    this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(20, 1, 0.5, 60); this.cache = new Map(); this.jobs = []; this.lives = new Set();
    const sun = new T.DirectionalLight('#fff4e2', 2.7), rim = new T.DirectionalLight('#bcd4ff', 1.3); sun.position.set(-3, 6, 6); rim.position.set(4, 3, -5); this.scene.add(sun, rim, new T.HemisphereLight('#e4f0ff', '#a08c80', 1.7));
    this.light(); c.addEventListener('webglcontextrestored', () => { this.light(); this.cache.clear(); });
  }
  /** つやのための映り込み */
  light() {
    const pm = new T.PMREMGenerator(this.R), es = new T.Scene(); es.background = new T.Color('#9ec4e8'); const l = new T.Mesh(new T.SphereGeometry(3, 12, 8), new T.MeshBasicMaterial({ color: new T.Color('#fff2dc').multiplyScalar(9) })); l.position.set(-8, 12, 9); es.add(l); this.scene.environment = pm.fromScene(es, 0.03).texture; this.scene.environmentIntensity = 0.45; pm.dispose();
  }
  /** 物を 1 つ置いて撮り、2D キャンバス out に写す。y0〜y1 が写る高さ */
  shoot(out, root, y0, y1) {
    const px = Math.min(SIZE, out.width), d = (y1 - y0) / 2 / Math.tan(Math.PI / 18), y = (y0 + y1) / 2, { R, cam } = this; cam.position.set(0, y + d * 0.1, d); cam.lookAt(0, y, 0);
    this.scene.add(root); R.setViewport(0, 0, px, px); R.setScissor(0, 0, px, px); R.clear(); R.render(this.scene, cam); root.removeFromParent();
    const g = out.getContext('2d'); g.clearRect(0, 0, out.width, out.height); g.drawImage(this.gl, 0, SIZE - px, px, px, 0, 0, out.width, out.height);
  }
  model(p, uni, role, mood, dim) { const m = new Pug(p, uni, role, mood); m.root.traverse(o => { if (o.isMesh) { if (dim) o.material = DIM; else if (o.material === TOY) o.material = SKIN; } }); return m; }

  /** 静止画。たくさん並ぶ画面でも止まらないよう、少しずつ撮って届いたものから表示する */
  still(key, rem, draw) {
    const px = rem >= 5 ? 384 : 192, k = key + '|' + px, c = document.createElement('canvas'); c.width = c.height = px; const hit = this.cache.get(k);
    if (hit) c.getContext('2d').drawImage(hit, 0, 0); else { this.jobs.push([k, c, draw]); if (this.jobs.length === 1) requestAnimationFrame(() => this.work()); } return c;
  }
  work() {
    const t = performance.now(); let n = 0;
    while (this.jobs.length && (n < 2 || performance.now() - t < 9)) {
      const [k, c, draw] = this.jobs[0]; if (c.isConnected) { n++; const hit = this.cache.get(k); if (hit) c.getContext('2d').drawImage(hit, 0, 0); else { draw(c); if (this.cache.size > 170) this.cache.delete(this.cache.keys().next().value); this.cache.set(k, c); } } this.jobs.shift();
    }
    if (this.jobs.length) requestAnimationFrame(() => this.work());
  }
  face(p, uni, mood, dim, rem) {
    return this.still(`F${p.id}|${uni.jersey}${uni.cap}|${mood}|${dim}`, rem, c => { const m = this.model(p, uni, 'field', mood, dim); m.update(0, 0, 0, 'stand', 0.2, 1, false); this.shoot(c, m.root, 1.12, TALL.test(p.look.acc) ? (p.look.acc === 'wizard' ? 3.05 : 2.85) : 2.64); m.dispose(); });
  }
  body(p, uni, face, pose, role, rem) {
    const off = role === 'bat' || role === 'run'; return this.still(`B${p.id}|${uni.jersey}${uni.cap}|${face}|${pose}|${role}`, rem, c => { const m = this.model(p, uni, off ? 'off' : 'field'); m.phase = pose === 'run2' ? 4.4 : 1.2; m.update(0, 0, 0, pose, pose === 'dive' ? 1.25 : FACE[face], 1, p.throws === 'L' && !off); m.root.position.y = 0; this.shoot(c, m.root, pose === 'dive' ? -0.9 : -0.15, pose === 'dive' ? 2.1 : off ? 2.95 : 2.8); m.dispose(); });
  }
  emblem(team, rem) {
    return this.still('E' + team.id, rem, c => {
      const s = new Shape(), src = emblem(team), d = src.getContext('2d').getImageData(4, 4, 11, 11).data, rgb = [1, 3, 5].map(i => parseInt(team.sub.slice(i, i + 2), 16)), box = new T.BoxGeometry(1, 1, 1), q = 0.128;
      s.add(new T.CylinderGeometry(1, 1, 0.24, 40), team.sub, [0, 0, 0], undefined, [Math.PI / 2, 0, 0]).add(new T.CylinderGeometry(0.88, 0.88, 0.26, 40), team.color, [0, 0, 0], undefined, [Math.PI / 2, 0, 0]).ring(0, 0, 0.12, 0.94, 0.07, team.sub, [0, 0, 0]);
      for (let y = 0; y < 11; y++) for (let x = 0; x < 11; x++) { const i = (y * 11 + x) * 4; if (rgb.every((v, j) => Math.abs(d[i + j] - v) < 4)) s.add(box, team.sub, [(x - 5) * q, (5 - y) * q, 0.16], [q, q, 0.16]); }
      const m = new T.Mesh(s.build(), SKIN); m.rotation.set(-0.12, 0.28, 0); this.shoot(c, m, -1.08, 1.08); m.geometry.dispose();
    });
  }

  /** 図鑑用：指で回せて、タップすると動く全身のパグ */
  live(p, uni, turned) {
    const out = document.createElement('canvas'); out.width = out.height = 384; let field = this.model(p, uni, 'field'), bat = null, act = -1, yaw = 0.35, spin = 0, idle = 0, drag = null, moved = 0, last = 0, seen = false, n = 0;
    const pit = p.pos === 0, seq = pit ? [['wind1', 0.45], ['wind2', 0.5], ['throw', 0.7], ['stand', 0.3], ['cheer0', 1.1]] : [['bat', 0.5], ['swing1', 0.05], ['swing2', 0.07], ['swing3', 0.75], ['cheer0', 1.1]], pos = e => (turned() ? e.clientY : e.clientX);
    const down = e => { drag = pos(e); moved = 0; try { out.setPointerCapture(e.pointerId); } catch { /* 古い端末 */ } }, move = e => { if (drag === null) return; const d = pos(e) - drag; drag += d; moved += Math.abs(d); yaw += d * 0.016; spin = d; idle = 2.5; }, up = () => { if (drag !== null && moved < 6) act = 0; drag = null; };
    out.addEventListener('pointerdown', down); out.addEventListener('pointermove', move); out.addEventListener('pointerup', up); out.addEventListener('pointercancel', () => { drag = null; }); out.style.touchAction = turned() ? 'none' : 'pan-y';
    const frame = t => {
      if (seen && !out.isConnected) { field.dispose(); bat && bat.dispose(); return; } if (!seen && n++ > 120) { field.dispose(); return; } seen = seen || out.isConnected; requestAnimationFrame(frame); if (!seen) return;
      const dt = Math.min(0.05, last ? (t - last) / 1000 : 0.016); last = t; let pose = 'stand';
      if (act >= 0) { let i = 0, a = act; while (i < seq.length && a > seq[i][1]) a -= seq[i++][1]; if (i < seq.length) { pose = seq[i][0]; act += dt; } else act = -1; } else if (drag === null) { idle -= dt; yaw += (idle > 0 ? spin * 0.016 : 0.5 * dt); spin *= 0.94; }
      const swing = !pit && act >= 0 && pose !== 'cheer0', m = swing ? (bat = bat || this.model(p, uni, 'off')) : field, mir = swing ? p.bats === 'L' : p.throws === 'L'; if (act === dt) m.a = null;
      m.yaw = yaw; m.update(dt, 0, 0, pose, yaw, 1, mir); this.shoot(out, m.root, -0.12, TALL.test(p.look.acc) || pose === 'cheer0' ? 3.1 : 2.85);
    }; requestAnimationFrame(frame); return out;
  }
}
