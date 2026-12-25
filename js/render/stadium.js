// 球場の背景を 1 枚絵として前もって描く。観客の姿勢違いで 3 枚作り、歓声のときに切り替える。
import { wallR, BASES, FENCE_H, angleOf } from '../game/field.js';
import { RNG } from '../core/util.js';
import { crowdPug, mix, emblem } from './sprites.js';
export const PX = 5.1, W = 1060, H = 900, OX = 530, OY = 740;
export const bgX = x => OX + x * PX, bgY = y => OY - y * PX;
const TIME = {
  day: { g1: '#58b04a', g2: '#4ea342', dirt: '#d9a066', dirt2: '#cc9258', seat: '#3f5a8c', tint: null, sky: '#7ec8f0' },
  dusk: { g1: '#5a9f48', g2: '#4f923f', dirt: '#d6935c', dirt2: '#c7854e', seat: '#4c4a78', tint: 'rgba(255,120,40,.16)', sky: '#f0a070' },
  night: { g1: '#3f9a50', g2: '#378d48', dirt: '#c08a5c', dirt2: '#b27d50', seat: '#26345c', tint: 'rgba(20,20,90,.2)', sky: '#141838' },
};
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));

export function buildStadium(time = 'day', home, away) {
  const T = TIME[time], base = document.createElement('canvas'); base.width = W; base.height = H;
  const g = base.getContext('2d'), img = g.createImageData(W, H), d = img.data;
  const C = Object.fromEntries(Object.entries({ g1: T.g1, g2: T.g2, dirt: T.dirt, dirt2: T.dirt2, track: mix(T.dirt, '#8a5a34', 0.25), seat: T.seat, seat2: mix(T.seat, '#000000', 0.16) }).map(([k, v]) => [k, hex(v)]));
  const rng = new RNG(5), noise = new Uint8Array(4096).map(() => rng.int(0, 255));
  for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
    const x = (X - OX) / PX, y = (OY - Y) / PX, r = Math.hypot(x, y), w = wallR(angleOf(x, y)), n = noise[(X * 7 + Y * 131) & 4095];
    let c;
    if (r > w) c = Math.floor((r - w) / 2.2) % 2 ? C.seat : C.seat2;
    else {
      const dm = Math.hypot(x, y - 18.44), inner = Math.abs(x) + Math.abs(y - 19.4) < 16.6;
      const near = BASES.some(b => Math.hypot(x - b[0], y - b[1]) < 3.4);
      const infield = dm < 29.5 && y > Math.abs(x) - 3.4 && !inner;
      if (r > w - 4.2) c = C.track;
      else if (dm < 2.9 || r < 4.6 || infield || (near && dm < 30)) c = n > 225 ? C.dirt2 : C.dirt;
      else c = Math.floor((inner ? x + y + 200 : Math.hypot(x, y + 30)) / 6) % 2 ? C.g1 : C.g2;
      if (n > 247 && (c === C.g1 || c === C.g2)) c = C.g1.map(v => v + 16);
    }
    const i = (Y * W + X) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
  // 白線
  const L = Math.floor(95 / Math.SQRT2 * PX);
  for (let i = 12; i < L; i++) { R(OX + i, OY - i, 2, 1, '#ffffff'); R(OX - i - 1, OY - i, 2, 1, '#ffffff'); }
  g.strokeStyle = '#ffffff'; g.lineWidth = 1; // バッターボックスと本塁
  g.strokeRect(OX - 24.5, OY - 10.5, 15, 22); g.strokeRect(OX + 9.5, OY - 10.5, 15, 22);
  g.beginPath(); g.moveTo(OX - 12.5, OY + 13); g.lineTo(OX - 12.5, OY + 24.5); g.lineTo(OX + 12.5, OY + 24.5); g.lineTo(OX + 12.5, OY + 13); g.stroke();
  R(OX - 7, OY - 4, 14, 4, '#ffffff'); R(OX - 5, OY, 10, 1, '#ffffff'); R(OX - 3, OY + 1, 6, 2, '#ffffff'); R(OX - 1, OY + 3, 2, 1, '#ffffff');
  R(OX - 6, bgY(18.44) - 1, 12, 3, '#ffffff'); R(OX - 9, bgY(18.44) + 4, 18, 2, C.dirt2 ? T.dirt2 : '#c98');
  for (const b of [1, 2, 3]) { const [x, y] = BASES[b]; R(bgX(x) - 4, bgY(y) - 3, 8, 6, '#ffffff'); R(bgX(x) - 4, bgY(y) + 3, 8, 1, '#a89c8c'); }
  // 芝のロゴ
  g.globalAlpha = 0.16; g.drawImage(emblem(home), OX - 57, bgY(66) - 57, 114, 114); g.globalAlpha = 1;
  const sprites = [0, 1, 2].map(v => {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const q = c.getContext('2d'); q.drawImage(base, 0, 0);
    crowd(q, v, home, away); walls(q, home, away, time);
    if (T.tint) { q.fillStyle = T.tint; q.fillRect(0, 0, W, H); }
    if (time === 'night') lights(q);
    return c;
  });
  return { frames: sprites, sky: T.sky };
}

