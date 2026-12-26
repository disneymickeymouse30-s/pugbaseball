// 立体のパグ。画像やモデルのファイルは使わず、丸や筒を組み合わせてコードで作る。
// 体の部位（胴・頭・腕・足）ごとに 1 つの形へまとめ、頂点に色を持たせて描く回数を減らしている。
import * as T from '../../vendor/three.min.js';
import { COAT, mix } from '../render/sprites.js';

const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), P = new T.Vector3(), SC = new T.Vector3(), DOWN = new T.Vector3(0, -1, 0);
const unit = new Map(), geo = (k, f) => { if (!unit.has(k)) unit.set(k, f()); return unit.get(k); };

/** 色つきの形をひとつにまとめる */
export class Shape {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; }
  add(g, col, pos = [0, 0, 0], scl = [1, 1, 1], rot = [0, 0, 0]) {
    M.compose(P.set(...pos), Q.setFromEuler(E.set(...rot)), SC.set(...scl)); const N = new T.Matrix3().getNormalMatrix(M), c = new T.Color(col), base = this.p.length / 3, v = new T.Vector3(), gp = g.attributes.position, gn = g.attributes.normal;
    for (let k = 0; k < gp.count; k++) { v.fromBufferAttribute(gp, k).applyMatrix4(M); this.p.push(v.x, v.y, v.z); v.fromBufferAttribute(gn, k).applyMatrix3(N).normalize(); this.n.push(v.x, v.y, v.z); this.c.push(c.r, c.g, c.b); }
    if (g.index) for (let k = 0; k < g.index.count; k++) this.i.push(base + g.index.getX(k)); else for (let k = 0; k < gp.count; k++) this.i.push(base + k);
    return this;
  }
  ball(x, y, z, rx, ry, rz, col, rot, seg = 18) { return this.add(geo('s' + seg, () => new T.SphereGeometry(1, seg, Math.round(seg * 0.7))), col, [x, y, z], [rx, ry ?? rx, rz ?? rx], rot); }
  cap(x, y, z, rx, ry, rz, col, part = 0.5) { return this.add(geo('c' + part, () => new T.SphereGeometry(1, 24, 10, 0, 6.2832, 0, Math.PI * part)), col, [x, y, z], [rx, ry, rz]); }
  rod(x, y0, y1, z, r0, r1, col, sz = 1) { return this.add(new T.CylinderGeometry(r1, r0, Math.abs(y1 - y0), 14), col, [x, (y0 + y1) / 2, z], [1, 1, sz]); }
  ring(x, y, z, r, t, col, rot = [1.5708, 0, 0], arc = 6.2832, scl) { return this.add(new T.TorusGeometry(r, t, 7, 22, arc), col, [x, y, z], scl, rot); }
  build() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); g.computeBoundingSphere(); return g; }
}

export const TOY = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0 });
const GHOST = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, transparent: true, opacity: 0.3, envMapIntensity: 0.45 }), HOLE = new T.MeshBasicMaterial({ colorWrite: false, transparent: true });

