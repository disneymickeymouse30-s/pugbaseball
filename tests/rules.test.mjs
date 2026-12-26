import test from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../js/game/match.js';
import { LivePlay } from '../js/game/play.js';
import { makeBall, stepBall } from '../js/game/physics.js';
import { contact, hitWindow } from '../js/game/batting.js';
import { buildTeam } from '../js/game/team.js';
import { RNG } from '../js/core/util.js';
import { PLAYERS, defaultLineup } from '../js/data/players.js';
import { TEAMS } from '../js/data/teams.js';

const teams = (a = 'kuro', b = 'fawn') => [buildTeam(a), buildTeam(b)];
const until = (m, f, max = 60 * 60) => { for (let i = 0; i < max && !f(m); i++) m.step(1 / 60); assert.ok(f(m), '想定の状態に到達しない'); };
const start = o => { const m = new Match({ teams: teams(), seed: 3, ...o }); until(m, x => x.state === 'ready'); return m; };
/** 決めた打球を試合に流し込む */
const put = (m, ball, launch = 10) => { m.pitch = { T: 0.7, x: 0, y: 0, type: 'straight' }; m.flightT = 0.7; m.swing = { kind: 'normal' }; m.bat({ kind: 'normal', e: 0, err: 0, hit: { q: 1, ev: 40, launch, spray: 0, ball } }); until(m, x => x.state !== 'live', 60 * 60); };
const ref = (m, i) => m.runner(m.off.order[i].p);

