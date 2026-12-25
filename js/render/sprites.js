// パグのドット絵。画像ファイルは使わず、すべてコードで 1 ドットずつ描く。
export const COAT = {
  fawn: { base: '#e8b878', light: '#f8d8a4', shade: '#c48c50', mask: '#4a3430', dark: '#2c1e20' },
  apricot: { base: '#f0924a', light: '#ffbe80', shade: '#c46a2c', mask: '#583028', dark: '#331a1a' },
  silver: { base: '#b9bcc8', light: '#dcdfe8', shade: '#8a8d9e', mask: '#43424f', dark: '#26252f' },
  black: { base: '#54505f', light: '#7a7588', shade: '#3b3745', mask: '#2a2732', dark: '#17151c' },
  white: { base: '#f7f0e2', light: '#ffffff', shade: '#d2c4ae', mask: '#8a7468', dark: '#4a3a38' },
};
const INK = '#1d1420';
export const S = 48, OX = 24, OY = 43; // スプライトの大きさと足元の原点

function pen(size) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d', { willReadFrequently: true });
  const r = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), w, h); };
  const e = (cx, cy, rx, ry, col) => { // 楕円
    g.fillStyle = col;
    for (let y = Math.ceil(cy - ry); y <= cy + ry; y++) {
      const k = 1 - ((y - cy) / ry) ** 2; if (k < 0) continue;
      const w = rx * Math.sqrt(k), a = Math.round(cx - w), b = Math.round(cx + w); g.fillRect(a, y, b - a + 1, 1);
    }
  };
  const line = (x0, y0, x1, y1, col, w = 1) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1); g.fillStyle = col;
    for (let i = 0; i <= n; i++) g.fillRect(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), w, w);
  };
  const outline = (col = INK) => {
    const d = g.getImageData(0, 0, size, size), a = d.data, src = new Uint8Array(size * size);
    for (let i = 0; i < src.length; i++) src[i] = a[i * 4 + 3] > 20 ? 1 : 0;
    const n = [parseInt(col.slice(1, 3), 16), parseInt(col.slice(3, 5), 16), parseInt(col.slice(5, 7), 16)];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = y * size + x; if (src[i]) continue;
      if ((x && src[i - 1]) || (x < size - 1 && src[i + 1]) || (y && src[i - size]) || (y < size - 1 && src[i + size])) { a[i * 4] = n[0]; a[i * 4 + 1] = n[1]; a[i * 4 + 2] = n[2]; a[i * 4 + 3] = 255; }
    }
    g.putImageData(d, 0, 0);
  };
  return { c, g, r, e, line, outline };
}

// ───── 小さい全身スプライト ─────
/**
 * face: 'front' | 'side'（右向き）| 'back'
 * pose: stand run0-3 wind1 wind2 throw catch dive bat swing1 swing2 swing3 bunt crouch cheer0 cheer1 sad squat
 */
