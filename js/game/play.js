// インプレーの処理：守備・送球・走塁・アウト判定
import { clamp, dist } from '../core/util.js';
import { BASE, BASES, BASE_Y, HOME_POS, pathPoint, isFair, angleOf, wallR } from './field.js';
import { stepBall, predict } from './physics.js';

const REACH = 1.0, DIVE = 2.7, CATCH_Z = 2.5;
const fSpeed = p => 5.95 + p.run * 0.018 + p.field * 0.006;
export const rSpeed = p => 6.35 + p.run * 0.0205;
const throwSpeed = p => 22.5 + p.arm * 0.14;
// 遠投は山なりになるぶん遅い
const throwTime = (p, d) => d / throwSpeed(p) + 0.1 + Math.max(0, d - 42) * 0.008;
const COVER = { 1: [2, 0, 3], 2: [3, 5], 3: [4, 5, 0], 4: [1, 0] };

export class LivePlay {
  /**
   * kind: 'hit' | 'steal'
   * fielders: 守備番号順 9 人  runners: [{p, base, stealing, pos}]  batter: 打者
   */
  constructor({ rng, kind, ball, fielders, runners, batter, outs, humanField, humanRun, autoThrow = true, margin = 0.2, emit, bunt = false }) {
    Object.assign(this, { rng, kind, ball, outsBefore: outs, humanField, humanRun, autoThrow, margin, emit, bunt });
    this.t = 0; this.outs = []; this.errors = 0; this.done = false; this.result = null; this.runs = [];
    this.foulState = kind === 'steal' ? 'fair' : null; // null=未確定
    this.caught = false; this.touched = false; this.flight = null; this.idle = 0; this.think = 0; this.relays = 0;
    this.f = fielders.map((p, i) => ({ i, p, x: HOME_POS[i][0], y: HOME_POS[i][1], tx: HOME_POS[i][0], ty: HOME_POS[i][1], v: fSpeed(p), stun: 0, react: 0.56 - p.field * 0.0036, act: 'idle', actT: 0, moving: false }));
    if (kind === 'hit') this.f[0].react += 0.25; // 投げ終わりの体勢
    this.r = runners.map(r => ({ p: r.p, ref: r.ref, start: r.base, pos: r.pos ?? r.base + 0.09, goal: r.base, steal: !!r.stealing, wait: 0, v: rSpeed(r.p), noise: rng.gauss(0.17), out: false, scored: false, retouch: false }));
    if (batter) this.r.push({ p: batter.p, ref: batter.ref, start: 0, pos: 0, goal: 1, isBatter: true, wait: batter.p.bats === 'L' ? 0.24 : 0.36, v: rSpeed(batter.p), noise: rng.gauss(0.17), out: false, scored: false });
    this.r.sort((a, b) => b.start - a.start);
    for (const r of this.r) if (r.steal) r.goal = r.start + 1;
    this.holder = null; this.ready = 0; this.want = 0; this.plan = null; this.cover = {};
    if (kind === 'steal') { this.give(this.f[1], 0.62 - fielders[1].arm * 0.0012); ball.z = 1; this.assign(null); }
    else this.replan();
  }

  get outsNow() { return this.outsBefore + this.outs.length; }
  get live() { return this.r.filter(r => !r.out && !r.scored); }

  // ───── 守備の割り当て ─────
  replan() {
    const path = predict(this.ball); this.path = path; this.pathT = this.t;
    let best = null, bt = 1e9, spot = null;
    for (const f of this.f) {
      const wait = Math.max(f.stun, this.touched ? 0.1 : f.react - this.t);
      for (const s of path) {
        if (s.z > (f.i === 0 && !this.touched ? 1.9 : CATCH_Z)) continue;
        const d = Math.max(0, dist(f.x, f.y, s.x, s.y) - REACH * 0.8);
        // スタンドの中までは追えない
        if (d / f.v + Math.max(0, wait) <= s.t) {
          const score = s.t - (f.i >= 6 && s.air ? 0.35 : 0) + (f.i === 1 && !this.bunt ? 0.25 : 0);
          if (score < bt) { bt = score; best = f; spot = s; }
          break;
        }
      }
    }
    if (!best) {
      const e = path[path.length - 1];
      best = this.f.reduce((a, b) => (dist(b.x, b.y, e.x, e.y) / b.v < dist(a.x, a.y, e.x, e.y) / a.v ? b : a));
      spot = { ...e, t: Math.max(e.t, dist(best.x, best.y, e.x, e.y) / best.v), air: false };
    }
    this.plan = { f: best, x: spot.x, y: spot.y, at: this.t + spot.t, air: !!spot.air && !this.touched && !this.ball.landed, over: path.over };
    this.assign(best);
  }

