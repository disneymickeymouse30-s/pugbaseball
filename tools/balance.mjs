// CPU 同士を大量に戦わせて、野球らしい数字になっているかを見る： npm run balance [試合数]
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { Match, newLine } from '../js/game/match.js';
import { buildTeam } from '../js/game/team.js';
import { TEAMS } from '../js/data/teams.js';
const N = +process.argv[2] || 264, shard = process.argv[3], K = Math.min(4, availableParallelism());
if (shard === undefined) {
  const t0 = Date.now(), sum = {}, w = {};
  await Promise.all(Array.from({ length: K }, (_, i) => new Promise(ok => {
    const c = fork(process.argv[1], [N, i]);
    c.on('message', r => { for (const k in r.s) sum[k] = (sum[k] || 0) + r.s[k]; for (const k in r.w) w[k] = (w[k] || 0) + r.w[k]; });
    c.on('exit', ok);
  })));
  const g = 2 * N, r = k => ((sum[k] || 0) / g).toFixed(2);
  console.log(`打率 ${(sum.h / sum.ab).toFixed(3)} 得点 ${r('runs')} 安打 ${r('h')} 二塁打 ${r('d')} 三塁打 ${r('t')} 本塁打 ${r('hr')} 四球 ${r('bb')} 死球 ${r('hbp')} 三振 ${r('k')} 盗塁 ${r('sb')}/${r('cs')} 失策 ${r('errs')} 併殺 ${r('dp')} 犠飛 ${r('sf')} 三重殺 ${sum.trip || 0} 球数 ${r('np')} 打点 ${r('rbi')}`);
  console.log(`1試合 ${(sum.secs / N / 60).toFixed(1)}分 平均 ${(sum.inn / N).toFixed(2)}回 長いプレー ${sum.long || 0} 固まり ${sum.stuck || 0} 所要 ${((Date.now() - t0) / 1000).toFixed(0)}秒`);
  console.log(Object.entries(w).sort((a, b) => b[1] - a[1]).map(x => x.join(':')).join(' '));
} else {
  const s = { ...newLine(), runs: 0, errs: 0, inn: 0, secs: 0, dp: 0, sf: 0, trip: 0, long: 0, stuck: 0 }, w = {};
  for (let i = +shard; i < N; i += K) {
    const a = i % 12, b = (a + 1 + (Math.floor(i / 12) % 11)) % 12;
    const m = new Match({ teams: [a, b].map(x => buildTeam(TEAMS[x].id, { starter: i })), innings: 9, seed: i + 1 });
    let was = false;
    while (!m.over) {
      m.step(1 / 60);
      for (const e of m.drain()) if (e.t === 'result') { if (e.dp) s.dp++; if (e.sf) s.sf++; if (e.outs > 2) s.trip++; }
      const lg = !!m.play && m.play.t > 20; if (lg && !was) { s.long++; if (process.env.V) console.log('long', i, m.play.r.map(r => [r.start, r.pos, r.goal, r.out]), m.play.holder?.i, m.play.runTo, !!m.play.flight, m.play.hr, m.play.ruleDouble); } was = lg;
      if (m.t > 9000) { s.stuck++; console.log('stuck', i, m.state, m.outs, m.play?.t, m.play?.r.map(r => [r.start, r.pos, r.goal, r.out, r.scored, r.wait]), m.play?.hr, m.play?.ruleDouble, m.swing?.err, m.pitch?.T); break; }
    }
    for (const l of Object.values(m.box)) for (const k in newLine()) s[k] += l[k];
    s.runs += m.sides[0].score + m.sides[1].score; s.errs += m.sides[0].errors + m.sides[1].errors; s.inn += m.inning; s.secs += Math.min(m.t, 9000);
    if (m.winner >= 0) { const id = m.sides[m.winner].team.id; w[id] = (w[id] || 0) + 1; }
  }
  process.send({ s, w });
}
