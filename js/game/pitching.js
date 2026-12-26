import { clamp } from '../core/util.js';
// コースはストライクゾーンを [-1,1] とする座標。x は一塁側（画面右）が正、y は高めが正。
export const PITCHES = {
  straight: { name: 'ストレート', short: '直球', time: 0.74, kmh: 148, bx: 0, by: 0.15, ctrl: 1, cost: 1 },
  curve: { name: 'カーブ', short: 'カーブ', time: 1.08, kmh: 112, bx: -1.5, by: -2.2, ctrl: 1.15, cost: 1 },
  slider: { name: 'スライダー', short: 'スライダー', time: 0.88, kmh: 130, bx: -2.3, by: -0.5, ctrl: 1.1, cost: 1.05 },
  fork: { name: 'フォーク', short: 'フォーク', time: 0.86, kmh: 134, bx: 0, by: -2.6, ctrl: 1.2, cost: 1.2 },
  shoot: { name: 'シュート', short: 'シュート', time: 0.8, kmh: 140, bx: 2, by: -0.4, ctrl: 1.1, cost: 1.05 },
};
export const PITCH_KEYS = Object.keys(PITCHES);
export const inZone = p => Math.abs(p.x) <= 1.1 && Math.abs(p.y) <= 1.1;

/** 打者の体に当たるコースか。体は打席側（右打者なら画面左）の BODY より外 */
export const BODY = 1.9;
export const atBody = (p, bats) => (bats === 'L' ? p.x : -p.x) > BODY && Math.abs(p.y) < 1.7;
const PLUNK = 0.25; // そのコースでも、残りは打者がよける
export const plunks = (rng, p, bats) => atBody(p, bats) && rng.chance(PLUNK);

/** energy: 0-100。40 を切ると球威と制球が落ちる */
export function throwPitch(rng, pitcher, type, aimX, aimY, energy, speedMul = 1) {
  const d = PITCHES[type], tired = clamp((40 - energy) / 40, 0, 1);
  const best = pitcher.best === type ? 1.25 : 1;
  const sd = (0.98 - pitcher.control * 0.0064) * d.ctrl * (1 + tired * 0.7);
  const spd = (0.88 + pitcher.arm * 0.0022) * (1 - tired * 0.08) * speedMul;
  const brk = (0.55 + pitcher.brk * 0.008) * (1 - tired * 0.3) * best;
  const hand = pitcher.throws === 'L' ? -1 : 1;
  return {
    type, aimX, aimY,
    x: clamp(aimX + rng.gauss(sd), -2.4, 2.4), y: clamp(aimY + rng.gauss(sd), -2.2, 2.2),
    T: d.time / spd, kmh: Math.round(d.kmh * (0.9 + pitcher.arm * 0.0018) * (1 - tired * 0.05)),
    bx: d.bx * brk * hand, by: d.by * brk,
    // 打ちにくさ 0..1 程度
    stuff: clamp((pitcher.arm - 50) * 0.004 + (type === 'straight' ? 0.1 : brk * 0.17) - tired * 0.2, 0, 0.5),
  };
}

/** 投球中のコース座標。u=0 でリリース、u=1 で本塁。曲がりは後半に大きく出る */
export function pitchAt(p, u) {
  const c = Math.max(0, u) ** 2.4;
  return { x: (p.x - p.bx) * u + p.bx * c, y: 1.2 * (1 - u) + (p.y - p.by) * u + p.by * c };
}
