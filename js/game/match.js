import { RNG } from '../core/util.js';
import { HOME_POS, POS_NAME, BASES } from './field.js';
import { throwPitch, inZone, plunks, PITCHES } from './pitching.js';
import { contact, hitWindow, classify, SWING_LAG } from './batting.js';
import { LivePlay } from './play.js';
import { LEVELS, choosePitch, planSwing, offense, relief } from './ai.js';

export const newLine = () => ({ g: 0, pa: 0, ab: 0, r: 0, h: 0, d: 0, t: 0, hr: 0, rbi: 0, bb: 0, hbp: 0, k: 0, sb: 0, cs: 0, outs: 0, er: 0, ra: 0, ph: 0, pbb: 0, phb: 0, so: 0, np: 0, w: 0, l: 0, s: 0 });
const WINDUP = 0.95, RELEASE_STEAL = 0.4;

export class Match {
  /**
   * teams: [先攻, 後攻]  human: [bool, bool]
   * team = { id, name, short, uni, order:[{p,pos}×8], bench:[p], pitchers:[p] }
   */
  constructor({ teams, innings = 3, human = [false, false], level = 'normal', assist = false, autoThrow = true, autoPitch = false, seed, maxExtra = 3, tieBreak = false }) {
    this.rng = new RNG(seed); this.innings = innings; this.human = human; this.lv = LEVELS[level]; this.level = level;
    this.assist = assist; this.autoThrow = autoThrow; this.autoPitch = autoPitch; this.maxExtra = maxExtra; this.tieBreak = tieBreak;
    this.events = []; this.box = {}; this.log = [];
    this.sides = teams.map((t, i) => {
      const adj = p => (human[i] || !human[1 - i] ? p : this.scale(p, this.lv.bonus));
      const [sp, ...pen] = t.pitchers.map(adj);
      const side = { i, team: t, order: [...t.order.map(o => ({ p: adj(o.p), pos: o.pos })), { p: sp, pos: 0 }], bench: t.bench.map(adj), pen, used: [], bat: 0, score: 0, line: [], hits: 0, errors: 0, allowed: 0, hitsAllowed: 0 };
      side.pitcher = this.newPitcher(sp, true);
      for (const o of side.order) this.line(o.p, i).g = 1;
      return side;
    });
    this.inning = 1; this.half = 0; this.outs = 0; this.bases = [null, null, null];
    this.balls = 0; this.strikes = 0; this.cand = null;
    this.state = 'intro'; this.timer = 2.2; this.t = 0; this.play = null; this.over = false; this.stateT = 0;
    this.slams = [0, 0]; this.dps = [0, 0]; this.far = 0;
    this.pick = { type: 'straight', x: 0, y: 0 };
    this.emit({ t: 'start' });
  }

  scale(p, d) { if (!d) return p; const q = { ...p }; for (const k of ['meet', 'power', 'run', 'arm', 'field', 'control', 'stamina', 'brk']) q[k] = Math.max(5, Math.min(99, p[k] + d)); return q; }
  newPitcher(p, starter) { return { p, energy: 100, runs: 0, starter }; }
  line(p, side) { const l = (this.box[p.id] = this.box[p.id] || Object.assign(newLine(), { id: p.id, name: p.name, side })); return l; }
  emit(e) { if (e.t === 'homerun' && this.human[this.half]) this.far = Math.max(this.far, e.dist); this.events.push(e); }
  drain() { const e = this.events; this.events = []; return e; }
  get off() { return this.sides[this.half]; }
  get def() { return this.sides[1 - this.half]; }
  get batter() { return this.off.order[this.off.bat].p; }
  get humanBats() { return this.human[this.half]; }
  get humanPitches() { return this.human[1 - this.half] && !this.autoPitch; }
  get humanFields() { return this.human[1 - this.half]; }
  fielders() { const f = []; for (const o of this.def.order) f[o.pos] = o.p; return f; }
  set(state, timer = 0) { this.state = state; this.timer = timer; this.stateT = 0; }