  assign(chaser) {
    const used = new Set(chaser ? [chaser] : []);
    this.cover = {};
    const left = this.ball.x < 0;
    for (const b of [1, 4, 2, 3]) {
      const pref = b === 2 ? (left ? [3, 5] : [5, 3]) : COVER[b];
      const f = pref.map(i => this.f[i]).find(q => !used.has(q));
      if (f) { used.add(f); this.cover[b] = f; f.tx = BASES[b][0]; f.ty = BASES[b][1] + (b === 4 ? 0.3 : 0); f.role = 'cover'; }
    }
    if (chaser) { chaser.tx = this.plan.x; chaser.ty = this.plan.y; chaser.role = 'chase'; }
    const bx = this.plan ? this.plan.x : 0, by = this.plan ? this.plan.y : 0;
    for (const f of this.f) {
      if (used.has(f)) continue;
      f.role = 'help';
      if (f.i >= 6) { // 外野はカバーに回る
        const near = dist(f.x, f.y, bx, by) < 55 && by > 45;
        const k = near ? 1.1 : 0.4;
        f.tx = near ? bx * k : f.x + (bx - f.x) * k * 0.5; f.ty = near ? by * k : f.y + (Math.max(by, 45) - f.y) * 0.3;
        const w = wallR(angleOf(f.tx, f.ty)) - 2, r = Math.hypot(f.tx, f.ty);
        if (r > w) { f.tx *= w / r; f.ty *= w / r; }
      } else if (by > 55) { f.tx = bx * 0.55; f.ty = by * 0.6; } // 中継
      else { f.tx = f.x; f.ty = f.y; }
    }
  }

  give(f, delay) {
    this.holder = f; this.ready = this.t + delay; this.flight = null; this.ball.vx = this.ball.vy = this.ball.vz = 0; this.idle = 0;
    f.tx = f.x; f.ty = f.y; this.runTo = 0;
  }

  setAct(f, a, d = 0.35) { f.act = a; f.actT = d; }

  // ───── 進行 ─────
  step(dt) {
    if (this.done) return;
    this.t += dt;
    this.stepBallState(dt);
    if (this.done) return;
    for (const f of this.f) this.moveFielder(f, dt);
    if (!this.holder && !this.flight && !this.ball.over) { this.tryCatch(); if (this.done) return; }
    if (this.holder) { const b = this.ball; b.x = this.holder.x; b.y = this.holder.y; b.z = 1.1; }
    if ((this.think -= dt) <= 0) { this.think = 0.1; this.thinkRunners(); }
    for (const r of this.r) this.moveRunner(r, dt);
    this.checkOuts();
    if (this.done) return;
    if (this.holder && this.t >= this.ready) this.holderAct();
    this.checkEnd(dt);
  }

