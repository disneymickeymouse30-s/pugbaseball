// window / assist: 人間が打つときの当たる幅（アシストなし / あり）  sigma: CPU 打者のタイミング誤差の倍率
// CPU の判断。人間と同じ命令を返すだけで、結果は操作しない。
import { clamp } from '../core/util.js';
import { PITCHES, PITCH_KEYS } from './pitching.js';
import { SWING_LAG } from './batting.js';

export const LEVELS = {
  easy: { name: 'やさしい', window: 0.95, assist: 1.3, sigma: 1.2, eye: 0.75, pitchSpeed: 0.84, sloppy: 0.34, margin: 0.36, bonus: -5 },
  normal: { name: 'ふつう', window: 0.74, assist: 0.9, sigma: 1, eye: 1, pitchSpeed: 0.95, sloppy: 0.17, margin: 0.24, bonus: 0 },
  hard: { name: 'むずかしい', window: 0.62, assist: 0.74, sigma: 0.9, eye: 1.18, pitchSpeed: 1.05, sloppy: 0.07, margin: 0.18, bonus: 6 },
};

export function choosePitch(m, lv) {
  const { rng, balls, strikes } = m, pit = m.def.pitcher.p;
  let type = rng.weighted(PITCH_KEYS.map(k => [k, (k === 'straight' ? 2.4 : 1) * (pit.best === k ? 1.7 : 1) * (strikes === 2 && k === 'fork' ? 1.8 : 1) * (balls === 3 && k !== 'straight' ? 0.4 : 1)]));
  if (type === m.lastType && rng.chance(0.3)) type = rng.pick(PITCH_KEYS);
  let x, y;
  if (rng.chance(lv.sloppy)) { x = rng.gauss(0.35); y = rng.gauss(0.35); } // 失投気味
  else if (strikes === 2 && balls < 2 && rng.chance(0.5)) { x = rng.pick([-1, 1]) * rng.range(1, 1.5); y = type === 'fork' ? -1.5 : rng.range(-1.2, 0.6); }
  else { const k = balls === 3 ? 0.5 : balls > strikes ? 0.7 : 0.9; x = rng.pick([-1, 1]) * rng.range(0.4, 1.25) * k; y = (type === 'fork' ? -1 : rng.pick([-1, 1])) * rng.range(0.2, 1.25) * k; }
  return { type, x, y };
}

/** 投球に対する打者の計画 { at: リリース後の秒数, kind } | null */
export function planSwing(m, lv, pitch) {
  const { rng, balls, strikes, outs } = m, b = m.batter;
  const wantBunt = m.buntSign;
  const eye = clamp((0.45 + b.meet * 0.004) * lv.eye, 0.2, 0.97);
  const px = pitch.x + rng.gauss(0.55 * (1.15 - eye)), py = pitch.y + rng.gauss(0.55 * (1.15 - eye));
  const off = Math.max(Math.abs(px), Math.abs(py)) - 1.1;
  let p = off <= 0 ? 0.64 + strikes * 0.14 - (balls === 3 ? 0.2 : 0) + (Math.max(Math.abs(px), Math.abs(py)) < 0.6 ? 0.1 : 0)
    : clamp(0.27 + strikes * 0.12 - off * 0.62, 0.02, 0.55);
  if (balls === 3 && strikes === 0) p *= 0.25;
  if (wantBunt) return off < 0.5 ? { at: pitch.T - SWING_LAG + rng.gauss(0.03), kind: 'bunt' } : null;
  if (!rng.chance(p)) return null;
  // タイミングの誤差：緩急と球威に惑わされる
  const change = m.lastT ? (pitch.T - m.lastT) : 0;
  const sd = (0.101 - b.meet * 0.00042) * lv.sigma;
  const kind = strikes < 2 && b.power > 55 && rng.chance((b.power - 45) * 0.008 + (balls > strikes ? 0.12 : 0)) ? 'power' : 'normal';
  return { at: pitch.T - SWING_LAG + rng.gauss(sd) - change * 0.13 * rng.next(), kind };
}

/** 投球前の作戦 */
export function offense(m, lv) {
  const { rng, outs } = m, [a, b, c] = m.bases, lead = b ? null : a, diff = m.off.score - m.def.score;
  const res = { steal: false, bunt: false };
  if (lead && !c && lead.p.run > 58 && Math.abs(diff) < 5 && m.balls + m.strikes < 4) res.steal = rng.chance((lead.p.run - 55) * 0.006);
  const pitcherUp = m.off.order[m.off.bat].pos === 0;
  if (outs < 2 && (a || b) && !c && m.strikes < 2) {
    if (m.pitchNo === 0) m.buntWant = rng.chance(pitcherUp ? 0.6 : m.batter.meet < 50 && Math.abs(diff) < 2 && m.inning >= m.innings - 2 ? 0.3 : 0.02);
    res.bunt = m.buntWant;
  }
  return res;
}

/** 継投すべきなら次の投手の番号を返す */
export function relief(m, side) {
  const s = m.sides[side], p = s.pitcher;
  if (!s.pen.length) return -1;
  const late = m.inning >= m.innings && s.score > m.sides[1 - side].score && s.score - m.sides[1 - side].score <= 3;
  const limit = p.starter ? 24 : 12;
  if (p.energy < limit || (p.runs >= 5 && p.energy < 62) || (late && m.innings >= 6 && p.energy < 52 && p.starter)) return late ? s.pen.length - 1 : 0;
  return -1;
}
