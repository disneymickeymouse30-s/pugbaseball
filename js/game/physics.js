import { wallR, angleOf, FENCE_H, isFair } from './field.js';
const G = 9.8, DRAG = 0.0029, ROLL = 3.4;

export function makeBall(x, y, z, speed, launchDeg, sprayRad) {
  const l = (launchDeg * Math.PI) / 180, h = speed * Math.cos(l);
  return { x, y, z, vx: h * Math.sin(sprayRad), vy: h * Math.cos(sprayRad), vz: speed * Math.sin(l), landed: false, rolling: false, land: null, over: null };
}

/**
 * ボールを dt 秒進める。戻り値: null | 'bounce' | 'wall' | 'over'
 * over のとき b.over は 'hr' | 'double'（ワンバウンドで柵越え）| 'foul'（スタンド入りのファウル）
 */
export function stepBall(b, dt) {
  if (b.over) { // スタンドに落ちるまで
    if (b.z > 0) { b.x += b.vx * dt; b.y += b.vy * dt; b.vz -= G * dt; b.z = Math.max(0, b.z + b.vz * dt); }
    return null;
  }
  let ev = null;
  if (b.rolling) {
    const s = Math.hypot(b.vx, b.vy), n = Math.max(0, s - ROLL * dt), k = s ? n / s : 0;
    b.vx *= k; b.vy *= k;
  } else {
    const k = 1 - DRAG * Math.hypot(b.vx, b.vy, b.vz) * dt;
    b.vx *= k; b.vy *= k; b.vz = b.vz * k - G * dt;
    b.z += b.vz * dt;
  }
  b.x += b.vx * dt; b.y += b.vy * dt;
  if (!b.rolling && b.z <= 0) {
    b.z = 0;
    if (!b.landed) { b.landed = true; b.land = [b.x, b.y]; }
    ev = 'bounce';
    // 強く叩きつけるほど勢いが落ちる
    const steep = Math.min(1, -b.vz / (Math.hypot(b.vx, b.vy) + 0.1));
    const keep = 0.9 - 0.4 * steep;
    b.vx *= keep; b.vy *= keep; b.vz = -b.vz * 0.42;
    if (b.vz < 1.1) { b.vz = 0; b.rolling = true; }
  }
  const r = Math.hypot(b.x, b.y), th = angleOf(b.x, b.y), w = wallR(th);
  if (r > w) {
    const fair = Math.abs(th) <= Math.PI / 4;
    if (b.z > (fair ? FENCE_H : 1.4)) {
      b.over = fair ? (b.landed ? 'double' : 'hr') : 'foul';
      return 'over';
    }
    // 壁で跳ね返る（半径方向の速度を反転）
    const nx = b.x / r, ny = b.y / r, vn = b.vx * nx + b.vy * ny;
    b.x = nx * (w - 0.05); b.y = ny * (w - 0.05);
    if (vn > 0) { b.vx -= 1.35 * vn * nx; b.vy -= 1.35 * vn * ny; b.vx *= 0.7; b.vy *= 0.7; }
    ev = 'wall';
  }
  return ev;
}

/** 軌道の先読み。1/30 秒ごとのサンプル */
export function predict(ball, maxT = 9) {
  const b = { ...ball }, out = [], dt = 1 / 60;
  for (let i = 1; i <= maxT * 60; i++) {
    stepBall(b, dt);
    if (i % 2 === 0) out.push({ t: i * dt, x: b.x, y: b.y, z: b.z, air: !b.landed });
    if (b.over || (b.rolling && Math.hypot(b.vx, b.vy) < 0.05)) break;
  }
  if (!out.length) out.push({ t: dt, x: b.x, y: b.y, z: b.z, air: !b.landed });
  out.over = b.over;
  out.landFair = b.land ? isFair(b.land[0], b.land[1]) : null;
  return out;
}
