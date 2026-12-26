const KEY = 'pugstadium.save.v1';
export const DEFAULTS = () => ({
  v: 1, seenTutorial: false, favTeam: 'fawn', bones: 0,
  settings: { bgm: 0.6, se: 0.8, assist: true, autoThrow: true, autoPitch: false, level: 'easy', innings: 3, time: 'day', fast: false, tall: true, gfx: '3d' },
  growth: {}, career: {}, owned: [], met: {}, teamRec: {}, beat: {}, uni: {}, gold: [], lineups: {}, trophies: {},
  totals: { games: 0, w: 0, l: 0, d: 0, hr: 0, slam: 0, sb: 0, so: 0, dp: 0, streak: 0, bestStreak: 0, scouts: 0, cups: 0, leagues: 0, derbyPlays: 0 },
  derby: { best: 0, dist: 0, who: null }, perfects: [], nohits: [], awards: [], league: null, cup: null,
});
function fill(d, s) { // 足りない項目を既定値で補う（古いセーブも読める）
  if (!s || typeof s !== 'object' || Array.isArray(s)) return d;
  const o = { ...d, ...s };
  for (const k in d) if (d[k] && typeof d[k] === 'object' && !Array.isArray(d[k])) o[k] = fill(d[k], s[k]); else if (Array.isArray(d[k]) && !Array.isArray(s[k])) o[k] = d[k];
  return o;
}
export function load() { try { return fill(DEFAULTS(), JSON.parse(localStorage.getItem(KEY))); } catch { return DEFAULTS(); } }
export const save = load();
/** 保存できないとき（プライベートモード等）は false。ゲームは続けられる */
export function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); return true; } catch { return false; } }
export function reset() { for (const k in save) delete save[k]; Object.assign(save, DEFAULTS()); persist(); }
export const exportSave = () => JSON.stringify(save);
export function importSave(text) { const s = JSON.parse(text); if (!s || s.v !== 1 || typeof s.settings !== 'object') throw new Error('セーブデータの形式が違います'); const f = fill(DEFAULTS(), s); for (const k in save) delete save[k]; Object.assign(save, f); persist(); }