  stepBallState(dt) {
    const b = this.ball;
    if (this.holder) return;
    if (this.flight) {
      const fl = this.flight; fl.u += dt / fl.dur;
      const u = Math.min(1, fl.u);
      b.x = fl.x0 + (fl.x1 - fl.x0) * u; b.y = fl.y0 + (fl.y1 - fl.y0) * u; b.z = 1.5 + fl.h * 4 * u * (1 - u);
      if (fl.u >= 1) {
        this.flight = null;
        const rcv = this.cover[fl.base];
        if (!fl.wild && rcv && dist(rcv.x, rcv.y, b.x, b.y) < 1.8 && rcv.stun <= 0) {
          this.setAct(rcv, 'catch'); this.emit({ t: 'catch', soft: true }); this.give(rcv, 0.52 - rcv.p.field * 0.0014);
        } else { // 逸れた・誰もいない
          const s = 1 / fl.dur, k = fl.wild ? 0.35 : 0.2;
          b.vx = (fl.x1 - fl.x0) * s * k; b.vy = (fl.y1 - fl.y0) * s * k; b.vz = 0; b.landed = true; b.rolling = false;
          this.replan();
        }
      }
      return;
    }
    const wasAir = !b.landed;
    const ev = stepBall(b, dt);
    if (ev === 'over') {
      if (b.over === 'foul') return this.finish('foul');
      if (b.over === 'hr') { this.hr = true; this.foulState = 'fair'; this.emit({ t: 'homerun', dist: Math.round(this.path ? carry(b) : 110) }); for (const r of this.live) { r.goal = 4; r.v = 12.5; r.retouch = false; } return; }
      this.ruleDouble = true; this.foulState = 'fair'; this.emit({ t: 'msg', text: 'エンタイトルツーベース' });
      for (const r of this.live) { r.goal = Math.min(4, r.start + 2); r.v = 10; }
      return;
    }
    if (ev === 'wall') { this.emit({ t: 'wall' }); this.replan(); }
    if (ev === 'bounce' && wasAir) this.emit({ t: 'land' });
    if (this.foulState === null && b.landed) {
      const past = b.y >= BASE_Y;
      if (wasAir && past) this.foulState = isFair(b.x, b.y) ? 'fair' : 'foul';
      else if (past) this.foulState = isFair(b.x, b.y) ? 'fair' : 'foul';
      else if (Math.abs(b.x) > b.y + 2.5) this.foulState = 'foul';
      else if (b.rolling && Math.hypot(b.vx, b.vy) < 0.1) this.foulState = isFair(b.x, b.y) ? 'fair' : 'foul';
      if (this.foulState === 'foul') return this.finish('foul');
    }
  }

  moveFielder(f, dt) {
    if (f.actT > 0 && (f.actT -= dt) <= 0) f.act = 'idle';
    f.moving = false;
    if (f.stun > 0) { f.stun -= dt; return; }
    if (this.kind === 'hit' && !this.touched && this.t < f.react) return;
    if (this.hr && this.t > 1 && f.role === 'chase') { f.act = 'sad'; f.actT = 1; }
    const d = dist(f.x, f.y, f.tx, f.ty);
    if (f === this.holder && !this.runTo) return;
    if (d > 0.08) {
      const s = Math.min(d, f.v * dt); f.x += ((f.tx - f.x) / d) * s; f.y += ((f.ty - f.y) / d) * s;
      f.moving = true; f.dx = f.tx - f.x; f.dy = f.ty - f.y;
    }
  }

  tryCatch() {
    const b = this.ball, chaser = this.plan && this.plan.f;
    if (b.z > CATCH_Z) return;
    for (const f of this.f) {
      if (f.stun > 0 || (this.kind === 'hit' && !this.touched && this.t < f.react * 0.8)) continue;
      const d = dist(f.x, f.y, b.x, b.y), sp = Math.hypot(b.vx, b.vy);
      if (d < REACH) {
        if (f !== chaser && !b.landed && dist(chaser.x, chaser.y, b.x, b.y) < 2.5) continue;
        return this.field(f, sp, false);
      }
      if (f === chaser && d < DIVE && b.z < 1.7 && sp > 5 && !f.dived) {
        const nx = b.x + b.vx * 0.08, ny = b.y + b.vy * 0.08;
        if (dist(f.x, f.y, nx, ny) > d - 0.05) { // 通り過ぎる寸前
          f.dived = true; this.setAct(f, 'dive', 0.9); this.emit({ t: 'dive' });
          if (this.rng.chance(0.28 + f.p.field * 0.0045)) { f.x += (b.x - f.x) * 0.7; f.y += (b.y - f.y) * 0.7; return this.field(f, sp, true); }
          f.stun = 0.9; this.replan(); return;
        }
      }
    }
  }