// ───── 姿勢 ─────
// 前向きが +z、上が +y、左手側が +x。手は胴（腰が原点）から見た位置、足は地面での [横, 前, 上げ]。
// d: 腰の沈み  t: 胴の [前傾, ひねり, 横傾き]  R/L: 右手/左手  r/l: 右足/左足  h: 頭の [下向き, 横向き]  g: 握り  b: バットの向き
const S0 = { d: 0, t: [0, 0, 0], R: [-0.52, 0.2, 0.14], L: [0.52, 0.2, 0.14], r: [-0.2, 0, 0], l: [0.2, 0, 0], h: [0, 0], g: [-0.3, 0.75, 0.2], b: [-0.3, 1, -0.2], k: 14 };
const POSE = {
  stand: {}, squat: { d: 0.16, t: [0.32, 0, 0], R: [-0.34, 0.12, 0.5], L: [0.34, 0.12, 0.5], r: [-0.36, 0, 0], l: [0.36, 0, 0], h: [-0.25, 0] },
  crouch: { d: 0.4, t: [0.1, 0, 0], L: [0.16, 0.5, 0.74], R: [-0.4, 0.05, 0.25], r: [-0.46, 0.1, 0], l: [0.46, 0.1, 0] },
  wind1: { R: [-0.07, 0.62, 0.62], L: [0.1, 0.62, 0.62], h: [-0.05, 0] },
  wind2: { d: -0.02, t: [-0.12, -0.7, 0.05], R: [-0.62, 0.62, -0.42], L: [0.34, 0.66, 0.55], l: [0.22, 0.42, 0.5], h: [0, 0.6] },
  throw: { d: 0.17, t: [0.5, 0.35, 0], R: [-0.06, 0.38, 0.8], L: [0.55, 0.4, -0.15], r: [-0.22, -0.5, 0.14], l: [0.2, 0.62, 0], h: [-0.4, -0.3], k: 24 },
  catch: { L: [0.26, 0.92, 0.6], R: [-0.12, 0.72, 0.58], r: [-0.28, -0.1, 0], l: [0.28, 0.12, 0], h: [-0.2, 0] },
  dive: { d: 0.42, t: [1.35, 0, 0], L: [0.28, 1.35, 0.2], R: [-0.4, 1.0, 0.15], r: [-0.18, -0.75, 0.16], l: [0.18, -0.85, 0.1], h: [-1, 0], k: 22 },
  sad: { d: 0.05, t: [0.3, 0, 0], R: [-0.42, 0.06, 0.26], L: [0.42, 0.06, 0.26], h: [0.4, 0] },
  cheer: { R: [-0.72, 1.12, 0.12], L: [0.72, 1.12, 0.12], h: [-0.2, 0] },
  bat: { d: 0.1, t: [0.14, -0.15, 0], r: [-0.4, 0, 0], l: [0.4, 0, 0], h: [0, 1.15], g: [-0.36, 0.72, 0.3], b: [-0.35, 1, -0.2] },
  swing1: { d: 0.12, t: [0.16, -0.05, 0], r: [-0.42, 0, 0], l: [0.52, 0, 0], h: [0.1, 1], g: [-0.2, 0.52, 0.52], b: [-1, 0.15, 0.45], k: 42 },
  swing2: { d: 0.13, t: [0.18, 0.35, 0], r: [-0.42, 0, 0], l: [0.52, 0, 0], h: [0.15, 0.6], g: [0.12, 0.44, 0.62], b: [0.05, -0.08, 1], k: 42 },
  swing3: { d: 0.08, t: [0, 0.95, 0], r: [-0.42, 0, 0.06], l: [0.52, 0, 0], h: [0, 0.2], g: [0.46, 0.78, 0.3], b: [0.55, 0.5, -0.8], k: 26 },
  bunt: { d: 0.18, t: [0.25, 0.35, 0], r: [-0.4, 0, 0], l: [0.45, 0, 0], h: [0.1, 0.6], g: [0.02, 0.42, 0.55], b: [0.1, 0.12, 1] },
};
const flat = p => { const q = { ...S0, ...p }; return { a: [q.d, ...q.t, ...q.R, ...q.L, ...q.r, ...q.l, ...q.h, ...q.g, ...q.b], k: q.k }; };
const FLAT = Object.fromEntries(Object.entries(POSE).map(([k, p]) => [k, flat(p)]));
/** 左投げ・左打ちは左右を入れかえた姿勢にする（背番号が裏返らないよう、形ではなく姿勢を反転） */
const mirror = a => [a[0], a[1], -a[2], -a[3], -a[7], a[8], a[9], -a[4], a[5], a[6], -a[13], a[14], a[15], -a[10], a[11], a[12], a[16], -a[17], -a[18], a[19], a[20], -a[21], a[22], a[23]];

