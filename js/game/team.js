import { playerById, defaultLineup } from '../data/players.js';
import { teamById, uniOf } from '../data/teams.js';

/** 試合に渡すチームを組み立てる。grow は選手 → 成長後の選手 */
export function buildTeam(teamId, { lineup, uni = 0, grow = p => p, starter = 0 } = {}) {
  const l = lineup || defaultLineup(teamId), t = teamById[teamId], get = id => grow(playerById[id]);
  const ps = l.pitchers.map(get), s = starter % Math.min(2, ps.length);
  const pitchers = [ps[s], ...ps.slice(2), ...ps.slice(0, 2).filter((_, i) => i !== s)];
  return { id: teamId, name: t.name, short: t.short, color: t.color, uni: uniOf(teamId, uni), order: l.order.map(o => ({ p: get(o.id), pos: o.pos })), bench: l.bench.map(get), pitchers };
}