  field(f, sp, dive) {
    const b = this.ball, fly = !b.landed && !this.touched && this.kind === 'hit';
    const fair = isFair(b.x, b.y);
    if (!fly && this.foulState === null) {
      this.foulState = fair ? 'fair' : 'foul';
      if (!fair) return this.finish('foul');
    }
    const pErr = this.touched ? 0.004 : fly ? 0.016 - f.p.field * 0.00014 : 0.05 - f.p.field * 0.00045 + Math.max(0, sp - 24) * 0.004;
    if (!dive && this.rng.chance(pErr)) { // エラー
      if (fly && !fair) { b.landed = true; return this.finish('foul'); }
      if (fly) this.foulState = 'fair';
      this.errors++; this.errBy = f.p; this.touched = true; b.landed = true; b.rolling = false;
      const a = this.rng.range(0, 6.28), v = 2 + sp * 0.12;
      b.vx = Math.cos(a) * v; b.vy = Math.sin(a) * v; b.vz = 2.5; b.z = Math.max(b.z, 0.3);
      f.stun = 0.7; this.setAct(f, 'oops', 0.9); this.emit({ t: 'error', p: f.p });
      return this.replan();
    }
    this.touched = true;
    if (!dive) this.setAct(f, 'catch', 0.3);
    this.emit({ t: 'catch', fly, dive, p: f.p });
    this.give(f, (f.i >= 6 ? 0.75 : 0.62) - f.p.field * 0.0016 + (dive ? 0.65 : 0));
    if (dive) f.stun = 0.5;
    if (fly) {
      this.caught = true; b.landed = true; this.foulState = 'fair';
      const bat = this.r.find(r => r.isBatter);
      this.addOut(bat, 'fly', f, 0);
      if (this.done) return;
      for (const r of this.live) if (r.pos > r.start + 0.001) r.retouch = true;
      this.think = 0;
    }
  }

  // ───── 走者 ─────
  /** 封殺の対象かどうか */
  forced(r) {
    if (this.kind !== 'hit' || this.caught || r.out || r.scored || r.pos >= r.start + 1) return false;
    if (r.isBatter) return true;
    for (let b = 0; b < r.start; b++) { const q = this.r.find(x => x.start === b); if (!q || q.out) return false; }
    return true;
  }

  /** ボールがその塁へ届くまでの見込み時間 */
  ballEta(base) {
    const [bx, by] = BASES[base], b = this.ball;
    if (this.holder) { const h = this.holder; return Math.max(0, this.ready - this.t) + throwTime(h.p, dist(h.x, h.y, bx, by)); }
    if (this.flight) {
      const fl = this.flight, rest = (1 - fl.u) * fl.dur;
      return fl.base === base ? rest : rest + 0.4 + dist(fl.x1, fl.y1, bx, by) / 32;
    }
    if (!this.plan) return 9;
    const p = this.plan;
    return Math.max(0, p.at - this.t) + 0.5 + throwTime(p.f.p, dist(p.x, p.y, bx, by)) + (dist(p.x, p.y, b.x, b.y) > 60 ? 0.2 : 0);
  }

  thinkRunners() {
    if (this.hr || this.ruleDouble) return;
    let cap = 4; // 前の走者を追い越さない
    for (const r of this.r) {
      if (r.out || r.scored) continue;
      let goal = this.decide(r);
      if (goal !== 4 || cap !== 4) goal = Math.min(goal, cap);
      r.goal = goal;
      cap = Math.ceil(goal - 1e-6) - 1;
      if (goal === 4) cap = 3 + (r.pos > 3.5 ? 1 : 0);
    }
    // 後ろの走者が詰まったら前の走者を押し出す（進塁打の強制）
    const live = this.live;
    if (this.kind === 'hit' && !this.ball.landed && !this.touched) return;
    for (let i = live.length - 1; i > 0; i--) if (this.forced(live[i]) && live[i - 1].goal < live[i].start + 2 && live[i - 1].start === live[i].start + 1) live[i - 1].goal = Math.max(live[i - 1].goal, live[i - 1].start + 1);
  }