const numTex = new Map();
function number(n, ink) {
  const k = n + ink; if (numTex.has(k)) return numTex.get(k);
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.font = "bold 88px 'Arial Rounded MT Bold','Hiragino Maru Gothic ProN',sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = ink; g.fillText(n, 64, 70);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const m = new T.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }); numTex.set(k, m); return m;
}
const NUM = new T.SphereGeometry(1, 12, 10, Math.PI * 1.5 - 0.62, 1.24, 0.95, 0.95);

function headShape(look, uni, role, mood) {
  const s = new Shape(), k = COAT[look.coat], C = uni.cap, B = uni.brim, helmet = role === 'off' || role === 'catcher', dark = look.coat === 'black' ? '#1b1820' : k.mask;
  s.ball(0, 0.46, 0, 0.58, 0.5, 0.52, k.base, undefined, 26);
  s.ball(-0.27, 0.27, 0.2, 0.3, 0.24, 0.28, k.base).ball(0.27, 0.27, 0.2, 0.3, 0.24, 0.28, k.base); // ほっぺ
  // 黒い口まわり
  s.ball(0, 0.31, 0.36, 0.31, 0.24, 0.23, dark, undefined, 22); s.ball(-0.13, 0.25, 0.49, 0.16, 0.14, 0.12, dark).ball(0.13, 0.25, 0.49, 0.16, 0.14, 0.12, dark);
  s.ball(0, 0.385, 0.6, 0.095, 0.062, 0.05, '#0c0a10'); s.ball(-0.03, 0.405, 0.64, 0.025, 0.014, 0.012, '#8a8494');
  s.ball(0, 0.47, 0.485, 0.13, 0.035, 0.05, k.shade).ball(0, 0.53, 0.47, 0.1, 0.028, 0.05, k.shade); // 鼻の上のしわ
  if (mood === 'happy') s.ball(0, 0.17, 0.51, 0.15, 0.1, 0.07, '#7a1f2a').ball(0, 0.13, 0.55, 0.09, 0.06, 0.05, '#ff8fa0');
  else if (look.mouth === 'frown' || mood === 'sad') s.ring(0, 0.13, 0.57, 0.1, 0.016, '#0c0a10', [0, 0, 0.35], 2.45);
  else if (look.mouth === 'smile') s.ring(0, 0.27, 0.59, 0.12, 0.014, '#0c0a10', [0, 0, 3.6], 2.2);
  else if (look.mouth === 'tongue') s.ball(0, 0.14, 0.53, 0.085, 0.1, 0.05, '#ff7f9c', [0.25, 0, 0]);
  if (look.mouth === 'fang') s.ball(-0.12, 0.16, 0.58, 0.028, 0.055, 0.025, '#ffffff').ball(0.12, 0.16, 0.58, 0.028, 0.055, 0.025, '#ffffff');
  const big = look.eyes === 'wide' ? 1.14 : look.eyes === 'sleepy' ? 0.95 : 1;
  if (look.wrinkle > 0) s.ball(-0.2, 0.66, 0.43, 0.1, 0.025, 0.05, k.shade, [0, -0.3, 0.3]).ball(0.2, 0.66, 0.43, 0.1, 0.025, 0.05, k.shade, [0, 0.3, -0.3]);
  if (look.wrinkle > 1) s.ball(-0.44, 0.24, 0.35, 0.03, 0.12, 0.05, k.shade, [0, -0.8, 0.4]).ball(0.44, 0.24, 0.35, 0.03, 0.12, 0.05, k.shade, [0, 0.8, -0.4]);
  for (const d of [-1, 1]) {
    s.ball(d * 0.27, 0.47, 0.35, 0.19, 0.18, 0.16, mix(dark, k.base, look.coat === 'black' ? 0 : 0.25), [0, d * 0.45, 0]);
    if (mood === 'happy' || mood === 'sad') { s.ring(d * 0.27, mood === 'happy' ? 0.44 : 0.52, 0.5, 0.1, 0.026, look.coat === 'black' ? '#f4e8dc' : '#120c10', [0, d * 0.4, mood === 'happy' ? 0.2 : 3.35], 2.75); if (mood === 'sad') s.ball(d * 0.36, 0.3, 0.5, 0.035, 0.07, 0.03, '#7ad0ff'); }
    else {
      s.ball(d * 0.27, 0.48, 0.4, 0.145 * big, 0.145 * big, 0.12, '#fffaf0', [0, d * 0.4, 0]);
      s.ball(d * 0.262, 0.478, 0.445, 0.112 * big, 0.118 * big, 0.095, '#1a1013', [0, d * 0.35, 0]);
      s.ball(d * 0.262 - 0.035, 0.53, 0.53, 0.034, 0.036, 0.018, '#ffffff', undefined, 8); if (look.eyes === 'sparkle') s.ball(d * 0.262 + 0.04, 0.44, 0.535, 0.02, 0.02, 0.012, '#ffffff', undefined, 8);
      if (look.eyes === 'sleepy') s.ball(d * 0.268, 0.55, 0.42, 0.16, 0.09, 0.135, k.shade, [0, d * 0.4, 0]);
      if (look.eyes === 'angry') s.ball(d * 0.25, 0.63, 0.47, 0.13, 0.035, 0.05, '#1a1013', [0, d * 0.4, d * 0.45]);
    }
    s.ball(d * 0.53, 0.56, -0.02, 0.09, look.ear ? 0.21 : 0.25, 0.19, dark, [0.15, 0, d * 0.28]).ball(d * 0.585, 0.42, 0.07, 0.06, 0.15, 0.13, dark, [0.25, 0, d * 0.1]); // たれ耳
  }
  const a = look.acc, bare = a === 'crown' || a === 'wizard' || a === 'chef' || a === 'detective';
  if (!(bare && role === 'field')) {
    s.cap(0, 0.56, -0.02, helmet ? 0.62 : 0.595, helmet ? 0.5 : 0.46, helmet ? 0.58 : 0.55, C, 0.5);
    if (role === 'catcher') { for (const y of [0.18, 0.34, 0.62]) s.ring(0, y, 0.1, 0.62, 0.022, '#9aa2b2', [1.5708, 0, 0], Math.PI, [1, 1.05, 1]); for (const x of [-0.17, 0.17]) s.ring(x, 0.42, 0.14, 0.56, 0.02, '#9aa2b2', [0, -1.5708, -0.9], 1.7); }
    else { s.ball(0, 0.665, 0.52, 0.4, 0.04, 0.33, B, [0.2, 0, 0], 22); s.ball(0, 1.02, -0.02, 0.05, 0.035, 0.05, B, undefined, 8); s.ball(0, 0.83, 0.42, 0.13, 0.13, 0.05, B, [-0.6, 0, 0], 12); }
    if (role === 'off') s.ball(-0.57, 0.48, 0.02, 0.1, 0.24, 0.24, C).ball(0.57, 0.48, 0.02, 0.1, 0.24, 0.24, C);
  }
  const top = bare && role === 'field' ? 0.9 : 1.02;
  if (a === 'glasses' || a === 'detective') for (const d of [-1, 1]) s.ring(d * 0.26, 0.48, 0.55, 0.17, 0.022, a === 'glasses' ? '#d23a3a' : '#c8a040', [0, d * 0.3, 0]);
  if (a === 'shades') { for (const d of [-1, 1]) s.ball(d * 0.26, 0.48, 0.5, 0.2, 0.13, 0.07, '#14131a', [0, d * 0.35, 0]); s.ball(0, 0.5, 0.56, 0.12, 0.025, 0.03, '#14131a'); }
  if (a === 'headband') s.ring(0, 0.66, 0, 0.6, 0.05, '#ff4050', [1.5708, 0, 0], 6.2832, [1, 0.94, 1]);
  if (a === 'mustache') s.ball(-0.12, 0.3, 0.61, 0.13, 0.045, 0.04, '#f0ece4', [0, 0, 0.25]).ball(0.12, 0.3, 0.61, 0.13, 0.045, 0.04, '#f0ece4', [0, 0, -0.25]);
  if (a === 'bandaid') s.ball(0.36, 0.3, 0.4, 0.11, 0.045, 0.05, '#f4c79a', [0, 0.7, 0.5]);
  if (a === 'ribbon') s.ball(-0.16, top, 0.1, 0.17, 0.12, 0.08, '#ff5fa8', [0, 0, -0.3]).ball(0.16, top, 0.1, 0.17, 0.12, 0.08, '#ff5fa8', [0, 0, 0.3]).ball(0, top, 0.13, 0.06, 0.06, 0.06, '#c02a70');
  if (a === 'crown' || a === 'tiara') { s.rod(0, top - 0.08, top + 0.1, 0, 0.3, 0.32, '#ffd23c'); for (let i = 0; i < 6; i++) s.ball(Math.cos(i * 1.047) * 0.3, top + 0.16, Math.sin(i * 1.047) * 0.3, 0.05, 0.09, 0.05, '#ffd23c', undefined, 8); }
  if (a === 'scar') s.ball(-0.43, 0.3, 0.38, 0.1, 0.016, 0.05, '#b0303a', [0, -0.8, 0.8]).ball(-0.43, 0.3, 0.38, 0.06, 0.014, 0.055, '#b0303a', [0, -0.8, -0.7]);
  if (a === 'eyepatch') s.ball(0.27, 0.48, 0.47, 0.17, 0.16, 0.09, '#14121a', [0, 0.4, 0]).ring(0, 0.56, 0, 0.56, 0.022, '#14121a', [1.5708, 0.28, 0]);
  if (a === 'ninja') s.ring(0, 0.67, 0, 0.6, 0.06, '#2a2a3a', [1.5708, 0, 0], 6.2832, [1, 0.94, 1]).ball(0, 0.2, 0.2, 0.47, 0.22, 0.5, '#2a2a3a').ball(0.56, 0.6, -0.3, 0.05, 0.05, 0.2, '#2a2a3a', [0, 0.5, 0]);
  if (a === 'topknot') s.ball(0, top + 0.02, -0.04, 0.2, 0.1, 0.24, '#1a1418').ball(0, top + 0.12, 0.08, 0.08, 0.07, 0.2, '#1a1418');
  if (a === 'moon') s.ring(0.24, top + 0.06, 0.1, 0.13, 0.05, '#ffe060', [0, 0, 1], 3.9);
  if (a === 'robot') for (const d of [-1, 1]) s.ball(d * 0.27, 0.48, 0.45, 0.17, 0.15, 0.1, '#28303c', [0, d * 0.4, 0]).ball(d * 0.27, 0.48, 0.55, 0.1, 0.035, 0.03, '#ff3040', [0, d * 0.4, 0]);
  if (a === 'pacifier') s.ball(0, 0.18, 0.62, 0.13, 0.09, 0.04, '#6ad0ff').ring(0, 0.16, 0.68, 0.05, 0.015, '#ffffff', [0, 0, 0]);
  if (a === 'horns') s.ball(-0.3, top - 0.05, 0.1, 0.07, 0.18, 0.07, '#e03a4a', [0, 0, 0.3]).ball(0.3, top - 0.05, 0.1, 0.07, 0.18, 0.07, '#e03a4a', [0, 0, -0.3]);
  if (a === 'halo') s.ring(0, top + 0.25, 0, 0.28, 0.035, '#fff08a');
  if (a === 'antenna' || a === 'robot') s.rod(0, top, top + 0.24, 0, 0.02, 0.02, '#a0a8b8').ball(0, top + 0.28, 0, 0.08, 0.08, 0.08, a === 'robot' ? '#ff4050' : '#5aff9a');
  if (a === 'wizard') s.ball(0, 0.82, 0, 0.66, 0.05, 0.62, '#5a3fc0').rod(0, 0.82, 1.5, 0, 0.44, 0.03, '#5a3fc0');
  if (a === 'chef') s.rod(0, 0.78, 1, 0, 0.42, 0.42, '#ffffff').ball(0, 1.12, 0, 0.52, 0.24, 0.5, '#ffffff');
  if (a === 'detective') s.ball(0, 0.78, 0, 0.62, 0.05, 0.66, '#7a5228').cap(0, 0.78, 0, 0.52, 0.36, 0.5, '#a87a48');
  return s.build();
}
function bodyShape(look, uni, role) {
  const s = new Shape(), k = COAT[look.coat];
  s.ball(0, 0.4, 0, 0.43, 0.48, 0.37, uni.jersey, undefined, 24).ball(0, 0.07, 0, 0.4, 0.22, 0.35, uni.pants).ring(0, 0.15, 0, 0.395, 0.035, uni.ink === uni.pants ? uni.cap : uni.ink, undefined, undefined, [1, 0.88, 1]);
  s.ring(0, 0.8, 0, 0.21, 0.045, uni.sleeve); s.ball(0, 0.46, 0.355, 0.018, 0.3, 0.03, uni.ink, undefined, 8);
  for (const y of [0.32, 0.46, 0.6]) s.ball(0, y, 0.38 - Math.abs(y - 0.4) * 0.12, 0.028, 0.028, 0.02, uni.sleeve === uni.jersey ? uni.ink : uni.sleeve, undefined, 8);
  if (uni.style === 'pin') for (const x of [-0.27, -0.14, 0.14, 0.27]) s.ball(x, 0.42, Math.sqrt(1 - (x / 0.43) ** 2) * 0.355, 0.009, 0.33, 0.02, uni.ink, undefined, 8);
  s.ring(0.02, 0.24, -0.4, 0.12, 0.062, k.base, [0, 1.35, 0], 5); // くるんとしたしっぽ
  if (look.acc === 'scarf') s.ring(0, 0.8, 0, 0.27, 0.085, '#e04858').ball(0.2, 0.6, 0.36, 0.08, 0.2, 0.05, '#e04858', [0, 0.4, 0.15]);
  if (role === 'catcher') s.ball(0, 0.42, 0.09, 0.42, 0.44, 0.35, uni.cap, undefined, 22).ball(0, 0.42, 0.13, 0.27, 0.34, 0.35, mix(uni.cap, '#ffffff', 0.18));
  return s.build();
}
const ARM = 0.58, LEG = 0.6;
function armShape(look, uni, glove) {
  const s = new Shape(), k = COAT[look.coat], sl = uni.style === 'pin' ? uni.jersey : uni.sleeve;
  s.ball(0, -0.02, 0, 0.15, 0.15, 0.15, sl).rod(0, 0, -0.26, 0, 0.14, 0.145, sl).ring(0, -0.26, 0, 0.13, 0.022, uni.ink).rod(0, -0.24, -ARM, 0, 0.1, 0.11, k.base).ball(0, -ARM, 0, 0.14, 0.14, 0.14, mix(k.base, k.mask, 0.35));
  if (glove) s.ball(0, -ARM - 0.06, 0.05, 0.25, 0.27, 0.13, '#9a5a2c').ball(0, -ARM - 0.05, 0.13, 0.17, 0.19, 0.08, '#6e3d1c').ball(0.17, -ARM + 0.08, 0.06, 0.08, 0.13, 0.08, '#9a5a2c', [0, 0, -0.5]);
  return s.build();
}
function legShape(uni, role) {
  const s = new Shape(); s.ball(0, -0.02, 0, 0.19, 0.17, 0.19, uni.pants).rod(0, 0, -0.34, 0, 0.15, 0.185, uni.pants).rod(0, -0.32, -LEG + 0.06, 0, 0.115, 0.13, role === 'ump' ? '#20242e' : uni.cap);
  if (role === 'catcher') s.ball(0, -0.32, 0.09, 0.15, 0.27, 0.11, uni.cap); return s.build();
}
const SHOE = new Shape().ball(0, 0.1, 0.07, 0.17, 0.12, 0.27, '#22202a').ball(0, 0.03, 0.07, 0.18, 0.035, 0.28, '#f4f0ea').build();
const BAT = new Shape().add(new T.CylinderGeometry(0.075, 0.032, 1.02, 14), '#e2b06c', [0, 0.51, 0]).ball(0, 1.02, 0, 0.075, 0.05, 0.075, '#e2b06c').ball(0, 0, 0, 0.055, 0.03, 0.055, '#b87d3c').add(new T.CylinderGeometry(0.036, 0.034, 0.3, 12), '#2a2430', [0, 0.17, 0]).build();