  // ───── 命令 ─────
  command(type, arg) {
    const s = this.state;
    if (type === 'skip') { if (this.play && this.play.hr) this.skipHr = true; else if (s === 'call' || s === 'intro' || s === 'change') this.timer = Math.min(this.timer, 0.15); return; }
    if (this.humanBats) {
      if (type === 'swing' && s === 'flight' && !this.swing && !this.taking) return this.doSwing(arg || 'normal');
      if (type === 'bunt') return this.command('swing', 'bunt');
      if (type === 'take' && (s === 'flight' || s === 'windup') && !this.swing) { this.taking = true; return; }
      if (type === 'steal' && (s === 'ready' || (s === 'windup' && this.stateT < 0.3))) return this.sendRunners();
      if (s === 'live' && (type === 'advance' || type === 'back')) return this.play.command(type);
    }
    if (this.humanFields) {
      if (type === 'throw' && s === 'live') return this.play.command('throw', arg);
      if (this.humanPitches && s === 'ready') {
        if (type === 'type') this.pick.type = arg;
        if (type === 'aim') { this.pick.x = Math.max(-1.6, Math.min(1.6, arg[0])); this.pick.y = Math.max(-1.6, Math.min(1.6, arg[1])); }
        if (type === 'pitch' && this.stateT > 0.25) this.startWindup({ ...this.pick });
      }
    }
  }

  canSteal() { const [a, b, c] = this.bases; return (a && !b) || (b && !c); }
  sendRunners() {
    if (this.stealing || !this.canSteal()) return;
    this.stealing = true; this.emit({ t: 'steal' });
  }

  changePitcher(side, n) {
    const s = this.sides[side], p = s.pen.splice(n, 1)[0]; if (!p) return false;
    const slot = s.order.find(o => o.pos === 0); s.used.push(slot.p); slot.p = p; s.pitcher = this.newPitcher(p, false); this.line(p, side).g = 1;
    this.emit({ t: 'msg', text: `ピッチャー交代 ${p.name}` }); this.lastT = 0; return true;
  }
  pinchHit(side, n) {
    const s = this.sides[side]; if (side !== this.half || this.state !== 'ready' || this.pitchNo) return false;
    const p = s.bench.splice(n, 1)[0]; if (!p) return false;
    const slot = s.order[s.bat]; s.used.push(slot.p); slot.p = p; this.line(p, side).g = 1;
    if (slot.pos === 0) s.needPitcher = true;
    this.emit({ t: 'msg', text: `代打 ${p.name}` }); return true;
  }

  // ───── 進行 ─────
  step(dt) {
    if (this.over) return;
    this.t += dt; this.stateT += dt;
    switch (this.state) {
      case 'intro': if ((this.timer -= dt) <= 0) { this.startHalf(); } break;
      case 'change': if ((this.timer -= dt) <= 0) this.nextHalf(); break;
      case 'ready':
        this.timer -= dt;
        if (this.timer <= 0 && !this.humanPitches) this.cpuPitch();
        break;
      case 'windup':
        if ((this.timer -= dt) <= 0) this.release();
        break;
      case 'flight': this.stepFlight(dt); break;
      case 'live':
        this.play.step(this.skipHr ? dt * 6 : dt);
        if (this.play.done) this.applyPlay();
        break;
      case 'call': if ((this.timer -= dt) <= 0) this.afterCall(); break;
    }
  }

  startHalf() {
    this.outs = 0; this.bases = [null, null, null]; this.off.line[this.inning - 1] = 0;
    if (this.def.needPitcher) { // 代打を出された投手の後
      this.def.needPitcher = false;
      const slot = this.def.order.find(o => o.pos === 0);
      const p = this.def.pen.shift() || this.def.used.find(q => q.pos === 0) || slot.p;
      slot.p = p; this.def.pitcher = this.newPitcher(p, false); this.line(p, this.def.i).g = 1;
    }
    if (this.tieBreak && this.inning > this.innings + this.maxExtra) {
      const s = this.off, prev = s.order[(s.bat + 8) % 9].p; this.bases[1] = this.runner(prev); this.bases[1].free = true;
    }
    this.emit({ t: 'half', inning: this.inning, half: this.half });
    this.nextBatter(true);
  }

  runner(p) { return { p, pit: this.def.pitcher, pitLine: this.line(this.def.pitcher.p, this.def.i) }; }