  decide(r) {
    if (r.retouch) return r.start;
    const cur = Math.floor(r.pos + 0.02), going = r.goal > r.pos + 0.02;
    if (r.over != null) {
      if (Math.abs(r.pos - r.over) < 0.01) { r.hold = r.overBack; r.over = null; }
      else return r.over;
    }
    if (this.kind === 'hit' && !this.ball.landed && !this.caught && !this.touched) {
      const p = this.plan;
      if (r.isBatter) return 1;
      if (this.outsBefore < 2 && p.air) {
        const deep = Math.hypot(p.x, p.y);
        if ((r.start === 3 && deep > 55) || (r.start === 2 && deep > 88)) return r.start;
        return r.start + (deep > 45 ? 0.3 : 0.12);
      }
      if (this.outsBefore < 2 && r.start === 3 && Math.hypot(p.x, p.y) > 55) return 3; // 落ちてからでも生還できる
      if (this.outsBefore < 2 && !p.air && p.at - this.t > 0.2 && !p.over) return r.start + 0.4;
      return Math.max(r.start + 1, cur);
    }
    if (this.forced(r)) return Math.max(r.start + 1, this.further(r, r.start + 1));
    if (r.steal && this.kind === 'steal') return r.start + 1;
    if (r.hold) return cur;
    if (going && r.pos - cur > 0.02) { // 塁間：行くか戻るか
      const n = Math.ceil(r.pos - 1e-6), rt = ((n - r.pos) * BASE) / r.v;
      const backBlocked = this.live.some(q => q !== r && q.start < r.start && q.pos > cur - 0.6 && q.goal >= cur);
      if (!backBlocked && !(r.flips > 1) && rt + r.noise * 0.5 > this.ballEta(n) + 0.12 && r.pos - cur < 0.6 && !(r.isBatter && n === 1)) { r.flips = (r.flips || 0) + 1; return cur; }
      return this.further(r, n);
    }
    if (r.pos - cur > 0.02 && r.goal <= cur) { // 帰塁中
      const rt = ((cur + 1 - r.pos) * BASE) / r.v;
      if (!(r.flips > 1) && rt + 0.35 < this.ballEta(cur + 1)) return cur + 1;
      return cur;
    }
    return this.further(r, cur);
  }

  /** base まで行ったあと、さらに次を狙えるか */
  further(r, base) {
    if (base >= 4) return 4;
    if (r.hold) return base;
    if (base - r.pos > 0.4) return base;
    const rt = ((base + 1 - r.pos) * BASE) / r.v;
    // 内野ゴロで無理に走らない
    const p = this.plan;
    const shallow = this.kind === 'hit' && !this.caught && p && Math.hypot(p.x, p.y) < 45 && !this.errors;
    const need = this.margin + r.noise + (shallow && base > 0 ? 0.35 : 0) + (base === 3 && this.outsNow === 2 ? -0.35 : 0) + (base === 2 && this.outsNow !== 1 ? 0.12 : 0);
    return rt + need < this.ballEta(base + 1) ? base + 1 : base;
  }

  command(type, arg) {
    if (type === 'throw') { this.want = arg; return; }
    if (this.hr || this.ruleDouble) return;
    if (type === 'advance') {
      for (const r of this.live) { if (r.retouch) continue; r.hold = false; r.overBack = false; const g = Math.floor(r.pos + 0.02) + 1; r.over = clamp(r.goal >= g && r.pos - Math.floor(r.pos) > 0.5 ? Math.ceil(r.goal) + 1 : Math.max(g, r.start + 1), 0, 4); }
    } else if (type === 'back') {
      for (const r of this.live) if (!this.forced(r)) { r.over = Math.floor(r.pos + 0.02); r.overBack = true; r.hold = true; }
    }
    // 追い越し防止
    let cap = 4;
    for (const r of this.live) { if (r.over != null) r.over = Math.min(r.over, cap); const g = r.over ?? r.goal; cap = g >= 4 ? 3 : Math.ceil(g) - 1; if (cap < 1) cap = 1; }
    this.think = 0;
  }

  moveRunner(r, dt) {
    if (r.out || r.scored) return;
    if (r.wait > 0) { r.wait -= dt; return; }
    const ahead = this.r.filter(q => !q.out && !q.scored && q.start > r.start).reduce((m, q) => Math.min(m, q.pos), 9);
    if (r.retouch && r.pos <= r.start + 0.004) { r.retouch = false; r.pos = r.start; }
    const d = r.goal - r.pos;
    r.moving = Math.abs(d) > 0.003; r.dir = Math.sign(d);
    if (!r.moving) { r.pos = r.goal; if (r.pos < 4) return; }
    const s = Math.min(Math.abs(d), (r.v * dt) / BASE), old = r.pos;
    r.pos = Math.min(r.pos + Math.sign(d) * s, Math.max(old, ahead - 0.04));
    if (r.pos >= 3.999) {
      r.scored = true; r.pos = 4; this.runs.push({ r, t: this.t, forced: r.start === 3 }); this.emit({ t: 'run', p: r.p });
    }
  }

