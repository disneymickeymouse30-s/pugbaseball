// 他球場の試合を確率だけで高速に決める（ペナント用）。数字の水準は tools/balance.mjs の結果に合わせてある。
import { clamp } from '../core/util.js';
import { newLine } from './match.js';
export function quickSim(rng, teams, innings, extra = 3) {
  const box = {}, line = (p, side) => (box[p.id] = box[p.id] || Object.assign(newLine(), { id: p.id, side, g: 1 }));
  const S = teams.map((t, i) => ({ i, team: t, order: [...t.order.map(o => o.p), t.pitchers[0]], pen: t.pitchers.slice(1), pit: t.pitchers[0], tired: 0, bat: 0, score: 0, ra: 0 }));
  S.forEach(s => s.order.forEach(p => line(p, s.i)));
  const def = S.map(s => s.order.slice(0, 8).reduce((a, p) => a + p.field, 0) / 8);
  let cand = null, inn = 1;
  for (; ; inn++) {
    for (const h of [0, 1]) {
      const o = S[h], d = S[1 - h]; if (h === 1 && inn >= innings && o.score > d.score) break;
      let outs = 0, bases = [null, null, null];
      if (d.pen.length && (d.tired > 60 + d.pit.stamina * 0.5 || (d.ra >= 5 && d.tired > 40))) { d.pit = d.pen.shift(); d.order[8] = d.pit; line(d.pit, d.i); d.tired = 40; d.ra = 0; }
      const run = (p, b) => {
        o.score++; d.ra++; line(p.p, h).r++; const l = line(p.pit, d.i); l.ra++; l.er++; if (b) line(b, h).rbi++;
        if (o.score === d.score) cand = null; else if (o.score === d.score + 1) cand = { side: h, w: o.pit, l: p.pit };
      };
      while (outs < 3) {
        const b = o.order[o.bat], q = d.pit, L = line(b, h), P = line(q, d.i); o.bat = (o.bat + 1) % 9;
        const tire = clamp((d.tired - 60) / 60, 0, 1), stuff = (q.arm + q.brk * 1.2 + q.control * 0.8) / 3 - 56 - tire * 14;
        const me = { p: b, pit: q }; L.pa++; d.tired += 3.7; P.np += 4;
        const pBB = clamp(0.062 - (q.control - 56) * 0.0013 + tire * 0.03, 0.015, 0.2), pK = clamp(0.145 - (b.meet - 52) * 0.0023 + stuff * 0.0032, 0.03, 0.5), pHR = clamp(0.0135 + (b.power - 52) * 0.00105 - stuff * 0.0005, 0.001, 0.12);
        const r = rng.next();
        if (r < pBB) { if (rng.chance(0.1)) { L.hbp++; P.phb++; } else { L.bb++; P.pbb++; } const [x, y, z] = bases; if (x && y && z) run(z, b); bases = [me, x || y, x && y ? y : z]; if (x && y) bases[1] = x; continue; }
        L.ab++;
        if (r < pBB + pK) { L.k++; P.so++; P.outs++; outs++; continue; }
        if (r < pBB + pK + pHR) { L.h++; L.hr++; P.ph++; bases.forEach(x => x && run(x, b)); run(me, b); bases = [null, null, null]; continue; }
        const pH = clamp(0.292 + (b.meet - 52) * 0.0011 + (b.run - 52) * 0.0008 - (def[d.i] - 58) * 0.0026 - stuff * 0.0012, 0.15, 0.45);
        if (rng.chance(pH)) {
          L.h++; P.ph++; const k = rng.next(), n = k < 0.035 ? 3 : k < 0.24 ? 2 : 1; if (n === 2) L.d++; if (n === 3) L.t++;
          const nb = [null, null, null];
          for (let i = 2; i >= 0; i--) { const x = bases[i]; if (!x) continue; const to = i + n + (n < 3 && rng.chance(0.25 + x.p.run * 0.005) ? 1 : 0); if (to >= 3) run(x, b); else { let t = to; while (nb[t] && t > i) t--; nb[t] = x; } }
          nb[n - 1] = nb[n - 1] ? nb[n - 1] : me; bases = nb; continue;
        }
        outs++; P.outs++;
        if (outs < 3 && bases[0] && rng.chance(0.2)) { outs++; P.outs++; bases[0] = null; }
        else if (outs < 3 && bases[2] && rng.chance(0.28)) { run(bases[2], b); bases[2] = null; L.ab--; }
        else if (outs < 3 && bases[0] && !bases[1] && rng.chance(0.25)) { bases[1] = bases[0]; bases[0] = null; }
        if (outs < 3 && bases[0] && !bases[1]) { const s = bases[0].p; if (rng.chance((s.run - 55) * 0.007)) { const l = line(s, h); if (rng.chance(0.62)) { l.sb++; bases[1] = bases[0]; } else { l.cs++; outs++; P.outs++; } bases[0] = null; } }
        if (h === 1 && inn >= innings && o.score > d.score) break;
      }
    }
    if (inn >= innings && (S[0].score !== S[1].score || inn >= innings + extra)) break;
  }
  const winner = S[0].score === S[1].score ? -1 : S[0].score > S[1].score ? 0 : 1;
  if (winner >= 0 && cand) { box[cand.w.id].w = 1; box[cand.l.id].l = 1; const s = S[winner]; if (s.pit.id !== cand.w.id && s.score - S[1 - winner].score <= 3) box[s.pit.id].s = 1; }
  return { score: [S[0].score, S[1].score], winner, box, inning: inn };
}