const tmp = new T.Vector3(), a0 = new T.Vector3(), UP = new T.Vector3(0, 1, 0);
export class Pug {
  constructor(p, uni, role, mood) {
    const look = p.look, lefty = p.throws === 'L', mk = g => { const m = new T.Mesh(g, TOY); m.castShadow = true; return m; };
    this.root = new T.Group(); this.torso = new T.Group(); this.root.add(this.torso); this.own = [];
    const own = g => (this.own.push(g), mk(g));
    this.body = own(bodyShape(look, uni, role)); this.head = own(headShape(look, uni, role, mood)); this.head.position.y = 0.8; this.torso.add(this.body, this.head);
    const g = role === 'field' || role === 'catcher'; this.aR = own(armShape(look, uni, g && lefty)); this.aL = own(armShape(look, uni, g && !lefty)); this.aR.position.set(-0.37, 0.64, 0); this.aL.position.set(0.37, 0.64, 0); this.torso.add(this.aR, this.aL);
    const leg = legShape(uni, role); this.own.push(leg); this.lR = mk(leg); this.lL = mk(leg); this.sR = mk(SHOE); this.sL = mk(SHOE); this.root.add(this.lR, this.lL, this.sR, this.sL);
    if (role === 'off') { this.bat = mk(BAT); this.torso.add(this.bat); }
    if (p.num && role !== 'ump') { const n = new T.Mesh(NUM, number(p.num, uni.ink)); n.scale.set(0.44, 0.49, 0.38); n.position.y = 0.4; this.torso.add(n); }
    const w = { slim: 0.92, normal: 1, chubby: 1.12, big: 1.16 }[look.body] || 1, ht = { slim: 1, big: 1.08 }[look.body] || 0.98; this.size = [w, ht]; this.a = null; this.phase = Math.random() * 6; this.yaw = 0;
  }
  /** pose: 2D 版と同じ名前。x,y は球場の座標（m） */
  update(dt, x, y, pose, yaw, scale, mir, ground = 0) {
    const far = !this.a || Math.hypot(x - this.x, y - this.y) > 8, vx = far || !dt ? 0 : (x - this.x) / dt, vy = far || !dt ? 0 : (y - this.y) / dt, v = Math.hypot(vx, vy); this.x = x; this.y = y;
    this.v = far ? 0 : (this.v || 0) + (v - (this.v || 0)) * Math.min(1, dt * 12);
    const run = pose.startsWith('run'), cheer = pose.startsWith('cheer'), f = FLAT[run ? 'stand' : cheer ? 'cheer' : pose] || FLAT.stand; let t = f.a, k = f.k, hop = 0;
    if (run) {
      this.phase += dt * (7 + Math.min(9, this.v) * 1.1); const s = Math.sin(this.phase), c = Math.cos(this.phase); t = t.slice(); k = 30; t[0] = 0.03; t[1] = 0.24; t[2] = s * 0.18; hop = Math.abs(c) * 0.1;
      t[4] = -0.42; t[5] = 0.42; t[6] = s * 0.45 + 0.1; t[7] = 0.42; t[8] = 0.42; t[9] = -s * 0.45 + 0.1; t[11] = -s * 0.5; t[12] = Math.max(0, c) * 0.34; t[14] = s * 0.5; t[15] = Math.max(0, -c) * 0.34; t[16] = -0.18;
    } else this.phase += dt * 3;
    if (cheer) hop = Math.abs(Math.sin(this.phase * 3)) * 0.42;
    if (mir) t = mirror(t);
    if (!this.a || far) this.a = t.slice(); else { const e = 1 - Math.exp(-k * dt); for (let i = 0; i < t.length; i++) this.a[i] += (t[i] - this.a[i]) * e; }
    const want = run && this.v > 1.2 ? Math.atan2(vx, -vy) : yaw; if (far) this.yaw = want; else { let d = (want - this.yaw) % 6.2832; if (d > Math.PI) d -= 6.2832; if (d < -Math.PI) d += 6.2832; this.yaw += d * Math.min(1, dt * 11); }
    const a = this.a, breath = Math.sin(this.phase) * 0.012, hip = 0.62 - a[0];
    this.root.position.set(x, ground + hop * scale, -y); this.root.rotation.y = this.yaw; this.root.scale.set(scale * this.size[0], scale * this.size[1], scale * this.size[0]);
    this.torso.position.y = hip; this.torso.rotation.set(a[1], a[2], a[3], 'YXZ'); this.body.scale.y = 1 + breath; this.head.rotation.set(a[16], a[17] * 0.8, 0, 'YXZ'); this.head.position.y = 0.8 + breath;
    const b = this.bat && /^(bat|swing|bunt)/.test(pose); if (this.bat) this.bat.visible = !!b;
    if (b) { this.bat.position.set(a[18], a[19], a[20]); tmp.set(a[21], a[22], a[23]).normalize(); this.bat.quaternion.setFromUnitVectors(UP, tmp); this.limb(this.aR, a[18] + tmp.x * 0.1, a[19] + tmp.y * 0.1, a[20] + tmp.z * 0.1, ARM); this.limb(this.aL, a[18] + tmp.x * 0.22, a[19] + tmp.y * 0.22, a[20] + tmp.z * 0.22, ARM); }
    else { this.limb(this.aR, a[4], a[5], a[6], ARM); this.limb(this.aL, a[7], a[8], a[9], ARM); }
    for (const [m, s, i, d] of [[this.lR, this.sR, 10, -1], [this.lL, this.sL, 13, 1]]) { m.position.set(d * 0.18, hip, 0); s.position.set(a[i], a[i + 2], a[i + 1]); s.rotation.set(a[i + 2] * 0.9, d * 0.16, 0); this.limb(m, a[i], a[i + 2] + 0.08, a[i + 1], LEG); }
  }
  limb(m, x, y, z, len) { tmp2.set(x - m.position.x, y - m.position.y, z - m.position.z); const d = tmp2.length() || 0.01; m.quaternion.setFromUnitVectors(DOWN, tmp2.divideScalar(d)); m.scale.y = Math.max(0.35, Math.min(1.6, d / len)); }
  /** 打席の後ろから見るとき、捕手がストライクゾーンを隠さないよう透かす */
  ghost(on) {
    if (this.isGhost === on) return; this.isGhost = on;
    if (!this.pre) { this.pre = []; this.root.traverse(o => { if (o.isMesh) this.pre.push([o, o.material]); }); this.pre = this.pre.map(([o, mat]) => { const d = new T.Mesh(o.geometry, HOLE); d.renderOrder = 1; o.add(d); return [o, mat, d]; }); }
    for (const [o, mat, d] of this.pre) { d.visible = on && mat === TOY; o.material = on && mat === TOY ? GHOST : mat; o.renderOrder = on ? 2 : 0; GHOST.envMap = TOY.envMap; }
  }
  dispose() { for (const g of this.own) g.dispose(); this.root.removeFromParent(); }
}
const tmp2 = new T.Vector3();
