import { clamp } from '../core/util.js';
import { makeBall } from './physics.js';
export const SWING_LAG = 0.08; // ボタンを押してからバットが出るまで

/** 当たる時間幅（片側・秒）。ease は難易度とアシストによる倍率 */
export function hitWindow(batter, pitch, kind, ease = 1) {
  const base = 0.066 + batter.meet * 0.0005;
  const off = Math.max(0, Math.abs(pitch.x) - 1) + Math.max(0, Math.abs(pitch.y) - 1);
  return base * { normal: 1, power: 0.72, bunt: 1.7 }[kind] * ease * (1 - pitch.stuff * 0.45) * clamp(1 - off * 0.5, 0.2, 1);
}

/**
 * err: 早い(-)/遅い(+) 秒。戻り値 null=空振り / {ball, q, foul:'tip'|undefined, ...}
 */
export function contact(rng, batter, pitch, kind, err, ease = 1) {
  const w = hitWindow(batter, pitch, kind, ease), e = err / w;
  if (Math.abs(e) > 1) return null;
  const side = batter.bats === 'L' ? 1 : -1; // 引っ張り方向（右打者はレフト=負）
  if (kind === 'bunt') {
    if (rng.chance(0.1 + Math.abs(e) * 0.25)) return { q: 0, tip: true };
    const spray = rng.gauss(0.42) - side * e * 0.3;
    return { q: 0.3, spray, launch: -20, ball: makeBall(0, 0.5, 0.7, rng.range(7.5, 11), rng.range(-25, 5), spray) };
  }
  const q = clamp(1 - Math.abs(e) ** 1.9 - Math.abs(rng.gauss(0.13)), 0, 1);
  if (q < 0.16 && rng.chance(0.6)) return { q, tip: true };
  const power = kind === 'power';
  const maxEv = 36.4 + batter.power * 0.11 + (power ? 3.6 : 0) + (ease > 1.1 ? 1 : 0);
  const ev = maxEv * (0.5 + 0.5 * q ** 0.75) * rng.range(0.93, 1.02);
  const spread = 7 + 25 * (1 - q);
  const mean = (power ? 21 : 12.5) + pitch.y * 4 + (pitch.type === 'fork' ? -5 : 0);
  const launch = clamp(mean + rng.gauss(spread), -35, 78);
  const spray = -side * e * 0.92 + rng.gauss(0.13) + pitch.x * 0.05;
  return { q, launch, ev, spray, ball: makeBall(0, 0.6, 0.9, ev, launch, spray) };
}

export function classify(launch) {
  return launch < 9 ? 'ゴロ' : launch < 21 ? 'ライナー' : 'フライ';
}
