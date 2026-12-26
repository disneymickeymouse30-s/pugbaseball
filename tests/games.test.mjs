import test from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../js/game/match.js';
import { quickSim } from '../js/game/quicksim.js';
import { buildTeam } from '../js/game/team.js';
import { RNG } from '../js/core/util.js';
import { TEAMS } from '../js/data/teams.js';
const T = i => TEAMS[i % 12].id;
for (const innings of [3, 6, 9]) test(`${innings}イニングの試合が最後まで成立し、記録の帳尻が合う`, () => {
  for (let s = 0; s < 24; s++) {
    const m = new Match({ teams: [buildTeam(T(s)), buildTeam(T(s + 5))], innings, seed: s * 31 + innings }); let guard = 0;
    while (!m.over) { m.step(1 / 60); m.events.length = 0; assert.ok(m.outs <= 3 && m.balls <= 4 && m.strikes <= 3); assert.ok(guard++ < 60 * 60 * 90, '試合が終わらない'); }
    const L = Object.values(m.box), sum = (side, k) => L.filter(l => l.side === side).reduce((a, l) => a + l[k], 0);
    for (const i of [0, 1]) {
      const me = m.sides[i], o = 1 - i;
      assert.equal(me.score, me.line.reduce((a, b) => a + b, 0)); assert.equal(me.score, sum(i, 'r')); assert.equal(me.score, sum(o, 'ra')); assert.equal(sum(i, 'h'), sum(o, 'ph')); assert.equal(sum(i, 'k'), sum(o, 'so')); assert.equal(sum(i, 'bb'), sum(o, 'pbb')); assert.equal(sum(i, 'hbp'), sum(o, 'phb')); assert.ok(sum(i, 'rbi') <= me.score); assert.ok(sum(o, 'er') <= sum(o, 'ra'));
      const outs = sum(o, 'outs'), full = me.line.length; if (i === 0) assert.equal(outs, full * 3); else assert.ok(outs <= full * 3 && (outs === full * 3 || m.walkoff));
      // 打席 = 得点 + 残塁 + アウト
      if (i === 0) assert.equal(sum(0, 'pa'), me.score + me.left + outs);
    }
    assert.ok(m.inning >= innings && m.inning <= innings + 3); if (m.sides[0].score === m.sides[1].score) { assert.equal(m.inning, innings + 3); assert.equal(m.winner, -1); } else { assert.ok(m.winner >= 0); assert.equal(sum(m.winner, 'w'), 1); assert.equal(sum(1 - m.winner, 'l'), 1); }
  }
});
test('トーナメントは引き分けにならない', () => { for (let s = 0; s < 40; s++) { const m = new Match({ teams: [buildTeam(T(s)), buildTeam(T(s + 3))], innings: 3, tieBreak: true, maxExtra: 0, seed: s }).runToEnd(); assert.notEqual(m.winner, -1); } });
test('同じシードなら同じ試合になる', () => { const f = () => { const m = new Match({ teams: [buildTeam('bay'), buildTeam('carp')], seed: 77 }).runToEnd(); return JSON.stringify(m.box); }; assert.equal(f(), f()); });
test('高速シミュレーションの数字が本編と同じ水準', () => {
  const r = new RNG(1); let runs = 0, h = 0, ab = 0, hr = 0, n = 600; for (let i = 0; i < n; i++) { const x = quickSim(r, [buildTeam(T(i)), buildTeam(T(i + 1 + (i % 11)))], 9); runs += x.score[0] + x.score[1]; for (const l of Object.values(x.box)) { h += l.h; ab += l.ab; hr += l.hr; } assert.equal(Object.values(x.box).reduce((a, l) => a + l.r, 0), x.score[0] + x.score[1]); }
  assert.ok(Math.abs(h / ab - 0.283) < 0.025, `打率 ${h / ab}`); assert.ok(Math.abs(runs / n / 2 - 3.8) < 0.9, `得点 ${runs / n / 2}`); assert.ok(Math.abs(hr / n / 2 - 0.85) < 0.25, `本塁打 ${hr / n / 2}`);
});
