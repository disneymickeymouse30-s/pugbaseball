// 成長・記録・解放・ペナント・トーナメント。save を書き換えるのはここだけ。
import { save, persist } from '../core/storage.js';
import { RNG, clamp } from '../core/util.js';
import { TEAMS } from '../data/teams.js';
import { PLAYERS, SPECIALS, playerById, defaultLineup, STATS } from '../data/players.js';
import { TROPHIES } from '../data/trophies.js';
import { newLine } from './match.js';
import { buildTeam } from './team.js';
import { quickSim } from './quicksim.js';

export const MAX_LV = 30, SCOUT_COST = 100;
export const needXp = lv => 24 + lv * 7;

// ───── 選手の成長 ─────
export function grow(p) {
  const g = save.growth[p.id]; if (!g) return p;
  const q = { ...p, lv: g.lv }; for (const k in g.add) q[k] = Math.min(99, (p[k] || 0) + g.add[k]); return q;
}
function addXp(p, xp) {
  const g = (save.growth[p.id] = save.growth[p.id] || { lv: 1, xp: 0, add: {} }), ups = []; if (g.lv >= MAX_LV) return ups;
  g.xp += Math.round(xp); const rng = new RNG(g.lv * 7919 + p.num * 31 + p.meet);
  while (g.lv < MAX_LV && g.xp >= needXp(g.lv)) {
    g.xp -= needXp(g.lv); g.lv++;
    for (let i = 0; i < 2; i++) { // 得意分野ほど伸びやすい
      const keys = p.pos === 0 ? ['arm', 'control', 'stamina', 'brk'] : ['meet', 'power', 'run', 'arm', 'field'];
      const k = rng.weighted(keys.map(x => [x, 10 + p[x] * 0.4])); g.add[k] = (g.add[k] || 0) + 1; ups.push({ p, k, lv: g.lv });
    }
  }
  return ups;
}
export const statName = k => (k === 'brk' ? '変化球' : Object.fromEntries(STATS)[k]);

// ───── オーダー ─────
export function lineupOf(teamId) {
  const l = save.lineups[teamId], known = id => playerById[id];
  if (l && l.order?.length === 8 && l.order.every(o => known(o.id)) && l.pitchers?.length && l.pitchers.every(known) && l.bench?.every(known) && new Set(l.order.map(o => o.pos)).size === 8) return l;
  return defaultLineup(teamId);
}
export const myTeam = (id, starter = 0) => buildTeam(id, { lineup: lineupOf(id), uni: uniIndex(id), grow, starter });
export function uniIndex(id) { const i = save.uni[id] || 0; return uniUnlocked(id, i) ? i : 0; }
export function uniUnlocked(id, i) { return i === 0 || (i === 1 ? (save.teamRec[id]?.w || 0) >= 3 : save.gold.includes(id)); }

// ───── 集計 ─────
export function addLine(dst, l) { for (const k in newLine()) dst[k] = (dst[k] || 0) + (l[k] || 0); return dst; }
export function careerTotals() { const t = newLine(); for (const l of Object.values(save.career)) addLine(t, l); return t; }