function crowd(g, v, home, away) {
  const rng = new RNG(42), seats = [], coats = ['fawn', 'fawn', 'black', 'silver', 'apricot', 'white'];
  for (let k = 0; k < 9; k++) for (let a = -Math.PI; a < Math.PI;) {
    const w = wallR(a) + 3.4 + k * 2.5, x = w * Math.sin(a), y = w * Math.cos(a); a += 2.25 / w;
    const occupied = rng.chance(0.9), coat = rng.pick(coats), fan = rng.chance(0.55), up = rng.next(), j = rng.range(-0.4, 0.4);
    if (Math.abs(x) < 25 && y > 100 && k > 1) continue; // スコアボード
    if (occupied) seats.push({ x: bgX(x + j) - 5, y: bgY(y) - 9, coat, shirt: fan ? (x > 0 ? home.color : away.color) : rng.pick(['#e8e0d0', '#d86a5a', '#6aa8d8', '#e8c050', '#88c078']), up });
  }
  seats.sort((p, q) => p.y - q.y);
  for (const s of seats) if (s.x > -12 && s.x < W && s.y > -12 && s.y < H) crowdPug(g, Math.round(s.x), Math.round(s.y), s.coat, s.shirt, v === 0 ? 0 : (s.up < 0.5) === (v === 1) ? 1 : 0);
  // バックスクリーン
  const by = bgY(119) - 104;
  g.fillStyle = '#5b3a1e'; g.fillRect(OX - 122, by, 244, 90); g.fillStyle = '#8a5a30'; g.fillRect(OX - 122, by, 244, 3); g.fillStyle = '#123a24'; g.fillRect(OX - 117, by + 5, 234, 80);
}
export const BOARD = { x: OX - 117, y: bgY(119) - 99, w: 234, h: 80 };

function walls(g, home, away, time) {
  const step = 0.012, fairH = FENCE_H * PX, ads = [home.color, '#1f6b3a', away.color, '#1f6b3a'];
  for (let a = -Math.PI; a < Math.PI; a += step) {
    const p = [a, a + step].map(t => { const w = wallR(t); return [bgX(w * Math.sin(t)), bgY(w * Math.cos(t))]; });
    const fair = Math.abs(a) <= Math.PI / 4, h = fair ? fairH : 7;
    g.fillStyle = fair ? ads[Math.floor((a + 4) / 0.2) % 4] : '#2a5f8a';
    g.beginPath(); g.moveTo(p[0][0], p[0][1]); g.lineTo(p[1][0] + 0.6, p[1][1]); g.lineTo(p[1][0] + 0.6, p[1][1] - h); g.lineTo(p[0][0], p[0][1] - h); g.fill();
    g.fillStyle = fair ? '#ffe04a' : '#e8f0f4'; g.fillRect(Math.round(p[0][0]), Math.round(Math.min(p[0][1], p[1][1]) - h - 1), Math.ceil(Math.abs(p[1][0] - p[0][0])) + 1, 2);
  }
  for (const s of [-1, 1]) { const q = 96 / Math.SQRT2; g.fillStyle = '#ffd23c'; g.fillRect(Math.round(bgX(s * q)) - 1, Math.round(bgY(q)) - 62, 3, 62); } // ポール
}

function lights(g) {
  g.globalCompositeOperation = 'lighter';
  for (const [x, y] of [[-70, 95], [70, 95], [-40, -6], [40, -6]]) {
    const r = g.createRadialGradient(bgX(x), bgY(y), 4, bgX(x), bgY(y), 230); r.addColorStop(0, 'rgba(255,250,210,.4)'); r.addColorStop(1, 'rgba(255,250,210,0)'); g.fillStyle = r; g.fillRect(0, 0, W, H);
  }
  g.globalCompositeOperation = 'source-over';
}