  // ───── アウト判定 ─────
  addOut(r, how, f, base) {
    if (!r || r.out) return;
    r.out = true; r.outAt = [...pathPoint(r.pos)]; r.outT = this.t;
    this.outs.push({ r, how, f, base });
    this.emit({ t: 'out', how, base, p: r.p, by: f && f.p, n: this.outsNow });
    if (this.outsNow >= 3) {
      // 3 つ目が封殺・飛球・打者走者なら得点は無効
      const batter1 = r.isBatter && r.pos < 1;
      if (how === 'force' || how === 'fly' || batter1) { this.voided = this.runs.length; this.runs = []; }
      this.finish('inplay');
    }
  }

  checkOuts() {
    const h = this.holder; if (!h || this.hr || this.ruleDouble) return;
    for (const r of this.live) {
      if (r.retouch) {
        const [x, y] = BASES[r.start];
        if (dist(h.x, h.y, x, y) < 1.1) { this.addOut(r, 'appeal', h, r.start); if (this.done) return; continue; }
      } else if (this.forced(r)) {
        const n = r.start + 1, [x, y] = BASES[n];
        if (dist(h.x, h.y, x, y) < 1.1 && r.pos < n - 0.002) { this.addOut(r, 'force', h, n); if (this.done) return; continue; }
      }
      const [px, py] = pathPoint(r.pos), onBase = Math.abs(r.pos - Math.round(r.pos)) < 0.012 && r.pos > 0.5;
      if (!onBase && !r.retouchSafe && dist(h.x, h.y, px, py) < 1.5 && !(r.isBatter && r.pos < 0.05) && h.stun <= 0) {
        if (r.dodge === undefined) r.dodge = this.rng.chance(0.07) ? this.t + 0.8 : 0;
        if (this.t < r.dodge) continue;
        this.setAct(h, 'tag', 0.4); this.addOut(r, 'tag', h, Math.ceil(r.pos)); if (this.done) return;
      }
    }
  }

  // ───── 送球判断 ─────
  options() {
    const h = this.holder, out = [];
    for (const r of this.live) {
      let base = r.retouch ? r.start : Math.ceil(r.pos - 0.012);
      if (!r.retouch && !this.forced(r)) {
        if (!r.moving && Math.abs(r.pos - Math.round(r.pos)) < 0.12) continue; // 塁上
        if (r.goal <= Math.floor(r.pos)) base = Math.floor(r.pos);
      }
      if (this.forced(r)) base = r.start + 1;
      if (base < 1) continue;
      const rt = (Math.abs(base - r.pos) * BASE) / r.v + Math.max(0, r.wait);
      const [bx, by] = BASES[base], c = this.cover[base], dh = dist(h.x, h.y, bx, by);
      const run = Math.max(0, dh - 1) / h.v;
      let eta = run, carry = true;
      if (c && c !== h) {
        const fl = throwTime(h.p, dh), wait = Math.max(0, dist(c.x, c.y, bx, by) - 1.2) / c.v + Math.max(0, c.stun);
        const te = Math.max(fl, wait);
        if (te < run - 0.1 || dh > 7) { eta = te; carry = false; }
      } else if (dh > 14) continue;
      const m = rt - eta - (this.forced(r) || r.retouch ? 0 : 0.08);
      out.push({ r, base, m, carry });
    }
    return out;
  }