/** 試合後の処理。m: 終了した Match, side: 自分の側, mode: 'open'|'league'|'cup'|'exhibition' */
export function finishMatch(m, side, mode) {
  const me = m.sides[side], op = m.sides[1 - side], won = m.winner === side, lost = m.winner === 1 - side, T = save.totals;
  const mine = Object.values(m.box).filter(l => l.side === side), res = { won, lost, ups: [], trophies: [], unlocks: [], bones: 0 };
  T.games++; if (won) { T.w++; T.streak++; T.bestStreak = Math.max(T.bestStreak, T.streak); } else if (lost) { T.l++; T.streak = 0; } else T.d++;
  const rec = (save.teamRec[me.team.id] = save.teamRec[me.team.id] || { w: 0, l: 0, d: 0 }), had = rec.w >= 3; rec[won ? 'w' : lost ? 'l' : 'd']++;
  if (!had && rec.w >= 3) res.unlocks.push(`${me.team.name}のビジターユニフォーム`);
  if (won) save.beat[op.team.id] = (save.beat[op.team.id] || 0) + 1;
  for (const id in m.box) save.met[id] = 1;
  const f = 0.55 + Math.min(9, m.inning) / 9;
  for (const l of mine) {
    const p = playerById[l.id]; addLine((save.career[l.id] = save.career[l.id] || newLine()), l);
    T.hr += l.hr; T.sb += l.sb; T.so += l.so;
    const xp = (9 + (won ? 5 : 0) + l.h * 4 + l.hr * 9 + l.rbi * 3 + l.sb * 4 + l.so * 2 + l.outs * 0.9 + (m.mvp.id === l.id ? 12 : 0)) * f;
    res.ups.push(...addXp(p, xp));
  }
  T.slam += m.slams?.[side] || 0; T.dp += m.dps?.[side] || 0;
  save.far = Math.max(save.far || 0, m.far || 0);
  const day = new Date().toISOString().slice(0, 10), rcd = { date: day, team: me.team.id, vs: op.team.id, p: me.used.length || me.pitcher.p.id !== mine.find(l => l.outs)?.id ? null : me.pitcher.p.id, inn: m.inning };
  if (m.perfect[side]) save.perfects.push(rcd); if (m.noHit[side]) save.nohits.push(rcd);
  res.bones = Math.round((won ? 34 : lost ? 14 : 20) * f * { easy: 0.9, normal: 1.1, hard: 1.4 }[m.level] + me.score + mine.reduce((a, l) => a + l.hr, 0) * 3);
  save.bones += res.bones;
  if (m.winner >= 0 && m.mvp.side === side) (save.mvps = save.mvps || {})[m.mvp.id] = (save.mvps?.[m.mvp.id] || 0) + 1;
  res.ctx = { won, walkoff: m.walkoff, for: me.score, against: op.score, mine, level: m.level };
  if (mode === 'league') res.league = leagueResult(m, side);
  if (mode === 'cup') res.cup = cupResult(m, side);
  res.trophies = checkTrophies(res.ctx); persist(); return res;
}
export function checkTrophies(ctx = null) {
  const got = [];
  for (const t of TROPHIES) if (!save.trophies[t.id] && t.test(save, ctx)) { save.trophies[t.id] = new Date().toISOString().slice(0, 10); save.bones += 20; got.push(t); }
  return got;
}
export function finishDerby(d) {
  save.totals.derbyPlays++; const rec = d.count > save.derby.best; if (rec) { save.derby.best = d.count; save.derby.who = d.batter.id; } save.derby.dist = Math.max(save.derby.dist, d.best);
  const bones = d.count * 3 + 3; save.bones += bones; const ups = addXp(playerById[d.batter.id], 6 + d.count * 4), trophies = checkTrophies(); persist(); return { rec, bones, ups, trophies };
}
export function scout() {
  const rest = SPECIALS.filter(p => !save.owned.includes(p.id)); if (save.bones < SCOUT_COST || !rest.length) return null;
  save.bones -= SCOUT_COST; save.totals.scouts++; const rng = new RNG(), p = rng.weighted(rest.map(q => [q, q.name === 'デンセツパグ' ? 0.35 : 1]));
  save.owned.push(p.id); save.met[p.id] = 1; const trophies = checkTrophies(); persist(); return { p, trophies };
}

