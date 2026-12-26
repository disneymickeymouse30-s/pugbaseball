// ホームラン競争と打撃練習。試合クラスの投球・打撃をそのまま使い、守備だけ省く。
import { Match } from './match.js';
import { stepBall } from './physics.js';
import { isFair, HOME_POS } from './field.js';

class DerbyPlay {
  constructor(ball, fielders, emit) { this.ball = ball; this.emit = emit; this.t = 0; this.kind = 'hit'; this.done = false; this.r = []; this.f = fielders.map((p, i) => ({ i, p, x: HOME_POS[i][0], y: HOME_POS[i][1], act: 'idle' })); this.after = 0; }
  step(dt) {
    this.t += dt; const b = this.ball, ev = stepBall(b, dt);
    if (ev === 'over') { this.over = b.over; if (b.over === 'hr') { this.isHr = true; let v = { ...b }; while (v.z > 0) { v.x += v.vx * 0.02; v.y += v.vy * 0.02; v.vz -= 0.196; v.z += v.vz * 0.02; } this.dist = Math.round(Math.hypot(v.x, v.y)); this.emit({ t: 'homerun', dist: this.dist }); } }
    if (ev === 'bounce' && b.land && this.t > 0.05 && !this.over) this.over = isFair(...b.land) ? 'in' : 'foul';
    if (this.over && (this.after += dt) > (this.isHr ? 1.5 : 0.55)) this.done = true;
  }
}

export class Derby extends Match {
  /** seconds=0 で時間無制限の練習 */
  constructor({ batter, seconds = 90, slow = false, ...o }) {
    super({ ...o, human: [true, false], innings: 1 });
    this.derby = true; this.practice = !seconds; this.left = seconds; this.total = seconds; this.count = 0; this.best = 0; this.swings = 0; this.streak = 0; this.maxStreak = 0; this.slow = slow;
    this.batterNow = batter; this.inning = 1; this.sides[0].line = [0];
  }
  get batter() { return this.batterNow || super.batter; }
  startHalf() { this.toReady(0.6); }
  step(dt) {
    if (this.over) return;
    if (this.state !== 'intro' && !this.practice) { this.left = Math.max(0, this.left - dt); if (this.left <= 0 && (this.state === 'ready' || this.state === 'windup' || this.state === 'call')) return this.finish(); }
    super.step(dt);
  }
  finish() { this.over = true; this.state = 'over'; this.winner = 0; this.emit({ t: 'end', winner: 0 }); }
  cpuPitch() {
    const r = this.rng; this.def.pitcher.energy = 100;
    this.startWindup({ type: this.practice || r.chance(0.72) ? 'straight' : r.pick(['curve', 'slider']), x: r.gauss(0.3), y: r.gauss(0.3) });
  }
  release() { super.release(); const p = this.pitch; p.hbp = false; p.x = Math.max(-0.9, Math.min(0.9, p.x)); p.y = Math.max(-0.8, Math.min(0.9, p.y)); p.stuff = 0; if (this.slow) p.T *= 1.18; }
  makePlay(kind, ball) { this.swings++; this.play = new DerbyPlay(ball, this.fielders(), e => this.emit(e)); this.set('live'); }
  applyPlay() {
    const p = this.play;
    if (p.isHr) { this.count++; this.streak++; this.maxStreak = Math.max(this.maxStreak, this.streak); this.best = Math.max(this.best, p.dist); this.emit({ t: 'msg', text: this.streak > 1 ? `${this.streak}連発！ ${p.dist}m` : `ホームラン！ ${p.dist}m` }); }
    else { this.streak = 0; this.emit({ t: 'msg', text: p.over === 'foul' ? 'ファウル' : 'おしい！', small: true }); }
    this.next = 'pitch'; this.set('call', 0.25);
  }
  strikeout() { }
  walk() { }
  afterCall() { this.play = null; this.balls = this.strikes = 0; if (this.swing && !this.swing.hit) this.streak = 0; this.toReady(0.35); }
  foul() { this.emit({ t: 'msg', text: 'ファウルチップ', small: true }); this.streak = 0; this.next = 'pitch'; this.set('call', 0.4); }
}
