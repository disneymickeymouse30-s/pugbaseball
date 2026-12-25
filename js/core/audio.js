// 8bit 音源。矩形波 2・三角波 1・ノイズ 1 のファミコン風構成を WebAudio で合成する。曲はすべてオリジナル。
let ctx, master, bgmGain, seGain, noiseBuf, waves = {}, timer, song = null, songName = null, vol = { bgm: 0.6, se: 0.8 };

const SONGS = {
  // MML: o=オクターブ l=既定音長 < >=オクターブ下げ/上げ r=休符 数字=音長
  title: { bpm: 152, loop: true, tr: [
    ['p25', 0.16, 'o5l8 e4ce g4gr a gfe d2 f4df a4ar b agf e2 e4ce g4>c4< b ag+a >c4<a4 g4ec dfed c4c4c2 a4fa >c4c4< b>c<ag e2 f4df a4g4 f+aga b2'],
    ['p50', 0.09, 'o4l8 [g>c<g>c<]2 [a>d<a>d<]2 [a>d<a>d<]2 [g>c<g>c<]2 [g>c<g>c<]2 [a>c<a>c<]2 [b>d<b>d<]2 [g>c<g>c<]2 [a>f<a>f<]2 [g>e<g>e<]2 [a>f<a>f<]2 [b>d<b>d<]2'],
    ['tri', 0.28, 'o3l4 cgcg d a d a dada cgcg cgce fcfc gdg<b> cgc<g> fcfc cgcg dada gdg<g>'],
    ['drum', 0.1, 'l8 xhshxhsh']] },
  game: { bpm: 138, loop: true, tr: [
    ['p25', 0.1, 'o5l8 c4<g>c e4c4 d4<a>d f4r4 e4ce g4e4 f edc d2 e4ce a4g4 f4df b4a4 g4ec d<b>c<a g4 b4 >c2'],
    ['p50', 0.055, 'o4l8 r e r e r e r e r f r f r f r f r g r g r g r g r f r f r f r f r a r a r a r a r a r a r f r f r e r e r f r f r e r e r e r e'],
    ['tri', 0.22, 'o3l8 c r g r c r g r d r a r d r a r c r g r c r g r g r d r <g r b r> a r e r a r e r d r a r g r d r c r g r f r g r c r <g r> c4 r4'],
    ['drum', 0.05, 'l8 x h h h s h h h']] },
  chance: { bpm: 164, loop: true, tr: [
    ['p25', 0.13, 'o5l8 aaar >c<ar4 aaag a4r4 >dddc <a4g4 a gfg a4r4 aaar >c<ar4 >eedc d4r4 fedc <a4>c4< d4r8d d4r4'],
    ['p50', 0.07, 'o4l8 dada dada dada dada fafa fafa dada dada dada dada cgcg cgcg fafa gbgb dada d4r4'],
    ['tri', 0.26, 'o3l8 ddrd ddrd ddrd ddrd ffrf ccrc ddrd ddrd ddrd ddrd ccrc ccrc ffrf ggrg ddrd d4r4'],
    ['drum', 0.09, 'l8 xhshxxsh']] },
  menu: { bpm: 112, loop: true, tr: [
    ['p50', 0.1, 'o5l8 g4ec a4f4 g4e4 d2 f4d<b>g4f4 e4c4 e2 a4fc >c4<a4 g4ec e4g4 f4ed <b4>d4 c2r2'],
    ['p25', 0.05, 'o4l8 cegecfaf cege<b>dgd <b>dgdgdgd cegegege cfafafaf cegegege <b>dfdgdfd cegec4r4'],
    ['tri', 0.22, 'o3l4 crfr crgr grdr crgr frcr crgr grdr c2r2']] },
  start: { bpm: 170, tr: [['p25', 0.18, 'o4l8 ggg>c4.<g8>c e4c8e8 g2 a16g16f16e16 g4 r8 >c1'], ['p50', 0.11, 'o4l8 eeeg4.eg >c4<g8>c8 e2 f16e16d16c16 e4 r8 g1'], ['tri', 0.28, 'o3l8 cccc4.cc c4c8c8 c2 g4 g4 r8 c1'], ['drum', 0.12, 'l8 sssx4.sx x4s4 x4s16s16s16s16 x4s4 x1']] },
  homerun: { bpm: 184, tr: [['p25', 0.2, 'o5l16 c e g >c8< g >c e8 r8 d8 d8 e8 f8 e4 r8 <l8 g>c e g4. e g >c2'], ['p50', 0.12, 'o4l16 g>c e g8 e g >c8 r8 <b8 b8>c8 d8 c4 r8 l8 <e g>c e4. c e g2'], ['tri', 0.28, 'o3l8 c c g c c4 g g g g c4 r8 c c g c4. g g c2'], ['drum', 0.12, 'l8 xsxsxsxsxsxsxxssxxssxxx2']] },
  win: { bpm: 144, tr: [['p25', 0.19, 'o5l8 c4c16c16c16r16 c4<g+4 a+4 >c4.<a+8 >c2. r4 c4d4 e4.f8 g4e4 f4 e4 d4.e8 c1'], ['p50', 0.12, 'o4l8 g4g16g16g16r16 g4d+4 f4 g4.f8 g2. r4 e4g4 g4.a8 >c4<g4 a4 g4 f4.g8 e1'], ['tri', 0.28, 'o3l4 cccg+ a+ c.<a+8> c2. r4 c<b a.a8 g g f g g.g8 c1'], ['drum', 0.1, 'l8 xhshxhshxhshxhshxhshxhshxhshxhshxhshxhshx1']] },
  lose: { bpm: 100, tr: [['p50', 0.13, 'o4l8 g4 f+4 f4 e2 d8 c8 <b4 >c2'], ['tri', 0.24, 'o3l4 c < b a+ a2 g g c2']] },
};
const NOTE = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };

function parse(mml) {
  const s = mml.replace(/\[([^\]]*)\](\d+)/g, (_, b, n) => b.repeat(+n)).replace(/\s/g, ''), out = []; let o = 4, l = 8, i = 0;
  const num = () => { let n = ''; while (/\d/.test(s[i])) n += s[i++]; return n ? +n : 0; };
  while (i < s.length) {
    const c = s[i++];
    if (c === 'o') o = num(); else if (c === 'l') l = num(); else if (c === '<') o--; else if (c === '>') o++;
    else { let n = NOTE[c]; if (s[i] === '+') { n++; i++; } else if (s[i] === '-') { n--; i++; } let d = 16 / (num() || l); if (s[i] === '.') { d *= 1.5; i++; } out.push([c === 'r' ? null : 'xsh'.includes(c) ? c : 12 * (o + 1) + n, d]); }
  }
  return out;
}

export function unlock() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC(); master = ctx.createDynamicsCompressor(); master.connect(ctx.destination);
    bgmGain = ctx.createGain(); seGain = ctx.createGain(); bgmGain.connect(master); seGain.connect(master); volume(vol);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noiseBuf.getChannelData(0); let v = 0;
    for (let i = 0; i < d.length; i++) { if (i % 3 === 0) v = Math.random() * 2 - 1; d[i] = v; }
    for (const [k, duty] of [['p25', 0.25], ['p50', 0.5]]) { const n = 24, re = new Float32Array(n), im = new Float32Array(n); for (let i = 1; i < n; i++) { re[i] = Math.sin(2 * Math.PI * i * duty) / (i * Math.PI); im[i] = (1 - Math.cos(2 * Math.PI * i * duty)) / (i * Math.PI); } waves[k] = ctx.createPeriodicWave(re, im); }
    timer = setInterval(schedule, 60);
    const n = songName; songName = null; if (n) bgm(n);
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
}
export function volume(v) { vol = { ...vol, ...v }; if (ctx) { bgmGain.gain.value = vol.bgm; seGain.gain.value = vol.se; } }
export function suspend(on) { if (ctx) (on ? ctx.suspend() : ctx.resume()).catch(() => {}); }

export function bgm(name) {
  if (songName === name) return; songName = name; song = null;
  if (!ctx) return;
  if (bgmBus) { const b = bgmBus; b.gain.setTargetAtTime(0, ctx.currentTime, 0.04); setTimeout(() => b.disconnect(), 400); }
  if (!name || !SONGS[name]) return;
  bgmBus = ctx.createGain(); bgmBus.connect(bgmGain);
  const d = SONGS[name], t = ctx.currentTime + 0.08;
  song = { sec: 60 / d.bpm / 4, loop: d.loop, tr: d.tr.map(([w, v, m]) => ({ w, v, n: parse(m), i: 0, t })) };
  schedule();
}
let bgmBus;
/** ジングルは鳴り終わると then の曲へ */
export function jingle(name, then = null) { if (songName === name) songName = null; bgm(name); if (song) song.then = then; }