  nextBatter() {
    this.balls = this.strikes = 0; this.pitchNo = 0; this.lastT = 0; this.buntWant = false;
    if (!this.humanPitches) { const n = relief(this, this.def.i); if (n >= 0) this.changePitcher(this.def.i, n); }
    this.emit({ t: 'batter', p: this.batter });
    this.toReady(0.9);
  }
  toReady(t = 0.65) { this.stealing = false; this.swing = null; this.taking = false; this.play = null; this.pitch = null; this.plunked = null; this.set('ready', t); }

  cpuPitch() { this.startWindup(choosePitch(this, this.human[this.half] ? this.lv : LEVELS.normal)); }

  startWindup(c) {
    this.chosen = c; this.buntSign = false;
    if (!this.humanBats) {
      const o = offense(this, this.lv); this.buntSign = o.bunt; if (o.steal && !o.bunt) this.sendRunners();
    }
    this.set('windup', WINDUP); this.emit({ t: 'windup' });
  }

  release() {
    const c = this.chosen, s = this.def, vsHuman = this.human[this.half] && !this.human[1 - this.half];
    const p = throwPitch(this.rng, s.pitcher.p, c.type, c.x, c.y, s.pitcher.energy, vsHuman ? this.lv.pitchSpeed : 0.97);
    s.pitcher.energy = Math.max(0, s.pitcher.energy - (100 / (34 + s.pitcher.p.stamina * 1.05)) * PITCHES[c.type].cost);
    this.line(s.pitcher.p, s.i).np++;
    p.hbp = plunks(this.rng, p, this.batter.bats);
    this.pitch = p; this.flightT = 0; this.cpuSwing = this.humanBats ? null : planSwing(this, this.human[1 - this.half] ? this.lv : LEVELS.normal, p);
    this.set('flight'); this.emit({ t: 'pitch', type: c.type });
  }

  doSwing(kind) {
    const p = this.pitch, ease = this.humanBats ? (this.assist ? this.lv.assist : this.lv.window) : 1;
    const err = this.flightT + SWING_LAG - p.T, w = hitWindow(this.batter, p, kind, ease);
    this.swing = { kind, at: this.flightT, err, e: err / w, hit: contact(this.rng, this.batter, p, kind, err, ease) };
    this.emit({ t: 'swing', kind });
  }

  stepFlight(dt) {
    this.flightT += dt; const p = this.pitch;
    if (this.cpuSwing && !this.swing && this.flightT >= this.cpuSwing.at) this.doSwing(this.cpuSwing.kind);
    const sw = this.swing;
    if (sw && sw.hit && this.flightT >= p.T + sw.err) return this.bat(sw);
    if (this.flightT < p.T + 0.04) return;
    if (sw && sw.hit) return;
    if (p.hbp && !sw) return this.hitByPitch(); // 振っていたら死球にはならずストライク
    // 捕手のミットへ
    this.pitchNo++; this.lastT = p.T; this.lastType = p.type;
    this.emit({ t: 'mitt' });
    if (this.humanBats && sw) this.emit({ t: 'timing', e: sw.e, miss: true });
    const strike = !!sw || inZone(p);
    let text;
    if (strike) { this.strikes++; text = sw ? '空振り' : 'ストライク'; this.emit({ t: 'strike', swing: !!sw, n: this.strikes }); }
    else { this.balls++; text = 'ボール'; this.emit({ t: 'ball', n: this.balls }); }
    if (this.strikes >= 3) { this.strikeout(!!sw); if (this.outs >= 3 || !this.stealing) return; return this.stealPlay(true); }
    if (this.balls >= 4) return this.walk();
    this.emit({ t: 'msg', text, small: true });
    if (this.stealing) return this.stealPlay(false);
    this.next = 'pitch'; this.set('call', 0.75);
  }