  holderAct() {
    const h = this.holder;
    if (h.stun > 0 || this.hr || this.ruleDouble) return;
    if (this.want) { // プレイヤー指定
      const b = this.want, [x, y] = BASES[b]; this.want = 0; this.manual = true;
      if (dist(h.x, h.y, x, y) < 6 || this.cover[b] === h) this.carry(b); else { this.runTo = 0; this.throwTo(b); }
      return;
    }
    if (this.humanField && !this.autoThrow && this.t < this.ready + 1.6 && !this.runTo) return;
    if (this.runTo) {
      const [x, y] = BASES[this.runTo];
      if (dist(h.x, h.y, x, y) < 0.4) this.runTo = 0; else if (!(this.recheck = (this.recheck || 0) + 1) || this.recheck % 12) return;
    }
    const opts = this.options().filter(o => o.m > 0.02);
    if (opts.length) {
      const two = this.outsNow >= 2;
      const val = o => (two ? o.m + (o.carry ? 0.5 : 0) : Math.min(o.m, 0.5) + o.base * 0.55 + (o.base === 4 ? 0.6 : 0));
      const o = opts.reduce((a, b) => (val(b) > val(a) ? b : a));
      if (o.carry) this.carry(o.base); else this.throwTo(o.base);
      return;
    }
    this.runTo = 0;
    // アウトは取れない：深い位置なら内野へ返す
    const deep = Math.hypot(h.x, h.y) > 46;
    if (deep) {
      const lead = this.live[0];
      let b = lead ? clamp(Math.ceil(lead.pos + 0.3), 2, 4) : 2;
      if (lead && lead.pos < 1.6) b = 2;
      this.throwTo(b);
    } else if (this.live.some(r => r.moving) && this.relays < 4) {
      const lead = this.live.find(r => r.moving), b = clamp(Math.ceil(lead.goal), 1, 4);
      const c = this.cover[b]; if (c && c !== h && dist(h.x, h.y, ...BASES[b]) > 5) { this.relays++; this.throwTo(b); }
    }
  }

  carry(base) { this.runTo = base; [this.holder.tx, this.holder.ty] = BASES[base]; }

  throwTo(base) {
    const h = this.holder, [bx, by] = BASES[base], c = this.cover[base];
    if (!c || c === h) return this.carry(base);
    const d = dist(h.x, h.y, bx, by); if (d < 0.8) return;
    const dur = throwTime(h.p, d);
    const eta = Math.max(0, dist(c.x, c.y, bx, by) - 1.2) / c.v + Math.max(0, c.stun);
    if (eta > dur) { c.tx = bx; c.ty = by; return; } // ベースに入るのを待つ
    const wild = this.rng.chance((0.022 - h.p.field * 0.00019) * clamp(d / 30, 0.3, 1.8));
    this.setAct(h, 'throw', 0.35); h.dx = bx - h.x; h.dy = by - h.y;
    let x1 = bx, y1 = by;
    if (wild) { const l = d + 5; x1 = h.x + ((bx - h.x) / d) * l + 1.8; y1 = h.y + ((by - h.y) / d) * l + 1.8; this.errors++; this.errBy = h.p; this.emit({ t: 'error', p: h.p, wild: true }); }
    this.flight = { x0: h.x, y0: h.y, x1, y1, u: 0, dur, base, h: 0.3 + d * 0.035, wild };
    this.holder = null; this.runTo = 0; this.emit({ t: 'throw' });
  }

  // ───── 終了 ─────
  checkEnd(dt) {
    if (this.done) return;
    if (this.hr || this.ruleDouble) {
      if (!this.live.some(r => r.moving || r.goal - r.pos > 0.01) && this.t > 1.2) this.finish(this.hr ? 'hr' : 'grdouble');
      return;
    }
    const settled = this.live.every(r => !r.retouch && Math.abs(r.pos - Math.round(r.pos)) < 0.13 && !(r.pos < 0.5) && Math.abs(r.goal - r.pos) < 0.02 && r.over == null);
    if (this.holder && settled) {
      this.idle += dt; const near = Math.hypot(this.holder.x, this.holder.y) < 48;
      if (this.idle > (near ? 0.4 : 1.6)) this.finish('inplay');
    } else this.idle = 0;
    if (this.t > 24) this.finish('inplay');
  }

  finish(type) { this.done = true; this.result = type; }
}

/** 柵越え時点の速度から推定飛距離を出す */
function carry(b) {
  let { x, y, z, vx, vy, vz } = b;
  while (z > 0) { x += vx * 0.02; y += vy * 0.02; vz -= 0.196; z += vz * 0.02; }
  return Math.hypot(x, y);
}