function drawPug(look, uni, face, pose, role) {
  const p = pen(S), { r, e, line } = p, k = COAT[look.coat];
  const fat = { slim: -1, normal: 0, chubby: 2, big: 2 }[look.body] || 0, big = look.body === 'big' ? 1 : 0;
  const cx = OX, foot = OY, crouch = pose === 'crouch' ? 5 : pose === 'squat' ? 2 : 0;
  const jump = pose === 'cheer1' ? 3 : 0, run = /^run/.test(pose) ? +pose[3] : -1;
  const bob = run === 1 || run === 3 ? 1 : 0;
  const by = foot - 5 - jump + (crouch ? 1 : 0) - bob; // 胴の下端
  const bh = 9 + big - Math.min(3, crouch), bt = by - bh; // 胴の上端
  const hy = bt - 6 - big + (pose === 'sad' ? 2 : 0), bw = 5 + fat; // 頭の中心
  const J = uni.jersey, SL = uni.sleeve, PT = uni.pants;
  const hx = face === 'side' ? cx + 1 : cx, rx = 8 + big, ry = 6 + big;
  const paw = k.base, shoe = role === 'ump' ? '#15131a' : uni.brim === '#ffffff' ? uni.cap : k.mask;

  if (pose === 'dive') { // 横っ飛び
    e(cx - 13, foot - 7, 3, 3, k.shade); e(cx - 13, foot - 7, 1, 1, k.light);
    r(cx - 13, foot - 4, 5, 3, PT); r(cx - 17, foot - 5, 4, 3, shoe); r(cx - 11, foot - 9, 13, 7, J); r(cx - 11, foot - 5, 13, 1, SL);
    r(cx + 10, foot - 5, 5, 3, SL); e(cx + 17, foot - 4, 3, 3, '#a4582a'); e(cx + 6, foot - 9, 8, 6, k.base); faceSide(cx + 6, foot - 9); cap(cx + 6, foot - 9, 'side'); p.outline(); return p.c;
  }

  // しっぽ（くるん）
  const tail = (x, y) => { e(x, y, 3, 3, k.base); r(x, y - 1, 2, 2, k.shade); r(x - 1, y, 1, 1, k.shade); r(x + 1, y + 1, 1, 1, k.light); };
  if (face === 'side') tail(cx - bw - 2, by - 3); else if (face === 'front') tail(cx + bw + 2, by - 4);

  // 足
  const leg = (x, y, h) => { r(x, y, 4, h, PT); r(x, y + h, 4 + (face === 'side' ? 1 : 0), 2, shoe); };
  const ly = by - 1;
  if (crouch > 2) { r(cx - bw - 2, by, 5, 3, PT); r(cx + bw - 2, by, 5, 3, PT); r(cx - bw - 3, by + 3, 5, 2, shoe); r(cx + bw - 1, by + 3, 5, 2, shoe); }
  else if (run >= 0) {
    const o = [[-6, 0, 4, 2], [-2, 1, 1, 3], [4, 2, -6, 0], [1, 3, -2, 1]][run];
    if (face === 'side') { leg(cx - 2 + o[2], ly - (o[3] > 1 ? 1 : 0), 4); leg(cx - 2 + o[0], ly - (o[1] > 1 ? 1 : 0), 4); }
    else { leg(cx - bw + 1, ly, run < 2 ? 4 : 2); leg(cx + bw - 4, ly, run < 2 ? 2 : 4); }
  } else if (pose === 'wind2') { if (face === 'side') { leg(cx - 3, ly, 4); r(cx + 2, by - 4, 6, 4, PT); r(cx + 7, by - 1, 3, 3, shoe); } else { leg(cx - 1, ly, 4); r(cx - bw - 1, by - 4, 6, 4, PT); r(cx - bw - 1, by - 1, 4, 3, shoe); } }
  else if (pose === 'throw' || pose === 'swing2' || pose === 'swing3') { const w = face === 'side' ? 5 : 3; leg(cx - bw - (w - 3), ly, 4); leg(cx + bw - 4 + w - 2, ly, 4); }
  else { leg(cx - bw + 1, ly, 4 + jump); leg(cx + bw - 4, ly, 4 + jump); }

  // 胴
  const x0 = cx - bw;
  r(x0 + 1, bt, bw * 2 - 1, bh + 1, J); r(x0, bt + 2, bw * 2 + 1, bh - 2, J);
  if (fat > 0) r(x0 - 1, bt + 4, bw * 2 + 3, bh - 5, J);
  if (uni.style === 'pin') for (let x = x0 + 1; x < x0 + bw * 2; x += 2) r(x, bt + 1, 1, bh, mix(J, uni.ink, 0.28));
  if (uni.style === 'raglan') r(x0, by - 2, bw * 2 + 1, 1, SL);
  r(x0 + 1, by, bw * 2 - 1, 1, uni.brim === J ? uni.ink : mix(uni.ink, '#000000', 0.2)); // ベルト
  if (face === 'front') { r(cx - 2, bt + 4, 2, 2, uni.ink); r(cx + 1, bt + 3, 2, 2, uni.ink); r(cx, bt + 1, 1, 2, mix(J, '#000000', 0.2)); }
  if (face === 'back') { r(cx - 2, bt + 3, 2, 4, uni.ink); r(cx + 1, bt + 3, 2, 4, uni.ink); }
  if (role === 'catcher') { const g = '#8c2f2a'; r(x0 + 1, bt + 1, bw * 2 - 1, bh - 1, face === 'back' ? J : g); if (face === 'back') { line(x0 + 1, bt + 1, x0 + bw * 2 - 1, by - 1, '#3b2a24', 2); line(x0 + bw * 2 - 1, bt + 1, x0 + 1, by - 1, '#3b2a24', 2); } }
  if (face === 'back') tail(cx, by - 1);

  // 腕・道具
  const arm = (x, y, dx, dy, tool) => { line(x, y, x + dx * 0.5, y + dy * 0.5, uni.style === 'raglan' ? SL : J, 3); line(x + dx * 0.5, y + dy * 0.5, x + dx, y + dy, SL, 3); r(x + dx, y + dy, 3, 3, paw); if (tool === 'glove') { e(x + dx + 1, y + dy + 1, 3, 3, '#a4582a'); r(x + dx, y + dy, 2, 1, '#d08a4a'); } };
  const L = x0 - 1, R = x0 + bw * 2 - 1, ay = bt + 1;
  const bat = (x, y, dx, dy) => { line(x, y, x + dx * 0.35, y + dy * 0.35, '#8a5426', 1); line(x + dx * 0.35, y + dy * 0.35, x + dx, y + dy, '#e8b45c', 2); r(x + dx, y + dy, 2, 2, '#ffe0a0'); };
  const glove = role === 'field' || role === 'catcher' ? 'glove' : null;
  switch (pose) {
    case 'wind1': break;
    case 'wind2': arm(L, ay, -3, 2, 'glove'); arm(R, ay, 4, -5); break;
    case 'throw': if (face === 'side') { arm(L, ay, -3, 4, 'glove'); arm(R - 2, ay, 9, 1); } else { arm(L, ay, -2, 5, 'glove'); arm(R, ay, 5, 5); } break;
    case 'catch': if (face === 'side') { arm(L + 1, ay, 4, 5); arm(R - 2, ay, 8, 0, 'glove'); } else { arm(L, ay, -5, -3, 'glove'); arm(R, ay, 1, 4); } break;
    case 'crouch': arm(L, ay, -2, 3); arm(R, ay, 3, 1, 'glove'); break;
    case 'cheer0': case 'cheer1': break;
    case 'bat': bat(cx + 1, ay + 1, -10, -15); break;
    case 'swing1': bat(cx - 1, ay + 3, -15, 1); break;
    case 'swing2': break;
    case 'swing3': bat(cx + 2, ay + 1, -5, -15); break;
    case 'bunt': break;
    default: if (run >= 0) { const w = run < 2 ? 1 : -1; if (face === 'side') { arm(cx - 3, ay + 1, 5 * w, 4, glove); } else { arm(L, ay, -1, 4 - w, glove); arm(R, ay, 1, 4 + w); } }
    else if (face === 'side') arm(cx - 2, ay + 1, 2, 5, glove); else { arm(L, ay, 0, 5, glove); arm(R, ay, 0, 5); }
  }

  // 頭
  e(hx, hy, rx, ry, k.base);
  if (face === 'front') faceFront(hx, hy); else if (face === 'side') faceSide(hx, hy);
  else { e(hx, hy + 1, rx - 2, ry - 2, k.base); r(hx - rx, hy - 1, 3, 5, k.mask); r(hx + rx - 2, hy - 1, 3, 5, k.mask); r(hx - 3, hy + ry - 1, 7, 1, k.shade); }
  cap(hx, hy, face);

  // 手前に出る腕とバット
  if (pose === 'wind1') { // 大きく振りかぶる
    for (const x of [cx - rx - 2, cx + rx - 1]) { line(x, hy + 5, x, hy - 4, SL, 3); r(x + (x < cx ? 1 : -1), hy - 7, 3, 3, SL); }
    line(cx - rx + 1, hy - 8, cx - 3, hy - ry - 4, SL, 2); line(cx + rx - 2, hy - 8, cx + 2, hy - ry - 4, SL, 2);
    r(cx + 1, hy - ry - 6, 3, 3, paw); e(cx - 1, hy - ry - 5, 3, 3, '#a4582a'); r(cx - 2, hy - ry - 7, 2, 1, '#d08a4a');
  }
  if (/cheer/.test(pose)) { const u = pose === 'cheer1' ? -10 : -7; arm(L - 1, ay, -4, u); arm(R + 1, ay, 4, u); }
  if (pose === 'bat') { arm(cx - 4, ay + 1, 5, -1); }
  if (pose === 'swing1') arm(cx - 2, ay + 2, 1, 1);
  if (pose === 'swing2') { bat(cx + 7, ay + 3, 15, 1); arm(cx - 1, ay + 1, 6, 2); }
  if (pose === 'swing3') arm(cx - 1, ay + 1, 3, -2);
  if (pose === 'bunt') { bat(cx + 6, ay + 3, 9, -5); arm(cx - 1, ay + 1, 6, 2); }
  p.outline();
  return p.c;

  function faceFront(x, y) {
    r(x - rx, y - 3, 3, 6, k.mask); r(x + rx - 2, y - 3, 3, 6, k.mask); // 耳
    r(x - 3, y - 2, 7, 1, k.shade); r(x - 1, y - 1, 3, 1, k.shade); if (look.wrinkle) { r(x - 5, y - 1, 2, 1, k.shade); r(x + 4, y - 1, 2, 1, k.shade); }
    e(x, y + 3, 4, 3, k.mask); // つぶれた鼻まわり
    eye(x - 6, y); eye(x + 4, y);
    r(x - 1, y + 1, 3, 2, k.dark); r(x - 1, y + 1, 1, 1, '#8a8090'); // 鼻
    r(x, y + 3, 1, 1, k.dark); mouth(x, y + 4);
    acc(x, y, 0);
  }
  function faceSide(x, y) {
    r(x - 5, y - 3, 4, 6, k.mask); r(x - 6, y - 2, 1, 4, k.mask);
    r(x + 1, y - 2, 4, 1, k.shade); if (look.wrinkle) r(x - 1, y + 2, 2, 1, k.shade);
    e(x + rx - 2, y + 3, 3, 2, k.mask); r(x + rx - 1, y, 2, 2, k.dark); r(x + rx - 1, y, 1, 1, '#8a8090');
    eye(x + 2, y); mouth(x + rx - 3, y + 4); acc(x, y, 1);
  }
  function eye(x, y) {
    if (pose === 'sad') { r(x, y + 1, 3, 1, k.dark); r(x + 1, y + 3, 1, 2, '#7ad0ff'); return; }
    if (/cheer/.test(pose)) { r(x, y + 1, 1, 1, INK); r(x + 1, y, 1, 1, INK); r(x + 2, y + 1, 1, 1, INK); return; }
    r(x, y, 3, 3, '#ffffff'); r(x + 1, y, 2, 3, INK); r(x + 1, y, 1, 1, '#ffffff');
    if (look.eyes === 'sleepy') r(x, y, 3, 1, k.shade);
    if (look.eyes === 'angry') r(x, y - 1, 3, 1, k.dark);
    if (look.eyes === 'wide') { r(x, y - 1, 3, 1, '#ffffff'); }
    if (look.eyes === 'sparkle') r(x + 2, y + 2, 1, 1, '#9fe0ff');
  }
  function mouth(x, y) {
    if (/cheer/.test(pose)) { r(x - 1, y, 3, 2, '#7a1f2a'); r(x, y + 1, 1, 1, '#ff8fa0'); return; }
    if (look.mouth === 'tongue') { r(x, y, 2, 2, '#ff7f96'); } else if (look.mouth === 'fang') r(x - 1, y, 1, 1, '#ffffff'); else r(x - 1, y, 3, 1, k.dark);
  }
  function acc(x, y, side) {
    const a = look.acc; if (role === 'ump') return;
    const both = (dx, dy, w, h, c) => { if (!side) r(x - dx - w + 1, y + dy, w, h, c); r(side ? x + dx - 2 : x + dx, y + dy, w, h, c); };
    if (a === 'glasses' || a === 'detective') { both(3, -1, 5, 1, '#d23a3a'); both(3, 3, 5, 1, '#d23a3a'); }
    if (a === 'shades' || a === 'ninja') both(3, 0, 5, 3, a === 'ninja' ? INK : '#101820');
    if (a === 'eyepatch') r(x + (side ? 1 : 3), y - 1, 5, 4, INK);
    if (a === 'scar') r(x + (side ? 3 : -5), y + 3, 1, 3, '#b0303a');
    if (a === 'bandaid') r(x + (side ? 0 : 4), y + 4, 3, 2, '#ffe0b8');
    if (a === 'mustache') r(x + (side ? 3 : -4), y + 4, side ? 5 : 9, 1, '#ffffff');
    if (a === 'robot') both(4, 0, 3, 2, '#ff3040');
    if (a === 'pacifier') { r(x + (side ? 6 : -1), y + 4, 3, 3, '#6ad0ff'); }
  }
  function cap(x, y, f) {
    const C = role === 'ump' ? '#20242e' : uni.cap, B = role === 'ump' ? '#3a4050' : uni.brim, top = y - ry;
    if (role === 'run' || role === 'bat') { // ヘルメット
      e(x, top + 3, rx - 1, 4, C); r(x - rx + 2, top + 3, rx * 2 - 3, 1, B); r(x - 3, top, 3, 1, mix(C, '#ffffff', 0.5)); if (f === 'side') { r(x + rx - 3, top + 4, 5, 1, B); r(x - 5, y - 2, 4, 4, C); } else if (f === 'front') r(x - 4, top + 4, 9, 1, B);
    } else {
      e(x, top + 2, rx - 2, 3, C); r(x - rx + 3, top + 3, rx * 2 - 5, 1, C); r(x - 2, top, 3, 1, mix(C, '#ffffff', 0.35)); r(x, top - 1, 1, 1, B);
      if (f === 'front') { r(x - 5, top + 4, 11, 1, B); r(x - 1, top + 1, 3, 2, B); } else if (f === 'side') { r(x + 2, top + 4, rx, 1, B); } else r(x - 2, top + 4, 5, 1, B);
    }
    if (role === 'catcher' && f !== 'back') { line(x - 5, y, x + 5, y, '#707888'); line(x, y - 1, x, y + 5, '#707888'); }
    if (role === 'ump' && f === 'front') r(x - 5, y + 4, 11, 1, '#606878');
    hat(x, top, look.acc);
  }
  function hat(x, t, a) {
    if (a === 'crown' || a === 'tiara') { const c = a === 'crown' ? '#ffd23c' : '#ffe6f4'; r(x - 4, t - 2, 9, 3, c); r(x - 4, t - 4, 1, 2, c); r(x, t - 5, 1, 3, c); r(x + 4, t - 4, 1, 2, c); r(x, t - 2, 1, 1, '#e03050'); }
    if (a === 'horns') { r(x - 6, t - 2, 2, 4, '#e03a4a'); r(x + 5, t - 2, 2, 4, '#e03a4a'); }
    if (a === 'halo') { r(x - 4, t - 4, 9, 1, '#fff08a'); r(x - 5, t - 5, 1, 1, '#fff08a'); r(x + 5, t - 5, 1, 1, '#fff08a'); r(x - 4, t - 6, 9, 1, '#fff08a'); }
    if (a === 'antenna') { r(x, t - 5, 1, 5, '#9ad0b0'); r(x - 1, t - 7, 3, 3, '#5aff9a'); }
    if (a === 'robot') { r(x - 1, t - 4, 1, 4, '#a0a8b8'); r(x - 2, t - 6, 3, 2, '#ff4050'); }
    if (a === 'topknot') { r(x - 2, t - 3, 4, 3, '#1a1418'); r(x - 5, t - 4, 5, 2, '#1a1418'); }
    if (a === 'wizard') { r(x - 6, t + 1, 13, 1, '#5a3fc0'); r(x - 3, t - 3, 7, 4, '#5a3fc0'); r(x - 1, t - 7, 4, 4, '#5a3fc0'); r(x + 1, t - 9, 2, 2, '#5a3fc0'); r(x - 1, t - 2, 2, 2, '#ffe060'); }
    if (a === 'chef') { r(x - 4, t - 1, 9, 2, '#ffffff'); r(x - 6, t - 5, 13, 4, '#ffffff'); r(x - 4, t - 6, 9, 1, '#ffffff'); }
    if (a === 'ribbon') { r(x - 6, t, 4, 4, '#ff5fa8'); r(x - 1, t, 4, 4, '#ff5fa8'); r(x - 2, t + 1, 1, 2, '#c02a70'); }
    if (a === 'moon') { r(x + 3, t - 4, 3, 5, '#ffe060'); r(x + 2, t - 5, 3, 1, '#ffe060'); r(x + 2, t + 1, 3, 1, '#ffe060'); }
    if (a === 'detective') { r(x - 5, t - 1, 11, 3, '#a87a48'); r(x - 8, t + 2, 17, 1, '#7a5228'); }
    if (a === 'headband') r(x - 6, t + 4, 13, 1, '#ff4050');
  }
}