// ───── ペナントレース ─────
export function newLeague(teamId, rounds, innings, level) {
  const rng = new RNG(), ids = rng.shuffle(TEAMS.map(t => t.id)), days = [];
  for (let r = 0; r < rounds; r++) { // 総当たり（サークル法）
    const a = ids.slice();
    for (let d = 0; d < 11; d++) { days.push(Array.from({ length: 6 }, (_, i) => ((d + i + r) % 2 ? [a[i], a[11 - i]] : [a[11 - i], a[i]]))); a.splice(1, 0, a.pop()); }
  }
  save.league = { teamId, innings, level, day: 0, days, table: Object.fromEntries(TEAMS.map(t => [t.id, { w: 0, l: 0, d: 0, rs: 0, ra: 0 }])), stats: {}, done: false, seed: rng.int(1, 1e9) };
  persist();
}
export const leagueGame = () => { const L = save.league; return L.days[L.day].find(g => g.includes(L.teamId)); };
function book(L, ids, score, box) {
  const w = score[0] === score[1] ? -1 : score[0] > score[1] ? 0 : 1;
  ids.forEach((id, i) => { const t = L.table[id]; t[w < 0 ? 'd' : w === i ? 'w' : 'l']++; t.rs += score[i]; t.ra += score[1 - i]; });
  for (const id in box) addLine((L.stats[id] = L.stats[id] || Object.assign(newLine(), { team: ids[box[id].side] })), box[id]);
}
function playOthers(L) {
  const rng = new RNG(L.seed + L.day * 101), out = [];
  for (const g of L.days[L.day]) { if (g.includes(L.teamId)) continue; const r = quickSim(rng, g.map(id => buildTeam(id, { starter: L.day })), L.innings); book(L, g, r.score, r.box); out.push([g, r.score]); }
  return out;
}
function advanceLeague(L) { const others = playOthers(L); L.day++; if (L.day >= L.days.length) endLeague(L); return others; }
function leagueResult(m) { const L = save.league; book(L, m.sides.map(s => s.team.id), m.sides.map(s => s.score), m.box); return { others: advanceLeague(L) }; }
/** 自分の試合もおまかせで進める */
export function skipLeagueDay() {
  const L = save.league, g = leagueGame(), r = quickSim(new RNG(L.seed + L.day * 77 + 1), g.map(id => (id === L.teamId ? myTeam(id, L.day) : buildTeam(id, { starter: L.day }))), L.innings);
  book(L, g, r.score, r.box); const others = advanceLeague(L); checkTrophies(); persist(); return { g, score: r.score, others };
}
export function standings(L = save.league) {
  const pct = t => (t.w + t.l ? t.w / (t.w + t.l) : 0);
  const a = TEAMS.map(t => ({ id: t.id, ...L.table[t.id] })).map(t => ({ ...t, pct: pct(t) })).sort((x, y) => y.pct - x.pct || y.w - x.w || y.rs - y.ra - (x.rs - x.ra));
  return a.map((t, i) => ({ ...t, rank: i + 1, gb: (a[0].w - t.w + (t.l - a[0].l)) / 2 }));
}
export function leaders(L = save.league) {
  const all = Object.entries(L.stats).map(([id, l]) => ({ id, ...l })), g = Math.max(1, L.day);
  const top = (arr, f) => arr.slice().sort((a, b) => f(b) - f(a)).slice(0, 5);
  const bat = all.filter(l => l.pa >= g * L.innings * 0.3), pit = all.filter(l => l.outs >= g * L.innings * 0.6);
  return {
    avg: top(bat, l => (l.ab ? l.h / l.ab : 0)), hr: top(all, l => l.hr + l.rbi / 1e4), rbi: top(all, l => l.rbi + l.h / 1e4), sb: top(all, l => l.sb),
    w: top(all, l => l.w - l.l / 1e3), era: top(pit, l => -(l.er / l.outs)), so: top(all, l => l.so),
    mvp: top(all.filter(l => l.team === standings(L)[0].id), l => l.h * 2 + l.hr * 5 + l.rbi * 2.5 + l.w * 9 + l.outs * 0.3 + l.so * 0.4 - l.er),
  };
}
function endLeague(L) {
  L.done = true; const s = standings(L), ld = leaders(L); L.champion = s[0].id; L.rank = s.find(t => t.id === L.teamId).rank;
  L.titles = [['最優秀選手賞', ld.mvp[0]], ['首位打者', ld.avg[0]], ['本塁打王', ld.hr[0]], ['打点王', ld.rbi[0]], ['盗塁王', ld.sb[0]], ['最多勝', ld.w[0]], ['最優秀防御率', ld.era[0]], ['最多奪三振', ld.so[0]]].filter(x => x[1]).map(([t, l]) => ({ title: t, id: l.id, team: l.team }));
  if (L.champion === L.teamId) { save.totals.leagues++; save.bones += 200; if (!save.gold.includes(L.teamId)) save.gold.push(L.teamId); }
  for (const t of L.titles) if (t.team === L.teamId) { save.awards.push({ title: t.title, id: t.id, team: t.team, date: new Date().toISOString().slice(0, 10) }); save.bones += 15; }
}

// ───── トーナメント ─────
export function newCup(teamId, innings, level) {
  const rng = new RNG(), o = rng.shuffle(TEAMS.map(t => t.id).filter(id => id !== teamId)), first = rng.shuffle([teamId, ...o.slice(0, 7)]), seeds = o.slice(7);
  const r1 = [0, 1, 2, 3].map(i => ({ a: first[i * 2], b: first[i * 2 + 1] }));
  save.cup = { teamId, innings, level, round: 0, rounds: [r1], seeds, over: false }; persist();
}
export const CUP_ROUNDS = ['1回戦', '準々決勝', '準決勝', '決勝'];
export const cupGame = () => { const c = save.cup; return c.rounds[c.round].find(g => g.a === c.teamId || g.b === c.teamId); };
function cupResult(m) {
  const c = save.cup, g = cupGame(), sc = {}; m.sides.forEach(s => (sc[s.team.id] = s.score)); g.sa = sc[g.a]; g.sb = sc[g.b]; g.w = g.sa > g.sb ? g.a : g.b;
  const win = g.w === c.teamId; cupAdvance(c); if (!win) { c.out = true; while (!c.over) cupAdvance(c); }
  if (c.over && c.champion === c.teamId) { save.totals.cups++; save.bones += 120; if (!save.gold.includes(c.teamId)) save.gold.push(c.teamId); }
  return { win, champion: c.over && c.champion === c.teamId };
}
function cupAdvance(c) {
  const rng = new RNG();
  for (const g of c.rounds[c.round]) if (!g.w) { let r; do r = quickSim(rng, [g.a, g.b].map(id => buildTeam(id, { starter: c.round })), c.innings); while (r.winner < 0); [g.sa, g.sb] = r.score; g.w = r.winner ? g.b : g.a; }
  const w = c.rounds[c.round].map(g => g.w); if (w.length === 1) { c.over = true; c.champion = w[0]; return; }
  c.round++; c.rounds.push(c.round === 1 ? w.map((x, i) => ({ a: x, b: c.seeds[i] })) : Array.from({ length: w.length / 2 }, (_, i) => ({ a: w[i * 2], b: w[i * 2 + 1] })));
}
export { PLAYERS, clamp };