  runnersForPlay(extraT) {
    const out = [], [a, b, c] = this.bases;
    const go = i => this.stealing && ((i === 0 && !b) || (i === 1 && !c) || (i === 0 && b && !c));
    this.bases.forEach((ref, i) => {
      if (!ref) return;
      const st = go(i);
      out.push({ p: ref.p, ref, base: i + 1, stealing: st, pos: i + 1 + (st ? Math.min(0.75, 0.1 + ((extraT + RELEASE_STEAL) * (6.35 + ref.p.run * 0.0205) * 0.92) / 27.43) : 0.09) });
    });
    return out;
  }
  /** 盗塁中の走者の見た目の位置（描画用） */
  previewRunners() {
    const t = this.state === 'windup' ? Math.max(-RELEASE_STEAL, this.stateT - WINDUP) : this.state === 'flight' ? this.flightT : -RELEASE_STEAL;
    return this.runnersForPlay(t);
  }

  makePlay(kind, ball, batter, bunt) {
    this.play = new LivePlay({ rng: this.rng, kind, ball, fielders: this.fielders(), runners: this.runnersForPlay(this.flightT), batter, outs: this.outs, humanField: this.humanFields, humanRun: this.humanBats, autoThrow: this.autoThrow, margin: this.humanBats ? 0.24 : this.lv.margin, emit: e => this.emit(e), bunt });
    this.skipHr = false; this.set('live');
  }

  bat(sw) {
    const h = sw.hit; this.pitchNo++; this.lastT = this.pitch.T; this.lastType = this.pitch.type;
    if (this.humanBats) this.emit({ t: 'timing', e: sw.e });
    if (h.tip) { this.emit({ t: 'tip' }); return this.foul(sw.kind === 'bunt'); }
    this.emit({ t: 'hit', q: h.q, ev: h.ev || 10, kind: sw.kind });
    this.lastHit = h;
    const ref = this.runner(this.batter);
    this.makePlay('hit', h.ball, { p: this.batter, ref }, sw.kind === 'bunt');
  }

  stealPlay(afterK) { this.afterK = afterK; this.makePlay('steal', { x: 0, y: -1.5, z: 1, vx: 0, vy: 0, vz: 0, landed: true }, null); }

  foul(bunt) {
    this.emit({ t: 'foul' }); this.emit({ t: 'msg', text: 'ファウル', small: true });
    if (this.strikes < 2) this.strikes++;
    else if (bunt) { this.strikes = 3; this.strikeout(true); return; }
    this.next = 'pitch'; this.set('call', 0.7);
  }

  strikeout(swing) {
    const b = this.line(this.batter, this.half), p = this.line(this.def.pitcher.p, this.def.i);
    b.pa++; b.ab++; b.k++; p.so++; p.outs++; this.outs++;
    this.emit({ t: 'strikeout', swing }); this.say(swing ? '空振り三振！' : '見逃し三振！');
    this.endPa();
  }

  walk() {
    const b = this.line(this.batter, this.half), p = this.line(this.def.pitcher.p, this.def.i);
    b.pa++; b.bb++; p.pbb++;
    this.emit({ t: 'walk' }); this.takeFirst('フォアボール');
  }

  hitByPitch() {
    const b = this.line(this.batter, this.half), p = this.line(this.def.pitcher.p, this.def.i);
    b.pa++; b.hbp++; p.phb++; this.pitchNo++; this.lastT = this.pitch.T; this.lastType = this.pitch.type;
    this.plunked = this.batter; this.emit({ t: 'hbp' }); this.takeFirst('デッドボール');
  }

  /** 打者を一塁へ。詰まっている走者だけ押し出す */
  takeFirst(name) {
    const b = this.line(this.batter, this.half), forced = this.bases.every(Boolean); this.def.allowed++;
    const ref = this.runner(this.batter); let [x, y, z] = this.bases;
    if (x) { if (y) { if (z) { b.rbi++; this.score(z, true); } z = y; } y = x; } x = ref;
    this.bases = [x, y, z]; this.say(forced ? `押し出し${name}！` : name);
    this.endPa();
  }

  say(text) { this.emit({ t: 'msg', text }); this.log.push(`${this.inning}回${this.half ? '裏' : '表'} ${this.batter.name}：${text}`); }

  score(ref, earned) {
    this.off.score++; this.off.line[this.inning - 1]++; this.line(ref.p, this.half).r++;
    ref.pitLine.ra++; if (earned && !ref.free) ref.pitLine.er++; ref.pit.runs++;
    const o = this.off, d = this.def;
    if (o.score === d.score) this.cand = null;
    else if (o.score === d.score + 1) this.cand = { side: this.half, w: o.pitcher.p, l: ref.pit.p };
    this.emit({ t: 'score', side: this.half });
  }