function schedule() {
  if (!song || !ctx || ctx.state !== 'running') return;
  const s = song, lim = ctx.currentTime + 0.25; let active = false;
  for (const tr of s.tr) {
    if (tr.t < ctx.currentTime - 0.5) { const late = ctx.currentTime - tr.t; for (const x of s.tr) x.t += late; }
    while (tr.t < lim) {
      if (tr.i >= tr.n.length) { if (!s.loop) break; tr.i = 0; }
      const [n, d] = tr.n[tr.i++], len = d * s.sec;
      if (n !== null) { if (tr.w === 'drum') drum(n, tr.t, tr.v); else tone(tr.w, n, tr.t, len * 0.88, tr.v, bgmBus); }
      tr.t += len;
    }
    if (tr.w !== 'drum' && (tr.i < tr.n.length || tr.t > ctx.currentTime)) active = true;
  }
  if (!s.loop && !active) { song = null; songName = null; if (s.then) bgm(s.then); }
}
const hz = n => 440 * 2 ** ((n - 69) / 12);
function osc(w) { const o = ctx.createOscillator(); if (w === 'tri') o.type = 'triangle'; else o.setPeriodicWave(waves[w]); return o; }
function tone(w, n, t, len, v, bus) {
  const o = osc(w), g = ctx.createGain(); o.frequency.value = hz(n);
  g.gain.setValueAtTime(v, t); g.gain.setValueAtTime(v, t + len * 0.5); g.gain.linearRampToValueAtTime(w === 'tri' ? v * 0.7 : v * 0.35, t + len); g.gain.linearRampToValueAtTime(0, t + len + 0.012);
  o.connect(g).connect(bus); o.start(t); o.stop(t + len + 0.02);
}
function noise(t, len, v, f0, f1, type = 'lowpass', bus = seGain, q = 1) {
  const s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter(); s.buffer = noiseBuf; s.loop = true; f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + len); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); s.connect(f).connect(g).connect(bus); s.start(t); s.stop(t + len); return g;
}
function drum(k, t, v) { if (k === 'x') sweep('tri', 150, 45, t, 0.11, v * 3.2, bgmBus); else if (k === 's') noise(t, 0.11, v * 1.5, 5200, 1400, 'lowpass', bgmBus); else noise(t, 0.035, v * 0.6, 9000, 7000, 'highpass', bgmBus); }
function sweep(w, a, b, t, len, v, bus = seGain) { const o = osc(w), g = ctx.createGain(); o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + len); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(bus); o.start(t); o.stop(t + len + 0.01); }
function bark(t, p = 1, v = 0.2) { sweep('p25', 420 * p, 640 * p, t, 0.05, v); sweep('p25', 640 * p, 260 * p, t + 0.045, 0.1, v); noise(t, 0.09, v * 0.4, 1800 * p, 700, 'bandpass'); }
function cheer(t, len, v) { const g = noise(t, len, v, 900, 1500, 'bandpass', seGain, 0.6).gain; g.cancelScheduledValues(t); g.setValueAtTime(0.001, t); g.linearRampToValueAtTime(v, t + 0.18); g.setValueAtTime(v, t + len * 0.5); g.linearRampToValueAtTime(0.001, t + len); for (let i = 0; i < len * 7; i++) bark(t + Math.random() * len * 0.85, 0.7 + Math.random() * 0.9, 0.03 + Math.random() * 0.04); }

const FX = {
  tap: t => sweep('p50', 880, 1320, t, 0.05, 0.1),
  ok: t => { sweep('p25', 660, 660, t, 0.07, 0.14); sweep('p25', 990, 990, t + 0.07, 0.13, 0.14); },
  no: t => sweep('p50', 220, 160, t, 0.16, 0.14),
  windup: t => sweep('tri', 200, 330, t, 0.25, 0.07),
  pitch: t => { noise(t, 0.28, 0.16, 700, 3800, 'bandpass'); sweep('p25', 1100, 500, t, 0.22, 0.05); },
  swing: t => noise(t, 0.14, 0.2, 500, 2400, 'bandpass'),
  hit: t => { noise(t, 0.09, 0.55, 7000, 900); sweep('p50', 1500, 420, t, 0.08, 0.3); },
  crack: t => { noise(t, 0.13, 0.75, 9000, 1100); sweep('p25', 2100, 620, t, 0.14, 0.38); sweep('tri', 320, 80, t, 0.16, 0.5); },
  tip: t => { noise(t, 0.05, 0.3, 6000, 2500, 'highpass'); sweep('p50', 1900, 1500, t, 0.05, 0.12); },
  mitt: t => { noise(t, 0.08, 0.5, 1800, 250); sweep('tri', 210, 70, t, 0.09, 0.45); },
  catch: t => { noise(t, 0.05, 0.3, 2000, 400); sweep('tri', 300, 120, t, 0.06, 0.3); },
  throw: t => noise(t, 0.12, 0.12, 900, 2600, 'bandpass'),
  bounce: t => sweep('tri', 180, 90, t, 0.06, 0.2),
  wall: t => { noise(t, 0.16, 0.4, 900, 120); sweep('tri', 120, 50, t, 0.18, 0.4); },
  strike: t => { bark(t, 0.62, 0.17); bark(t + 0.13, 0.55, 0.17); },
  ball: t => sweep('p50', 330, 300, t, 0.1, 0.1),
  out: t => { bark(t, 0.6, 0.2); [523, 392, 262].forEach((f, i) => sweep('p25', f, f, t + 0.12 + i * 0.08, 0.1, 0.13)); },
  safe: t => [523, 659, 784].forEach((f, i) => sweep('p25', f, f, t + i * 0.06, 0.1, 0.13)),
  error: t => { sweep('p50', 500, 180, t, 0.3, 0.13); },
  cheerS: t => cheer(t, 1.1, 0.13), cheer: t => cheer(t, 2.2, 0.22), cheerL: t => cheer(t, 4.5, 0.32),
  trophy: t => [784, 988, 1175, 1568].forEach((f, i) => sweep('p25', f, f, t + i * 0.09, 0.2, 0.14)),
  bark: t => bark(t, 1, 0.2),
  firework: t => { sweep('p50', 300, 1500, t, 0.4, 0.05); noise(t + 0.42, 0.5, 0.25, 3000, 200); },
};
export function se(name) { if (ctx && ctx.state === 'running' && FX[name]) FX[name](ctx.currentTime + 0.001); }
export const _songs = SONGS, _parse = parse;
