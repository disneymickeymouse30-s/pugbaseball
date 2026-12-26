// 立体の球場：地面・壁・スタンド・観客・スコアボード・照明・空。形はすべて field.js の寸法から作る。
import * as T from '../../vendor/three.min.js';
import { wallR, BASES, FENCE_H } from '../game/field.js';
import { RNG } from '../core/util.js';
import { COAT, mix } from '../render/sprites.js';
import { Shape } from './pug.js';

export const LOOK = {
  day: { sky: ['#2f86dc', '#8ecdf5', '#e4f4fb'], cloud: '#ffffff', sun: '#fff1d6', sunI: 3.1, sunP: [-40, 70, 35], hs: '#cfe8ff', hg: '#6f9a55', hI: 1.5, g: ['#5fb649', '#4ea43d'], dirt: '#c98d57', fog: '#cfe9f7', expo: 1 },
  dusk: { sky: ['#4b4a94', '#f08a62', '#ffd39a'], cloud: '#ffc8a0', sun: '#ffc79a', sunI: 2.9, sunP: [-60, 34, 20], hs: '#ffc8b0', hg: '#6a6a50', hI: 1.25, g: ['#63a850', '#549a45'], dirt: '#b98a62', fog: '#f3b48c', expo: 1 },
  night: { sky: ['#070b22', '#141c48', '#2c3a74'], cloud: '#2a3566', sun: '#f2f6ff', sunI: 2.9, sunP: [-25, 70, 30], hs: '#93a6e8', hg: '#35503a', hI: 0.95, g: ['#4fa948', '#43983e'], dirt: '#bd8453', fog: '#1b2552', expo: 1.05 },
};
const tex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), c); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };

/** 地面の絵。x0..x0+size, y0..y0+size（m）を 1 枚に描く */
function ground(L, x0, y0, size, px, inner) {
  return tex(px, px, g => {
    const k = px / size, rng = new RNG(5); g.setTransform(k, 0, 0, -k, -x0 * k, (y0 + size) * k);
    g.fillStyle = L.g[0]; g.fillRect(x0, y0, size, size);
    g.save(); g.rotate(Math.PI / 4); g.fillStyle = L.g[1]; for (let i = -40; i < 40; i += 2) g.fillRect(i * 6, -400, 6, 800); g.globalAlpha = 0.45; for (let i = -40; i < 40; i += 2) g.fillRect(-400, i * 6, 800, 6); g.restore();
    const poly = (r, from = -Math.PI, to = Math.PI) => { g.beginPath(); for (let i = 0; i <= 160; i++) { const t = from + ((to - from) * i) / 160, d = r(t); g.lineTo(d * Math.sin(t), d * Math.cos(t)); } };
    // 警告帯
    g.fillStyle = L.dirt; g.beginPath(); for (let i = 0; i <= 200; i++) { const t = -Math.PI + (i / 200) * 6.2832, d = wallR(t) + 2; g.lineTo(d * Math.sin(t), d * Math.cos(t)); } for (let i = 200; i >= 0; i--) { const t = -Math.PI + (i / 200) * 6.2832, d = wallR(t) - 4; g.lineTo(d * Math.sin(t), d * Math.cos(t)); } g.fill('evenodd');
    // 内野の土
    const D = BASES[1][0]; g.save(); g.beginPath(); g.moveTo(0, -3); g.lineTo(80, 77); g.lineTo(-80, 77); g.closePath(); g.clip(); g.fillStyle = L.dirt; g.beginPath(); g.arc(0, 18.44, 29.5, 0, 7); g.fill(); g.restore();
    for (const s of [-1, 1]) { g.strokeStyle = L.dirt; g.lineWidth = 2.6; g.beginPath(); g.moveTo(0, 0); g.lineTo(s * D, D); g.stroke(); }
    const q = 2.6, G = () => { g.beginPath(); g.moveTo(0, q * 1.6); g.lineTo(D - q * 1.5, D); g.lineTo(0, 2 * D - q * 1.6); g.lineTo(-D + q * 1.5, D); g.closePath(); };
    g.save(); G(); g.clip(); g.fillStyle = L.g[0]; g.fillRect(-40, -5, 80, 80); g.rotate(Math.PI / 4); g.fillStyle = L.g[1]; for (let i = -20; i < 20; i += 2) g.fillRect(i * 3, -100, 3, 200); g.restore();
    g.fillStyle = L.dirt; for (const [x, y] of BASES.slice(1, 4)) { g.beginPath(); g.arc(x, y, 3.6, 0, 7); g.fill(); } g.beginPath(); g.arc(0, 0.3, 6, 0, 7); g.fill(); g.beginPath(); g.arc(0, 18.44, 3, 0, 7); g.fill();
    // 土と芝のざらつき
    const n = inner ? 26000 : 9000; for (let i = 0; i < n; i++) { const x = x0 + rng.next() * size, y = y0 + rng.next() * size, s = inner ? 0.05 + rng.next() * 0.07 : 0.2 + rng.next() * 0.3; g.fillStyle = rng.next() < 0.5 ? 'rgba(255,255,220,.09)' : 'rgba(30,20,0,.09)'; g.fillRect(x, y, s, s); }
    // 白線
    g.strokeStyle = '#fbfaf2'; g.lineWidth = 0.17; g.lineCap = 'butt'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 1.4, 1.4); g.lineTo(s * 68, 68); g.stroke(); g.strokeRect(s * 1.75 - 0.95, -1.7, 1.9, 3.6); }
    g.beginPath(); g.moveTo(-1.5, -1.9); g.lineTo(-1.5, -4.6); g.lineTo(1.5, -4.6); g.lineTo(1.5, -1.9); g.stroke();
  });
}
const strip = (r0, h0, r1, h1, n = 180, from = -Math.PI, to = Math.PI) => { // 壁に沿って一周する帯
  const p = [], uv = [], ix = []; for (let i = 0; i <= n; i++) { const t = from + ((to - from) * i) / n, w = wallR(t), a = w + r0, b = w + r1; p.push(a * Math.sin(t), h0, -a * Math.cos(t), b * Math.sin(t), h1, -b * Math.cos(t)); uv.push(i / 4, 0, i / 4, 1); if (i < n) { const k = i * 2; ix.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return g;
};
const FONT = "'DotGothic16','Hiragino Maru Gothic ProN',sans-serif";

export class Park {
  constructor(time, home, away) {
    const L = (this.L = LOOK[time]), G = (this.group = new T.Group()), add = (g, m, sh) => { const o = new T.Mesh(g, m); o.receiveShadow = !!sh; G.add(o); return o; }, std = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: 0.75, ...o }), rng = new RNG(77);
    // 地面：全体と、きめ細かい内野の 2 枚
    const flat = (x0, y0, size, px, h, inner) => { const g = new T.PlaneGeometry(size, size); g.rotateX(-Math.PI / 2); const o = add(g, new T.MeshStandardMaterial({ map: ground(L, x0, y0, size, px, inner), roughness: 0.95 }), true); o.position.set(x0 + size / 2, h, -(y0 + size / 2)); return o; };
    flat(-130, -35, 260, 2048, 0, false); flat(-32, -12, 64, 2048, 0.02, true);
    const under = add(new T.CircleGeometry(330, 40).rotateX(-Math.PI / 2), std(mix(L.g[1], '#203020', 0.4))); under.position.y = -0.3;
    const mound = add(new T.SphereGeometry(3, 28, 10, 0, 6.2832, 0, 0.5), std(L.dirt, { roughness: 0.95 }), true); mound.position.set(0, -2.35, -18.44); mound.scale.set(1.9, 1, 1.9);
    const white = std('#fffdf6', { roughness: 0.5 }); for (const [x, y] of BASES.slice(1, 4)) { const b = add(new T.BoxGeometry(0.85, 0.16, 0.85), white, true); b.position.set(x, 0.08, -y); b.rotation.y = Math.PI / 4; b.castShadow = true; }
    const hp = new T.Shape(); hp.moveTo(-0.45, 0.45); hp.lineTo(0.45, 0.45); hp.lineTo(0.45, 0); hp.lineTo(0, -0.45); hp.lineTo(-0.45, 0); const plate = add(new T.ExtrudeGeometry(hp, { depth: 0.05, bevelEnabled: false }).rotateX(-Math.PI / 2), white, true); plate.position.y = 0.02;
    const rubber = add(new T.BoxGeometry(0.9, 0.08, 0.2), white); rubber.position.set(0, 0.66, -18.44);
    // 外野フェンスと内野フェンス
    const q = Math.PI / 4, wall = std(mix(home.color, '#0c2a4c', 0.55), { side: T.DoubleSide, roughness: 0.55 }), rim = std('#ffd84a', { side: T.DoubleSide }), low = std(mix(home.color, '#ffffff', 0.12), { side: T.DoubleSide });
    add(strip(0, 0, 0, FENCE_H, 90, -q, q), wall, true); add(strip(-0.06, FENCE_H - 0.18, -0.06, FENCE_H + 0.08, 90, -q, q), rim); for (const s of [-1, 1]) add(strip(0, 0, 0, 1.5, 80, s > 0 ? q : -Math.PI, s > 0 ? Math.PI : -q), low, true);
    const ad = (t, text, bg, fg) => { const w = 7.6 / wallR(t), sg = strip(-0.1, 0.4, -0.1, 2.4, 10, t - w, t + w), uv = sg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, Math.floor(i / 2) / 10); add(sg, new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: 0.6, map: tex(768, 102, g => { g.fillStyle = bg; g.fillRect(0, 0, 768, 102); g.fillStyle = fg; g.font = `66px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 384, 54); }) })); };
    [['ほねっこ食堂', '#fff3d6', '#b5271c'], ['にくきゅう銀行', '#2f62b0', '#ffffff'], ['おさんぽ鉄道', '#ffc83c', '#3a2430'], ['ワンワン牛乳', '#ffffff', '#2f62b0'], ['しっぽ工務店', '#2c7f4c', '#ffffff'], ['くんくん製パン', '#f08a24', '#ffffff']].forEach((a, i) => ad(-0.62 + i * 0.248 + (i > 2 ? 0.0 : 0), ...a));
    for (const s of [-1, 1]) { const w = wallR(s * q), p = add(new T.CylinderGeometry(0.14, 0.14, 15, 8), rim); p.position.set(s * w * Math.SQRT1_2, 7.5, -w * Math.SQRT1_2); }
    // スタンド
    const seat = std(mix(home.color, time === 'night' ? '#1c2648' : '#4a5a86', 0.7), { side: T.DoubleSide, roughness: 0.85 }), con = std(time === 'night' ? '#4a5478' : '#c9ced8', { side: T.DoubleSide, roughness: 0.9 });
    const R = 13, dr = 1.75, dh = 1.0, H0 = FENCE_H; add(strip(0, H0 - 1.4, 0.7, H0 - 0.7), con); add(strip(0.7, H0 - 0.9, 0.7 + R * dr, H0 - 0.9 + R * dh), seat, true); add(strip(0.7 + R * dr, 0, 0.7 + R * dr, H0 + 1.4 + R * dh), con); add(strip(0.7 + R * dr, H0 + 1.4 + R * dh, 6 + R * dr, H0 + 4 + R * dh), con);
    this.crowd(home, away, rng, R, dr, dh, H0);
    // バックスクリーンとスコアボード
    const c = wallR(0), eye = add(new T.BoxGeometry(34, 11, 2), std('#17352a')); eye.position.set(0, 7, -c - 6);
    this.sb = document.createElement('canvas'); this.sb.width = 1024; this.sb.height = 384; this.sbT = new T.CanvasTexture(this.sb); this.sbT.colorSpace = T.SRGBColorSpace;
    const fr = add(new T.BoxGeometry(47, 19, 2.5), std('#7a5230')); fr.position.set(0, 22, -c - 9); const face = add(new T.PlaneGeometry(45, 17), new T.MeshBasicMaterial({ map: this.sbT, toneMapped: false })); face.position.set(0, 22, -c - 7.6);
    // 照明塔
    const pole = std('#8d96a8'), lamp = new T.MeshBasicMaterial({ color: time === 'day' ? '#dfe6ee' : '#ffffff', toneMapped: false }); for (const t of [-0.95, -0.42, 0.42, 0.95]) { const w = wallR(t) + 30, x = w * Math.sin(t), z = -w * Math.cos(t), p = add(new T.CylinderGeometry(0.6, 0.9, 44, 8), pole); p.position.set(x, 22, z); const b = add(new T.BoxGeometry(13, 7, 1), pole); b.position.set(x, 46, z); b.lookAt(0, 10, -20); const l = new T.InstancedMesh(new T.CircleGeometry(0.95, 14), lamp, 15), m = new T.Matrix4(); for (let i = 0; i < 15; i++) l.setMatrixAt(i, m.makeTranslation(((i % 5) - 2) * 2.4, (Math.floor(i / 5) - 1) * 2.1, 0.56)); b.add(l); if (time !== 'day') { const s = new T.Sprite(Park.glow()); s.scale.set(34, 34, 1); s.position.z = 1.5; b.add(s); } }
    // 空と遠くの丘
    const sky = add(new T.SphereGeometry(600, 32, 16), new T.MeshBasicMaterial({ side: T.BackSide, fog: false, depthWrite: false, toneMapped: false, map: tex(1024, 512, g => { const gr = g.createLinearGradient(0, 0, 0, 270); gr.addColorStop(0, L.sky[0]); gr.addColorStop(0.62, L.sky[1]); gr.addColorStop(1, L.sky[2]); g.fillStyle = gr; g.fillRect(0, 0, 1024, 512); if (time === 'night') for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,255,255,${0.3 + rng.next() * 0.7})`; g.fillRect(rng.next() * 1024, rng.next() * 210, 1.4, 1.4); } g.fillStyle = L.cloud; for (let i = 0; i < 26; i++) { const x = rng.next() * 1024, y = 130 + rng.next() * 90, s = 10 + rng.next() * 16; g.globalAlpha = time === 'night' ? 0.35 : 0.88; for (let j = 0; j < 6; j++) { g.beginPath(); g.ellipse(x + (j - 2.5) * s * 0.72, y - Math.sin(j * 0.63) * s * 0.42, s * 0.75, s * 0.42, 0, 0, 7); g.fill(); } } }) })); sky.renderOrder = -1; this.sky = sky;
    const hill = std(mix(L.fog, '#4a7a58', time === 'night' ? 0.25 : 0.55), { fog: false, roughness: 1 }); for (let i = 0; i < 22; i++) { const a = (i / 22) * 6.2832, m = add(new T.SphereGeometry(1, 16, 8), hill); m.position.set(Math.sin(a) * 380, -14, Math.cos(a) * 380); m.scale.set(80 + rng.next() * 40, 38 + rng.next() * 34, 60); }
  }
  static glow() { return new T.SpriteMaterial({ map: tex(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,240,.75)'); r.addColorStop(0.3, 'rgba(230,238,255,.22)'); r.addColorStop(1, 'rgba(200,220,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }), blending: T.AdditiveBlending, depthWrite: false, fog: false }); }

  crowd(home, away, rng, R, dr, dh, H0) {
    this.wave = { t: { value: 0 }, c: { value: 0 } };
    const head = new Shape(); const S = (x, y, z, a, b, c, col, seg = 7) => head.ball(x, y, z, a, b, c, col, undefined, seg); S(0, 0.95, 0, 0.42, 0.38, 0.38, '#ffffff', 8); S(0, 0.86, 0.26, 0.22, 0.17, 0.17, '#4a3a3a', 5); for (const d of [-1, 1]) { S(d * 0.4, 1.0, 0, 0.09, 0.2, 0.15, '#4a3a3a', 4); S(d * 0.18, 1.02, 0.33, 0.07, 0.08, 0.05, '#120c10', 4); }
    const body = new Shape().ball(0, 0.4, 0, 0.36, 0.42, 0.3, '#ffffff', undefined, 6);
    const mat = () => { const m = new T.MeshLambertMaterial({ vertexColors: true }); m.onBeforeCompile = s => { s.uniforms.uT = this.wave.t; s.uniforms.uC = this.wave.c; s.vertexShader = 'uniform float uT,uC;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n float ph=instanceMatrix[3].x*1.7+instanceMatrix[3].z*2.3; transformed.y+=abs(sin(uT*(5.+fract(ph)*2.)+ph))*(.05+uC*.75);'); }; return m; };
    const hm = mat(), bm = mat(), hg = head.build(), bg = body.build(), SEC = 14, by = Array.from({ length: SEC }, () => []), coats = Object.values(COAT).map(c => c.light);
    const hc = [home.color, home.color, mix(home.color, '#ffffff', 0.5), home.sub], ac = [away.color, away.color, mix(away.color, '#ffffff', 0.5), away.sub], any = ['#ff8a7a', '#ffd86a', '#8ad0ff', '#b8e88a', '#ffffff'];
    for (let r = 0; r < R; r++) for (let t = -Math.PI; t < Math.PI;) { const d = wallR(t) + 1.4 + r * dr; t += (1.55 + rng.next() * 0.4) / d; if (Math.abs(t) < 0.19 || rng.next() < 0.1) continue; by[Math.min(SEC - 1, Math.floor(((t + Math.PI) / 6.2832) * SEC))].push([t, d, H0 - 0.5 + r * dh]); }
    const m = new T.Matrix4(), e = new T.Euler(), q = new T.Quaternion(), p = new T.Vector3(), s = new T.Vector3(), col = new T.Color(); this.count = 0;
    for (const list of by) {
      if (!list.length) continue; const a = new T.InstancedMesh(hg, hm, list.length), b = new T.InstancedMesh(bg, bm, list.length); this.count += list.length;
      list.forEach(([t, d, y], i) => { p.set(d * Math.sin(t), y, -d * Math.cos(t)); const z = 0.95 + rng.next() * 0.25; m.compose(p, q.setFromEuler(e.set(0, -t + (rng.next() - 0.5) * 0.4, 0)), s.set(z, z, z)); a.setMatrixAt(i, m); b.setMatrixAt(i, m); a.setColorAt(i, col.set(rng.pick(coats))); b.setColorAt(i, col.set(rng.pick(rng.next() < 0.2 ? any : t > 0 ? hc : ac))); });
      a.computeBoundingSphere(); b.computeBoundingSphere(); this.group.add(a, b);
    }
  }
  board(m) {
    const sig = [m.inning, m.half, m.sides.map(s => s.line.join('.') + s.score), m.count].join(); if (sig === this.sig) return; this.sig = sig;
    const g = this.sb.getContext('2d'), t = (s, x, y, c = '#fff8e0', z = 58) => { g.fillStyle = c; g.font = `${z}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); }; g.fillStyle = '#0f3322'; g.fillRect(0, 0, 1024, 384);
    if (m.derby) { t('ホームラン競争', 512, 110, '#ffe060', 80); t(`${m.count}本`, 512, 260, '#fff8e0', 140); } else { const n = Math.max(9, m.inning), f = n - 9; for (let i = 0; i < 9; i++) t(f + i + 1, 285 + i * 66, 60, '#9ad0a8', 44); t('計', 930, 60, '#ffe060', 44); m.sides.forEach((s, j) => { const y = 170 + j * 125; g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(24, y - 66, 976, 3); t(s.team.short, 125, y, s === m.off ? '#ffe060' : '#fff8e0', 60); for (let i = 0; i < 9; i++) if (s.line[f + i] !== undefined) t(s.line[f + i], 285 + i * 66, y); t(s.score, 930, y, '#ffe060', 72); }); }
    this.sbT.needsUpdate = true;
  }
  dispose() { this.group.traverse(o => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } o.isInstancedMesh && o.dispose(); }); this.group.removeFromParent(); this.sbT.dispose(); }
}