  endPa(t = 1.15) { this.next = 'batter'; this.off.bat = (this.off.bat + 1) % 9; this.set('call', t); }

  walkoffNeed() { return this.half === 1 && this.inning >= this.innings ? this.def.score - this.off.score + 1 : Infinity; }

  applyPlay() {
    const pl = this.play, pitL = this.line(this.def.pitcher.p, this.def.i);
    if (pl.result === 'foul') return this.foul(pl.bunt);
    const steal = pl.kind === 'steal', bat = pl.r.find(r => r.isBatter);
    const outs = pl.outs.length; this.outs += outs; pitL.outs += outs;
    let runs = pl.runs; const need = this.walkoffNeed();
    if (pl.result !== 'hr' && runs.length > need) runs = runs.slice(0, need);
    if (pl.errors) { this.def.errors += pl.errors; }
    const nb = [null, null, null];
    for (const r of pl.r) if (!r.out && !r.scored) { const b = Math.max(1, Math.min(3, Math.round(r.pos))), k = [b, b - 1, b + 1, b - 2, b + 2].find(i => i >= 1 && i <= 3 && !nb[i - 1]); nb[k - 1] = r.ref; }
    this.bases = nb; if (pl.voided) this.off.left = (this.off.left || 0) + pl.voided; // 無効になった走者は残塁
    for (const x of runs) this.score(x.r.ref, !pl.errors);
    if (steal) {
      for (const r of pl.r) if (r.steal) { const l = this.line(r.p, this.half); if (r.out) l.cs++; else l.sb++; }
      const caught = pl.outs.length > 0; this.say(caught ? '盗塁失敗！' : '盗塁成功！'); this.emit({ t: caught ? 'caught' : 'stolen' });
      if (this.afterK) { this.afterK = false; this.next = 'batter'; this.set('call', 1.1); } else { this.next = 'pitch'; this.set('call', 1); if (this.outs >= 3) this.next = 'batter'; }
      return;
    }
    // 打撃成績
    const b = this.line(this.batter, this.half); b.pa++;
    const bo = pl.outs.find(o => o.r === bat), land = pl.ball.land || [pl.plan.x, pl.plan.y];
    const deep = Math.hypot(land[0], land[1]) > 45;
    let hit = 0, text; const how = classify(this.lastHit.launch), where = this.where(pl, land);
    const force = pl.outs.some(o => o.r !== bat && o.how === 'force');
    if (pl.result === 'hr') hit = 4;
    else if (pl.result === 'grdouble') hit = 2;
    else if (bo) hit = bo.how === 'fly' ? 0 : Math.floor(bat.pos + 0.01);
    else if (pl.errors && !deep) hit = 0;
    else if (force) hit = 0;
    else hit = Math.max(1, bat.scored ? 4 : Math.round(bat.pos));
    const dp = outs >= 2, rbi = pl.errors && !hit ? 0 : dp && !hit ? 0 : runs.length;
    b.rbi += rbi;
    const sf = bo && bo.how === 'fly' && runs.length > 0, sac = pl.bunt && bo && outs === 1 && nb.some(Boolean);
    if (!sf && !sac) b.ab++;
    if (hit) {
      b.h++; if (hit === 2) b.d++; if (hit === 3) b.t++; if (hit === 4) b.hr++;
      pitL.ph++; this.off.hits++; this.def.hitsAllowed++;
    }
    if (!bo) this.def.allowed++;
    if (pl.result === 'hr') text = runs.length === 4 ? '満塁ホームラン！！' : `${['', 'ソロ', 'ツーラン', 'スリーラン'][runs.length]}ホームラン！`;
    else if (hit === 4) text = 'ランニングホームラン！！';
    else if (hit === 3) text = `${where}スリーベース！`;
    else if (hit === 2) text = `${where}ツーベース！`;
    else if (hit === 1) text = pl.bunt ? 'バントヒット！' : !deep ? '内野安打！' : `${where}${how === 'ゴロ' ? 'へ抜ける' : '前'}ヒット！`;
    else if (outs >= 3) text = 'トリプルプレー！！';
    else if (dp) text = 'ダブルプレー！';
    else if (sf) text = '犠牲フライ！';
    else if (sac) text = '送りバント成功！';
    else if (bo) text = bo.how === 'fly' ? `${where}${how === 'ゴロ' ? 'ライナー' : how}` : `${where}ゴロ`;
    else if (pl.errors) text = `${where}のエラー！`;
    else text = 'フィルダースチョイス';
    if (outs === 1 && bo && hit) text += ' でもタッチアウト';
    this.lastPlay = { hit, runs: runs.length, slam: runs.length === 4 && pl.result === 'hr' };
    if (this.lastPlay.slam) this.slams[this.half]++; if (dp) this.dps[1 - this.half]++;
    this.emit({ t: 'result', hit, runs: runs.length, outs, sf, dp, slam: this.lastPlay.slam, batter: this.batter });
    this.say(text);
    this.endPa(pl.result === 'hr' ? 1.6 : 1.3);
  }