test('選手 204 匹・名前の重複なし・全能力が範囲内', () => {
  assert.equal(PLAYERS.length, 204); assert.equal(new Set(PLAYERS.map(p => p.name)).size, 204);
  for (const p of PLAYERS) for (const k of ['meet', 'power', 'run', 'arm', 'field', 'control', 'stamina', 'brk']) assert.ok(p[k] >= 5 && p[k] <= 99, p.name + k);
  for (const t of TEAMS) { const l = defaultLineup(t.id); assert.equal(new Set(l.order.map(o => o.pos)).size, 8); assert.equal(new Set(l.order.map(o => o.id)).size, 8); }
});
test('三振・四球・ファウルのカウント', () => {
  const m = start(); m.strikes = 2; m.foul(false); assert.equal(m.strikes, 2, '2ストライク後のファウルは三振にならない');
  m.foul(true); assert.equal(m.outs, 1, 'スリーバント失敗は三振');
  const w = start(); w.bases = [ref(w, 1), ref(w, 2), ref(w, 3)]; w.walk(); assert.equal(w.off.score, 1, '満塁の四球は押し出し'); assert.ok(w.bases.every(Boolean));
  const x = start(); x.bases = [null, ref(x, 2), null]; x.walk(); assert.ok(x.bases[0] && x.bases[1] && !x.bases[2], '一塁が空いていれば二塁走者は動かない'); assert.equal(x.off.score, 0);
});
test('押し出しの表示は満塁のときだけ（点が入った直後でも）', () => {
  const last = m => m.log.at(-1), m = start(); m.bases = [null, null, ref(m, 1)]; m.score(ref(m, 2), true); m.bases = [ref(m, 1), null, null]; m.walk(); assert.match(last(m), /：フォアボール$/); assert.equal(m.off.score, 1);
  m.bases = [ref(m, 1), ref(m, 2), ref(m, 3)]; m.walk(); assert.match(last(m), /押し出しフォアボール/); assert.equal(m.off.score, 2); m.bases = [ref(m, 1), null, null]; m.walk(); assert.match(last(m), /：フォアボール$/);
});
test('死球：一塁へ進み打数に入らない。振れば空振り、満塁なら押し出し', () => {
  const fly = (sw, bases = 0) => { const m = start(); for (let i = 0; i < bases; i++) m.bases[i] = ref(m, i + 1); const b = m.batter; m.balls = 1; m.pitch = { T: 0.7, x: -2.1, y: 0, type: 'straight', hbp: true }; m.flightT = 0.69; m.state = 'flight'; m.cpuSwing = null; m.swing = sw ? { kind: 'normal', at: 0.6, err: 0, e: 2, hit: null } : null; for (let i = 0; i < 6; i++) m.step(1 / 60); return [m, m.box[b.id], b]; };
  const [m, l, b] = fly(false); assert.equal(m.bases[0].p.id, b.id); assert.deepEqual([l.pa, l.ab, l.hbp, l.bb], [1, 0, 1, 0]); assert.match(m.log.at(-1), /：デッドボール$/); assert.equal(m.sides[1].allowed, 1, '完全試合ではなくなる');
  const [s, sl] = fly(true); assert.equal(s.strikes, 1); assert.equal(sl?.hbp || 0, 0); assert.equal(s.bases[0], null);
  const [f, fl] = fly(false, 3); assert.equal(f.off.score, 1); assert.equal(fl.rbi, 1); assert.match(f.log.at(-1), /押し出しデッドボール/);
});
test('満塁ホームランで 4 点', () => {
  const m = start(); m.bases = [ref(m, 1), ref(m, 2), ref(m, 3)]; const b = m.batter; put(m, makeBall(0, 1, 1, 52, 32, 0), 32);
  assert.equal(m.off.score, 4); assert.deepEqual(m.bases, [null, null, null]); assert.equal(m.box[b.id].hr, 1); assert.equal(m.box[b.id].rbi, 4); assert.ok(m.lastPlay.slam);
});
test('平凡なフライはアウト、走者は動けない', () => {
  const m = start(); m.bases = [ref(m, 1), null, null]; put(m, makeBall(0, 1, 1, 31, 50, 0.02), 50); assert.equal(m.outs, 1); assert.ok(m.bases[0]); assert.equal(m.box[m.log.length ? Object.keys(m.box)[0] : 0].h, 0);
});
test('深いフライで三塁走者がタッチアップ（犠飛は打数に入らない）', () => {
  let ok = 0; for (let s = 0; s < 12; s++) { const m = start({ seed: s }); const b = m.batter; m.bases = [null, null, ref(m, 1)]; put(m, makeBall(0, 1, 1, 37, 38, 0), 38); if (m.off.score === 1 && m.outs === 1) { ok++; assert.equal(m.box[b.id].ab, 0); assert.equal(m.box[b.id].rbi, 1); } } assert.ok(ok >= 6, `犠飛 ${ok}/12`);
});
test('ゲッツー：封殺が 3 つ目なら得点は無効', () => {
  let dp = 0; for (let s = 0; s < 30; s++) { const m = start({ seed: s }); m.outs = 1; m.bases = [ref(m, 1), null, ref(m, 3)]; put(m, makeBall(0, 1, 0.5, 34, -3, -0.2), -3); if (m.outs === 3) { dp++; assert.equal(m.off.score, 0); } } assert.ok(dp >= 4, `併殺 ${dp}/30`);
});
test('左右のファウルゾーンに落ちた打球はファウル', () => {
  for (const s of [-1, 1]) { const m = start(); put(m, makeBall(0, 1, 1, 36, 25, s * 1.0), 25); assert.equal(m.strikes + m.outs, 1); assert.ok(m.bases.every(x => !x)); }
});
test('早いスイングは引っ張り、遅いスイングは流し', () => {
  const p = { ...PLAYERS[0], bats: 'R' }, pitch = { x: 0, y: 0, stuff: 0, type: 'straight' }, avg = k => { const r = new RNG(1); let s = 0, n = 0; for (let i = 0; i < 400; i++) { const h = contact(r, p, pitch, 'normal', k * hitWindow(p, pitch, 'normal')); if (h && !h.tip) { s += h.spray; n++; } } return s / n; };
  assert.ok(avg(-0.5) < -0.25); assert.ok(avg(0.5) > 0.25); assert.ok(Math.abs(avg(0)) < 0.05);
});
test('アシストで当たる幅が広がる・ミートが高いほど広い・強振は狭い', () => {
  const q = { x: 0, y: 0, stuff: 0 }, lo = { meet: 20 }, hi = { meet: 90 };
  assert.ok(hitWindow(hi, q, 'normal') > hitWindow(lo, q, 'normal')); assert.ok(hitWindow(lo, q, 'normal', 1.35) > hitWindow(lo, q, 'normal')); assert.ok(hitWindow(hi, q, 'power') < hitWindow(hi, q, 'normal'));
});
test('盗塁：足が速いほど決まりやすい', () => {
  const rate = run => { let ok = 0; for (let s = 0; s < 60; s++) { const m = start({ seed: s }); const p = { ...m.off.order[1].p, run }; m.line(p, 0); m.bases = [m.runner(p), null, null]; m.stealing = true; m.flightT = 0.75; m.stealPlay(false); until(m, x => x.state !== 'live'); if (m.bases[1]) ok++; else assert.equal(m.outs, 1); } return ok / 60; };
  const slow = rate(20), fast = rate(95); assert.ok(fast > 0.55 && slow < 0.45 && fast > slow, `遅${slow} 速${fast}`);
});
test('プレイヤーの送球指示が優先される', () => {
  const m = start({ human: [false, true], seed: 5 }); m.bases = [ref(m, 1), null, null];
  const p = new LivePlay({ rng: new RNG(4), kind: 'hit', ball: makeBall(0, 1, 0.5, 26, -4, -0.24), fielders: m.fielders(), runners: m.runnersForPlay(0), batter: { p: m.batter, ref: {} }, outs: 0, humanField: true, humanRun: false, emit() {} });
  p.command('throw', 1); let first; while (!p.done) { p.step(1 / 60); if (p.flight && !first) first = p.flight.base; } assert.equal(first, 1);
});
test('進塁・帰塁の指示', () => {
  const m = start({ human: [true, false] }); m.pitch = { T: 0.7, x: 0, y: 0, type: 'straight' }; m.flightT = 0.7; m.swing = { kind: 'normal' };
  m.bat({ kind: 'normal', e: 0, err: 0, hit: { q: 1, ev: 40, launch: 14, spray: 0.4, ball: makeBall(0, 1, 1, 38, 14, 0.38) } });
  until(m, x => x.play.r[0].pos > 0.6); m.command('advance'); assert.equal(m.play.r[0].goal >= 1, true); until(m, x => x.play.r[0].pos > 1.1 || x.play.done, 600); if (!m.play.done) { m.command('back'); m.play.step(1 / 60); assert.equal(m.play.r[0].goal, 1); }
});
test('打球は必ず止まるか柵を越える', () => { const r = new RNG(9); for (let i = 0; i < 500; i++) { const b = makeBall(0, 1, 1, r.range(5, 52), r.range(-40, 80), r.range(-1.5, 1.5)); let n = 0; while (!b.over && !(b.rolling && Math.hypot(b.vx, b.vy) < 0.05) && n++ < 1800) stepBall(b, 1 / 60); assert.ok(n < 1800); assert.ok(Number.isFinite(b.x)); } });