export function mix(a, b, t) {
  const p = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), x = p(a), y = p(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

const cache = new Map();
export function sprite(player, uni, face, pose, role = 'field') {
  const key = `${player.id}|${uni.jersey}${uni.cap}${uni.style}|${face}|${pose}|${role}`;
  let c = cache.get(key);
  if (!c) { if (cache.size > 2600) cache.clear(); cache.set(key, (c = drawPug(player.look, uni, face, pose, role))); }
  return c;
}
export const UMP = { id: 'ump', look: { coat: 'fawn', body: 'normal', eyes: 'round', mouth: 'flat', acc: 'none', wrinkle: 1 } };
export const UMP_UNI = { jersey: '#2c3444', sleeve: '#2c3444', cap: '#20242e', brim: '#3a4050', pants: '#7a7f8c', ink: '#e8ecf4', style: 'plain' };
export const MASCOT = { id: 'mascot', look: { coat: 'white', body: 'big', eyes: 'sparkle', mouth: 'tongue', acc: 'ribbon', wrinkle: 1 } };
export const MANAGER = { id: 'manager', look: { coat: 'silver', body: 'chubby', eyes: 'sleepy', mouth: 'frown', acc: 'mustache', wrinkle: 2 } };

// ───── 大きい顔（図鑑・カード用 64x64） ─────
export function portrait(player, uni, mood = 'normal', dim = false) {
  const key = `P${player.id}|${uni.jersey}${uni.cap}|${mood}|${dim}`; if (cache.has(key)) return cache.get(key);
  const p = pen(64), { r, e, line } = p, l = player.look, k = dim ? { base: '#3c4058', light: '#3c4058', shade: '#3c4058', mask: '#3c4058', dark: '#3c4058' } : COAT[l.coat];
  const C = dim ? '#3c4058' : uni.cap, B = dim ? '#3c4058' : uni.brim, w = l.body === 'big' ? 2 : l.body === 'chubby' ? 3 : l.body === 'slim' ? -2 : 0;
  // 体
  e(32, 66, 20 + w, 14, dim ? '#3c4058' : uni.jersey);
  if (!dim) { if (uni.style === 'raglan') { e(13 - w, 66, 6, 12, uni.sleeve); e(51 + w, 66, 6, 12, uni.sleeve); } if (uni.style === 'pin') for (let x = 16; x < 50; x += 4) r(x, 54, 1, 10, mix(uni.jersey, uni.ink, 0.3)); r(31, 54, 2, 10, mix(uni.jersey, '#000000', 0.18)); r(20, 57, 7, 5, uni.ink); r(22, 58, 3, 3, uni.jersey); }
  // 耳・頭
  const hy = 32; e(32, hy, 22 + w, 19, k.base); e(32, hy + 9, 18 + w, 12, k.base);
  const er = l.ear ? 11 : 13;
  e(12 - w, hy - 3, 5, er, k.mask); e(52 + w, hy - 3, 5, er, k.mask); if (!dim) { e(11 - w, hy - 4, 2, er - 4, k.dark); e(53 + w, hy - 4, 2, er - 4, k.dark); }
  if (!dim) {
    e(32, hy + 6, 21 + w, 10, k.light); e(32, hy + 3, 21 + w, 9, k.base);
    // しわ
    line(25, hy - 6, 32, hy - 9, k.shade, 2); line(32, hy - 9, 39, hy - 6, k.shade, 2); line(28, hy - 3, 32, hy - 5, k.shade); line(32, hy - 5, 36, hy - 3, k.shade);
    if (l.wrinkle > 0) { line(16, hy - 6, 22, hy - 8, k.shade); line(48, hy - 6, 42, hy - 8, k.shade); }
    if (l.wrinkle > 1) { line(17, hy + 12, 22, hy + 16, k.shade, 2); line(46, hy + 12, 41, hy + 16, k.shade, 2); }
    // マズル
    e(32, hy + 9, 13, 9, k.mask); e(27, hy + 11, 7, 6, mix(k.mask, k.base, 0.16)); e(37, hy + 11, 7, 6, mix(k.mask, k.base, 0.16));
    for (const s of [-1, 1]) { const x = 32 + s * 12; drawEye(x, hy + 1, s); }
    e(32, hy + 4, 5, 3, k.dark); r(28, hy + 2, 3, 1, '#a89cae'); r(29, hy + 5, 2, 1, INK); r(34, hy + 5, 2, 1, INK); // つぶれ鼻
    line(32, hy + 7, 32, hy + 11, k.dark); bigMouth(); bigAcc();
  }
  // 帽子
  e(32, hy - 14, 18 + w, 9, C); r(14 - w, hy - 12, 37 + w * 2, 4, C); if (!dim) { r(22, hy - 21, 8, 2, mix(C, '#ffffff', 0.35)); r(31, hy - 24, 3, 2, B); r(28, hy - 18, 9, 7, B); r(30, hy - 16, 5, 3, C); }
  e(32, hy - 8, 21 + w, 2.4, B); if (!dim) r(14, hy - 6, 37, 1, mix(B, '#000000', 0.3));
  if (!dim) bigHat();
  p.outline(dim ? '#23263a' : INK);
  cache.set(key, p.c); return p.c;

  function drawEye(x, y, s) {
    if (mood === 'happy') { line(x - 5, y + 2, x, y - 3, INK, 2); line(x, y - 3, x + 4, y + 2, INK, 2); return; }
    if (mood === 'sad') { line(x - 4, y + 1, x + 4, y + 1, INK, 2); r(x, y + 4, 2, 5, '#7ad0ff'); return; }
    const big = l.eyes === 'wide' ? 1 : 0;
    e(x, y, 6 + big, 6 + big, '#ffffff'); e(x - s, y, 4 + big, 5 + big, '#3a2018'); e(x - s, y, 3, 4, INK); r(x - s - 3, y - 4, 3, 3, '#ffffff'); r(x - s + 1, y + 2, 2, 1, '#c8a890');
    if (l.eyes === 'sleepy') { e(x, y - 4, 7, 3, k.shade); r(x - 6, y - 1, 13, 1, k.dark); }
    if (l.eyes === 'angry') line(x - 7 * s, y - 4, x + 6 * s, y - 8, k.dark, 2);
    if (l.eyes === 'sparkle') { r(x - s + 1, y + 1, 2, 2, '#ffd0f0'); r(x + 5 * s, y - 6, 1, 3, k.dark); }
  }
  function bigMouth() {
    const y = hy + 12;
    if (mood === 'happy') { e(32, y + 3, 7, 4, '#7a1f2a'); e(32, y + 5, 4, 2, '#ff8fa0'); return; }
    line(32, y, 26, y + 3, k.dark); line(32, y, 38, y + 3, k.dark);
    if (l.mouth === 'tongue') { e(32, y + 4, 3, 4, '#ff7f96'); r(32, y + 2, 1, 4, '#d85a74'); }
    if (l.mouth === 'fang') { r(27, y + 1, 2, 3, '#ffffff'); r(36, y + 1, 2, 3, '#ffffff'); }
    if (l.mouth === 'smile') { line(26, y + 3, 23, y, k.dark); line(38, y + 3, 41, y, k.dark); }
    if (l.mouth === 'frown') { r(26, y + 4, 13, 1, k.dark); }
  }
  function bigAcc() {
    const a = l.acc, y = hy + 1;
    if (a === 'glasses' || a === 'detective') for (const x of [20, 44]) { const c = a === 'glasses' ? '#d23a3a' : '#c8a040'; r(x - 8, y - 7, 17, 2, c); r(x - 8, y + 6, 17, 2, c); r(x - 8, y - 7, 2, 15, c); r(x + 7, y - 7, 2, 15, c); }
    if (a === 'shades') { r(10, y - 5, 20, 11, '#101820'); r(34, y - 5, 20, 11, '#101820'); r(28, y - 4, 8, 2, '#101820'); r(13, y - 3, 6, 2, '#5a7a98'); r(37, y - 3, 6, 2, '#5a7a98'); }
    if (a === 'scar') { line(14, y + 9, 20, y + 16, '#b0303a', 2); line(14, y + 14, 19, y + 11, '#b0303a'); }
    if (a === 'bandaid') { r(42, y + 11, 9, 5, '#ffe0b8'); r(45, y + 11, 3, 5, '#e8b890'); }
    if (a === 'mustache') { e(25, y + 9, 7, 2, '#f4f0ea'); e(39, y + 9, 7, 2, '#f4f0ea'); }
    if (a === 'eyepatch') { e(44, y, 8, 7, INK); line(37, y - 5, 12, y - 10, INK, 2); }
    if (a === 'ninja') { r(9, y - 10, 47, 5, '#2a2a3a'); r(13, y + 9, 39, 13, '#2a2a3a'); }
    if (a === 'robot') { for (const x of [20, 44]) { e(x, y, 7, 6, '#28303c'); r(x - 4, y - 1, 9, 3, '#ff3040'); } }
    if (a === 'pacifier') { e(32, y + 14, 6, 4, '#6ad0ff'); e(32, y + 14, 2, 2, '#ffffff'); }
    if (a === 'scarf') { r(14, 51, 37, 7, '#e04858'); r(40, 56, 7, 8, '#e04858'); r(14, 54, 37, 1, '#ffffff'); }
  }
  function bigHat() {
    const a = l.acc, t = hy - 20;
    if (a === 'crown' || a === 'tiara') { const c = a === 'crown' ? '#ffd23c' : '#ffe6f4'; r(20, t - 3, 25, 7, c); for (const x of [20, 31, 42]) r(x, t - 8, 3, 5, c); r(31, t - 1, 3, 3, '#e03050'); r(23, t - 1, 2, 2, '#40a0ff'); r(40, t - 1, 2, 2, '#40a0ff'); }
    if (a === 'horns') { for (const s of [-1, 1]) { line(32 + s * 13, t + 4, 32 + s * 17, t - 5, '#e03a4a', 4); } }
    if (a === 'halo') { e(32, t - 6, 14, 3, '#fff08a'); p.g.clearRect(24, t - 6, 17, 1); }
    if (a === 'antenna' || a === 'robot') { r(31, t - 6, 2, 9, '#a0a8b8'); e(32, t - 7, 3, 3, a === 'robot' ? '#ff4050' : '#5aff9a'); }
    if (a === 'topknot') { e(32, t, 7, 4, '#1a1418'); r(20, t - 5, 13, 5, '#1a1418'); }
    if (a === 'wizard') { for (let i = 0; i < 12; i++) r(32 - 12 + i, t + 3 - i, 25 - i * 2, 1, '#5a3fc0'); r(13, t + 4, 39, 3, '#5a3fc0'); r(30, t - 2, 4, 4, '#ffe060'); }
    if (a === 'chef') { r(20, t - 1, 25, 6, '#ffffff'); e(24, t - 5, 7, 5, '#ffffff'); e(40, t - 5, 7, 5, '#ffffff'); e(32, t - 6, 7, 5, '#f4f4fa'); }
    if (a === 'ribbon') { e(15, t + 4, 6, 5, '#ff5fa8'); e(26, t + 4, 6, 5, '#ff5fa8'); r(19, t + 2, 4, 5, '#c02a70'); }
    if (a === 'moon') { e(47, t, 6, 6, '#ffe060'); e(50, t - 2, 5, 5, uni.cap); }
    if (a === 'detective') { e(32, t + 3, 17, 7, '#a87a48'); r(10, t + 9, 45, 3, '#7a5228'); }
    if (a === 'headband') { r(12, t + 10, 41, 4, '#ff4050'); }
  }
}

// ───── 球団ロゴ 11x11 ─────
const MARKS = {
  bone: ['...........', '.XX.....XX.', 'XXXX...XXXX', 'XXXX...XXXX', '.XXXXXXXXX.', '..XXXXXXX..', '.XXXXXXXXX.', 'XXXX...XXXX', 'XXXX...XXXX', '.XX.....XX.', '...........'],
  star: ['.....X.....', '.....X.....', '....XXX....', '....XXX....', 'XXXXXXXXXXX', '.XXXXXXXXX.', '..XXXXXXX..', '..XXXXXXX..', '..XXX.XXX..', '.XXX...XXX.', '.X.......X.'],
  flame: ['.....X.....', '....XX.....', '....XXX..X.', '..X.XXXX.X.', '.XX.XXXXXX.', '.XXXXXXXXXX', 'XXXXXX.XXXX', 'XXXXX..XXXX', 'XXXX....XXX', '.XXX....XX.', '..XXX..XX..'],
  claw: ['X...X...X..', 'XX..XX..XX.', 'XX..XX..XX.', '.XX..XX..XX', '.XX..XX..XX', '.XX..XX..XX', '.XX..XX..XX', '..XX..XX.XX', '..XX..XX.X.', '...X...X...', '...........'],
  tail: ['...XXXXX...', '..XXXXXXX..', '.XXX...XXX.', 'XXX.....XX.', 'XX..XXX.XX.', 'XX.XX.X.XX.', 'XX.XX..XXX.', 'XX.XXXXXX..', 'XXX.XXX....', '.XXXXX..XX.', '..XXXXXXX..'],
  wing: ['XX.........', 'XXXX.......', '.XXXXX....X', '.XXXXXX..XX', '..XXXXXXXXX', '..XXXXXXXX.', '...XXXXXXX.', '....XXXXX..', '.....XXXXX.', '......X.XXX', '.........X.'],
  anchor: ['....XXX....', '....X.X....', '....XXX....', '.....X.....', '..XXXXXXX..', '.....X.....', 'X....X....X', 'XX...X...XX', 'XXX..X..XXX', '.XXXXXXXXX.', '...XXXXX...'],
  orange: ['......XX...', '.....XXXX..', '...XXXXX...', '.XXXX.XXXX.', 'XX.XX.XX.XX', 'XXX.X.X.XXX', 'X....X....X', 'XXX.X.X.XXX', 'XX.XX.XX.XX', '.XXXX.XXXX.', '...XXXXX...'],
  fish: ['...........', '....XXX....', '..XXXXXXX.X', '.XXXXXXXXXX', 'XX.XX.XXXXX', 'XXXX.XX.XX.', 'XXXXX.XXXXX', '.XXXXXXXXXX', '..XXXXXXX.X', '....XXX....', '...........'],
  shell: ['...XXXXX...', '..XX.X.XX..', '.XX.XX.XXX.', 'XX.XX.XX.XX', 'XX.XX.XX.XX', 'XX.X..XX.XX', '.X.XX.X.XX.', '.XX.X.X.X..', '..XXXXXXX..', '...XXXXX...', '..XXXXXXX..'],
  fist: ['...........', '.XX.XX.XX..', 'XXXXXXXXXX.', 'XXXXXXXXXXX', 'XX.XX.XX.XX', 'XXXXXXXXXXX', 'XXXXXXXXXXX', '.XXX....XXX', '.XXXXXXXXX.', '..XXXXXXX..', '..XXXXXXX..'],
  mane: ['.X.XXXXX.X.', 'XXXXXXXXXXX', '.XX.....XX.', 'XX.......XX', 'XX.X...X.XX', 'XX.......XX', 'XX..XXX..XX', '.XX..X..XX.', 'XXX.X.X.XXX', '.XXXXXXXXX.', '..X.XXX.X..'],
};
export function emblem(team, size = 1) {
  const key = 'E' + team.id; let c = cache.get(key);
  if (!c) {
    const p = pen(19); p.e(9, 9, 9, 9, team.color); p.e(9, 9, 8, 8, team.sub); p.e(9, 9, 7, 7, team.color);
    MARKS[team.mark].forEach((row, y) => [...row].forEach((ch, x) => ch === 'X' && p.r(x + 4, y + 4, 1, 1, team.sub)));
    c = p.c; cache.set(key, c);
  }
  return c;
}

/** 観客の小さなパグ（向き f: 0 座り 1 立ち） */
export function crowdPug(g, x, y, coat, shirt, up) {
  const k = COAT[coat]; const r = (a, b, w, h, c) => { g.fillStyle = c; g.fillRect(x + a, y + b - up * 3, w, h); };
  r(1, 7, 8, 5, shirt); r(1, 1, 8, 7, k.base); r(0, 2, 2, 4, k.mask); r(8, 2, 2, 4, k.mask); r(3, 5, 4, 3, k.mask); r(2, 3, 2, 2, '#ffffff'); r(6, 3, 2, 2, '#ffffff'); r(3, 3, 1, 2, INK); r(6, 3, 1, 2, INK); r(4, 5, 2, 1, k.dark);
  if (up) { r(-1, 1, 2, 4, k.base); r(9, 1, 2, 4, k.base); r(4, 7, 2, 1, '#ff7f96'); }
}