  where(pl, land) {
    const i = pl.plan.f.i, deep = Math.hypot(land[0], land[1]);
    if (deep > 45) { const a = Math.atan2(land[0], land[1]); return a < -0.45 ? 'レフト' : a < -0.16 ? '左中間' : a < 0.16 ? 'センター' : a < 0.45 ? '右中間' : 'ライト'; }
    return POS_NAME[i];
  }

  afterCall() {
    const h = this.sides[1], a = this.sides[0];
    if (this.half === 1 && this.inning >= this.innings && h.score > a.score) return this.end(true);
    if (this.outs >= 3) {
      this.off.left = (this.off.left || 0) + this.bases.filter(Boolean).length;
      this.play = null; this.stealing = false; this.pitch = null; this.swing = null; this.bases = [null, null, null];
      if (this.inning >= this.innings && ((this.half === 0 && h.score > a.score) || (this.half === 1 && a.score !== h.score))) return this.end(false);
      if (this.half === 1 && a.score === h.score && this.inning >= this.innings + this.maxExtra && !this.tieBreak) return this.end(false);
      this.emit({ t: 'change' }); return this.set('change', 1.7);
    }
    if (this.next === 'batter') this.nextBatter(); else this.toReady();
  }

  nextHalf() { if (this.half === 0) this.half = 1; else { this.half = 0; this.inning++; } this.startHalf(); }

  end(walkoff) {
    this.over = true; this.state = 'over'; this.walkoff = walkoff;
    const [a, h] = this.sides; this.winner = a.score === h.score ? -1 : a.score > h.score ? 0 : 1;
    if (this.winner >= 0 && this.cand) {
      this.winP = this.cand.w; this.loseP = this.cand.l;
      this.box[this.winP.id].w = 1; this.box[this.loseP.id].l = 1;
      const s = this.sides[this.winner];
      if (s.pitcher.p.id !== this.winP.id && s.score - this.sides[1 - this.winner].score <= 3) { this.saveP = s.pitcher.p; this.box[this.saveP.id].s = 1; }
    }
    const full = this.inning >= this.innings;
    this.perfect = this.sides.map((s, i) => full && this.winner === i && s.allowed === 0 && s.errors === 0);
    this.noHit = this.sides.map((s, i) => full && this.winner === i && s.hitsAllowed === 0);
    const pts = l => l.h * 2 + l.d * 1.5 + l.t * 3 + l.hr * 5 + l.rbi * 2.5 + l.r + l.sb + (l.bb + l.hbp) * 0.7 + l.outs * 0.45 + l.so * 0.6 - l.er * 2 + (l.w ? 3 : 0);
    const c = Object.values(this.box).filter(l => this.winner < 0 || l.side === this.winner);
    this.mvp = c.reduce((x, y) => (pts(y) > pts(x) ? y : x));
    this.emit({ t: 'end', winner: this.winner });
  }

  /** 結果だけ欲しいとき */
  runToEnd() { while (!this.over) { this.step(1 / 60); this.events.length = 0; } return this; }
}
export { BASES, HOME_POS };
