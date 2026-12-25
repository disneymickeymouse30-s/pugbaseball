import { clamp } from '../core/util.js';
// 座標系：本塁が原点。x は一塁側が正、y はセンター方向が正。単位はメートル。
export const BASE = 27.43;
const D = BASE / Math.SQRT2;
export const BASES = [[0, 0], [D, D], [0, 2 * D], [-D, D], [0, 0]];
export const BASE_Y = D;
export const MOUND = [0, 18.44];
export const FENCE_H = 2.8;
const FOUL_GAP = 16;

/** 本塁から見て角度 th（センター=0, 右が正, rad）の方向にある壁までの距離 */
export function wallR(th) {
  const a = Math.abs(th), q = Math.PI / 4;
  if (a <= q) return 96 + 22 * Math.cos(2 * a);
  return Math.min(96, FOUL_GAP / Math.sin(clamp(a - q, 0.001, Math.PI / 2)));
}
export const angleOf = (x, y) => Math.atan2(x, y);
export const isFair = (x, y) => Math.abs(x) <= y + 0.05;

export const POS = ['投', '捕', '一', '二', '三', '遊', '左', '中', '右'];
export const POS_NAME = ['ピッチャー', 'キャッチャー', 'ファースト', 'セカンド', 'サード', 'ショート', 'レフト', 'センター', 'ライト'];
export const HOME_POS = [[0, 17.6], [0, -3.4], [16.5, 25], [10.5, 36], [-17, 24.5], [-10.5, 36.5], [-37, 71], [0, 84], [37, 71]];

/** 塁間の位置 p（0=本塁, 1=一塁 … 4=本塁）を座標にする */
export function pathPoint(p) {
  p = clamp(p, 0, 4);
  const i = Math.min(3, Math.floor(p)), f = p - i, a = BASES[i], b = BASES[i + 1];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
}
