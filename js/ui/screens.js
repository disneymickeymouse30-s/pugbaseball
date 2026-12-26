import { h, btn, choice, dialog } from './dom.js';
import { save, persist, reset, exportSave, importSave } from '../core/storage.js';
import { bgm, jingle, se, volume } from '../core/audio.js';
import { TEAMS, teamById, uniOf, UNI_NAMES } from '../data/teams.js';
import { PLAYERS, SPECIALS, playerById, teamPlayers, overall, rank, STATS, COATS, defaultLineup } from '../data/players.js';
import { TROPHIES } from '../data/trophies.js';
import { POS, POS_NAME } from '../game/field.js';
import { PITCHES } from '../game/pitching.js';
import { LEVELS } from '../game/ai.js';
import { buildTeam } from '../game/team.js';
import * as P from '../game/progress.js';
import { MASCOT, MANAGER } from '../render/sprites.js';
import { facePic, bodyPic, emblemPic, livePic } from './art.js';
import { fmtAvg, fmtEra, fmtIp } from '../core/util.js';

const T = id => teamById[id];
const uniFor = p => (p.team ? uniOf(p.team, P.uniIndex(p.team)) : uniOf(save.favTeam, P.uniIndex(save.favTeam)));
const face = (p, rem = 4, mood, dim) => facePic(p, uniFor(p), rem, mood, dim);
const emb = (id, rem = 2) => emblemPic(T(id), rem);
const INN = [[3, '3回'], [6, '6回'], [9, '9回']], LV = Object.entries(LEVELS).map(([k, v]) => [k, v.name]), TIME = [['day', '昼'], ['dusk', '夕方'], ['night', 'ナイター']];

export class Screens {
  constructor(app) { this.app = app; }
  clear() { this.el?.remove(); this.el = null; }
  show(title, body, { back, foot, cls = '', music = 'menu' } = {}) {
    if (!this.app.attract) this.app.startAttract();
    this.clear(); bgm(music);
    this.el = h('div.screen', { class: cls }, h('header', {}, back && btn('◀ もどる', back, 'back small'), h('h1', {}, title), h('span.bones', { title: 'ほね' }, `ほね ${save.bones}`)), h('div.body', {}, body), foot && h('footer', {}, foot));
    this.app.root.append(this.el); return this.el;
  }

  // ───── タイトル・メニュー ─────
  title() {
    this.clear(); bgm('title');
    this.el = h('div.screen.title', { on: { click: () => { se('bark'); this.menu(); } } },
      h('div.logo', {}, h('span.ltop', {}, '全国パグ野球選手権'), h('h1', {}, [...'パグスタジアム！'].map((c, i) => h('span', { style: { '--i': i } }, c)))),
      h('div.heroes', {}, PLAYERS.filter(p => p.look.acc === 'none' && ['sparkle', 'round', 'wide'].includes(p.look.eyes)).filter((_, i) => [1, 9, 14, 24, 33].includes(i)).map((p, k) => facePic(p, uniFor(p), k === 2 ? 8 : 6, k % 2 ? 'normal' : 'happy'))),
      h('button.press', { type: 'button' }, 'タップしてスタート'));
    this.app.root.append(this.el);
  }
  menu() {
    const card = (t, d, f, c) => h('button.card', { type: 'button', class: c, on: { click: () => { se('ok'); f(); } } }, h('b', {}, t), h('span', {}, d));
    const L = save.league, C = save.cup;
    this.show('メニュー', h('div.menu', {},
      h('div.modes', {}, card('オープン戦', '好きなチームでCPUと対戦', () => this.setup('open'), 'c1 wide'), card('ペナントレース', L && !L.done ? `${L.day + 1}/${L.days.length}戦目 つづきから` : '全12球団のリーグ戦', () => this.league(), 'c2'), card('トーナメント', C && !C.over ? `${P.CUP_ROUNDS[C.round]} つづきから` : '負けたら終わり！', () => this.cup(), 'c3'), card('ホームラン競争', `90秒で何本？ 自己ベスト${save.derby.best}本`, () => this.derby(), 'c4'), card('エキシビション', '両チームもルールも自由', () => this.setup('exhibition'), 'c5')),
      h('div.subs', {}, [['チーム編成', () => this.lineup()], ['スカウト', () => this.scout()], ['選手図鑑', () => this.zukan()], ['球団図鑑', () => this.teams()], ['記録', () => this.records()], ['トロフィー', () => this.trophies()], ['あそびかた', () => this.tutorial()], ['設定', () => this.settings()]].map(([t, f]) => btn(t, f, 'sub')))), { back: () => this.title(), cls: 'home' });
    if (!save.seenTutorial) this.welcome();
  }
  async welcome() {
    save.seenTutorial = true; persist();
    const r = await dialog(this.app.root, 'ようこそ、監督！', h('div.talk', {}, facePic(MANAGER, uniOf('fawn', 0), 6), h('p', {}, 'はじめてなら、まず打撃練習でタイミングをつかむのがおすすめだワン。')), [['no', 'あとで', 'back'], ['how', 'あそびかた'], ['go', '打撃練習', 'gold']]);
    if (r === 'how') this.tutorial(); if (r === 'go') this.practice(() => this.menu());
  }

  // ───── チーム選び ─────
  teamGrid(sel, on, not) {
    const box = h('div.tgrid'), draw = s => box.replaceChildren(...TEAMS.map(t => h('button.tbtn', { type: 'button', class: t.id === s ? 'on' : '', disabled: t.id === not?.(), 'aria-pressed': t.id === s, style: { '--c': t.color }, on: { click: () => { se('tap'); draw(t.id); on(t.id); } } }, emb(t.id, 1.9), h('span', {}, t.name)))); draw(sel); box.redraw = draw; return box;
  }
  teamInfo(id) {
    const t = T(id), ps = teamPlayers(id).map(P.grow), avg = (a, k) => Math.round(a.reduce((s, p) => s + p[k], 0) / a.length), bat = ps.slice(0, 8), pit = ps.slice(11), v = [['打撃', avg(bat, 'meet')], ['長打', avg(bat, 'power')], ['機動', avg(bat, 'run')], ['守備', avg(bat, 'field')], ['投手', Math.round((avg(pit, 'control') + avg(pit, 'arm') + avg(pit, 'brk')) / 3)]], r = save.teamRec[id], u = P.uniIndex(id);
    return h('div.tinfo', {}, h('div.row', {}, emb(id, 3), h('div', {}, h('b', {}, t.name), h('small', {}, r ? `${r.w}勝${r.l}敗${r.d}分` : 'まだ使っていない'))), h('p', {}, t.trait), h('div.bars', {}, v.map(([n, x]) => bar(n, x))), h('div.row.pugs', {}, bat.slice(1, 5).map(p => bodyPic(p, uniOf(id, u), 3.4, 'front', 'stand'))),
      h('div', {}, h('small', {}, 'ユニフォーム'), choice([0, 1, 2].map(i => [i, UNI_NAMES[i], !P.uniUnlocked(id, i)]), u, i => { save.uni[id] = i; persist(); this.redraw?.(); }, 'ユニフォーム'), h('small.hint', {}, !P.uniUnlocked(id, 1) ? 'この球団で3勝するとビジター解放' : !P.uniUnlocked(id, 2) ? 'リーグかトーナメント優勝でゴールド解放' : '')));
  }
  setup(mode) {
    const S = save.settings, ex = mode === 'exhibition', c = { me: save.favTeam, op: TEAMS[(TEAMS.findIndex(t => t.id === save.favTeam) + 3) % 12].id, pick: 'me', first: 0, watch: false };
    if (!ex) c.op = TEAMS.filter(t => t.id !== c.me)[Math.floor(Math.random() * 11)].id;
    const info = h('div.panel.side'), vs = h('div.vs'), grid = this.teamGrid(c.me, id => { c[c.pick] = id; if (c.me === c.op) c.op = TEAMS.find(t => t.id !== c.me).id; draw(); }, () => (c.pick === 'op' ? c.me : null));
    const draw = () => { info.replaceChildren(this.teamInfo(c[c.pick])); vs.replaceChildren(...[['me', 'あなた'], ['op', 'あいて']].map(([k, l]) => h('button.vsb', { type: 'button', class: c.pick === k ? 'on' : '', on: { click: () => { se('tap'); c.pick = k; grid.redraw(c[k]); draw(); } } }, h('small', {}, ex && c.watch && k === 'me' ? '先攻側' : l), emb(c[k], 2), h('b', {}, T(c[k]).name)))); }; this.redraw = draw; draw();
    const opts = h('div.opts', {}, h('div', {}, h('small', {}, 'イニング'), choice(INN, S.innings, v => { S.innings = v; persist(); }, 'イニング')), h('div', {}, h('small', {}, 'つよさ'), choice(LV, S.level, v => { S.level = v; persist(); }, 'つよさ')), h('div', {}, h('small', {}, '時間帯'), choice(TIME, S.time, v => { S.time = v; persist(); }, '時間帯')), h('div', {}, h('small', {}, '順番'), choice([[0, '先攻'], [1, '後攻']], 0, v => (c.first = v), '順番'))), how = ex && h('div.row', {}, choice([[false, '自分で操作'], [true, 'CPU同士を観戦']], false, v => { c.watch = v; draw(); }, 'あそびかた'));
    this.show(ex ? 'エキシビション' : 'オープン戦', [h('div.col.grow', {}, vs, grid, how), info], { back: () => this.menu(), cls: 'split pick', foot: [opts, btn('試合開始！', () => this.go(mode, c), 'gold')] });
  }
  go(mode, c) {
    if (!c.watch) { save.favTeam = c.me; persist(); }
    const S = save.settings, me = P.myTeam(c.me, save.totals.games), op = buildTeam(c.op, { starter: Math.floor(Math.random() * 2) }); clash(me, op);
    const again = () => this.go(mode, c), quit = () => (this.app.startAttract(), this.setup(mode));
    this.app.play({ teams: c.first ? [op, me] : [me, op], side: c.watch ? -1 : c.first, innings: S.innings, level: S.level, time: S.time, onQuit: quit, onEnd: m => (c.watch ? this.result(m, null, 0, [['もう一度みる', again], ['メニューへ', () => this.menu(), 'gold']]) : this.result(m, P.finishMatch(m, c.first, mode), c.first, [['チームをかえる', () => this.setup(mode)], ['メニューへ', () => this.menu()], ['もう1試合！', again, 'gold']])) });
  }

  // ───── 試合結果 ─────
  result(m, r, side, buttons) {
    this.clear(); const w = m.winner, mv = playerById[m.mvp.id], l = m.mvp, won = r && r.won; jingle(!r || won ? 'win' : 'lose', 'menu');
    const n = Math.max(m.innings, m.inning), line = h('table.line', {}, h('tr', {}, h('th'), Array.from({ length: n }, (_, i) => h('th', {}, i + 1)), h('th', {}, '計'), h('th', {}, '安'), h('th', {}, '失')), m.sides.map((s, j) => h('tr', { class: j === w ? 'win' : '' }, h('td', {}, s.team.short), Array.from({ length: n }, (_, i) => h('td', {}, s.line[i] ?? (j === 1 && i < m.inning ? 'x' : ''))), h('td.t', {}, s.score), h('td', {}, s.hits), h('td', {}, s.errors))));
    const news = r ? [...(r.trophies.length ? [h('p.new', {}, 'トロフィー獲得：' + r.trophies.map(t => t.name).join('、'))] : []), ...r.unlocks.map(u => h('p.new', {}, '解放：' + u)), ...groupUps(r.ups).map(u => h('p', {}, u))] : [];
    if (r && r.trophies.length) setTimeout(() => se('trophy'), 700);
    if (r && m.perfect[side]) news.unshift(h('p.new', {}, '★ 完全試合達成！！ ★')); else if (r && m.noHit[side]) news.unshift(h('p.new', {}, '★ ノーヒットノーラン！ ★'));
    this.el = h('div.screen.result', {}, h('div.panel', {}, h('h1', { class: won ? 'won' : '' }, !r ? (w < 0 ? '引き分け' : `${m.sides[w].team.name}の勝ち`) : won ? (m.walkoff ? 'サヨナラ勝ち！' : '勝利！') : r.lost ? 'ざんねん…' : '引き分け'), line,
      h('div.row.top', {}, h('div.mvp', {}, facePic(mv, m.sides[l.side].team.uni, 6, 'happy'), h('div', {}, h('small', {}, 'この試合のMVP'), h('b', {}, l.name), h('span', {}, l.outs ? `${fmtIp(l.outs)}回 ${l.so}奪三振 ${l.ra}失点` : `${l.ab}打数${l.h}安打 ${l.hr ? l.hr + '本塁打 ' : ''}${l.rbi}打点`), m.winP && h('small', {}, `勝 ${m.winP.name}　負 ${m.loseP.name}${m.saveP ? `　S ${m.saveP.name}` : ''}`))),
        r && h('div.gain', {}, h('p.bone', {}, `ほね +${r.bones}`), h('div.news', {}, news.length ? news : h('p', {}, 'みんな経験値をもらった')))),
      h('div.row.end', {}, buttons.map(([t, f, c]) => btn(t, f, c || '')))));
    this.app.root.append(this.el);
  }

  // ───── ペナント ─────
  league(tab = 'rank') {
    const L = save.league; if (!L) return this.leagueNew();
    const st = P.standings(L), back = () => this.menu();
    const tabs = choice([['rank', '順位表'], ['stat', '個人成績'], ['res', L.done ? '表彰' : '日程']], tab, v => { cur = v; draw(); }, '表示'); let cur = tab; const pane = h('div.panel.scroll.grow');
    const draw = () => {
      if (cur === 'rank') pane.replaceChildren(h('table.tbl', {}, h('tr', {}, ['', '球団', '勝', '敗', '分', '勝率', '差', '得', '失'].map(x => h('th', {}, x))), st.map(t => h('tr', { class: t.id === L.teamId ? 'me' : '' }, h('td', {}, t.rank), h('td.l', {}, h('span.tn', {}, emb(t.id, 1.3), T(t.id).name)), [t.w, t.l, t.d, t.w + t.l ? (t.pct === 1 ? '1.000' : t.pct.toFixed(3).slice(1)) : '-', t.rank === 1 ? '-' : t.gb, t.rs, t.ra].map(x => h('td', {}, x))))));
      if (cur === 'stat') { const d = P.leaders(L), f = { avg: ['打率', l => fmtAvg(l.h, l.ab)], hr: ['本塁打', l => l.hr], rbi: ['打点', l => l.rbi], sb: ['盗塁', l => l.sb], w: ['勝利', l => l.w], era: ['防御率', l => fmtEra(l.er, l.outs)], so: ['奪三振', l => l.so] }; pane.replaceChildren(h('div.leaders', {}, Object.entries(f).map(([k, [n, g]]) => h('div', {}, h('h3', {}, n), d[k].map((l, i) => h('p', { class: l.team === L.teamId ? 'me' : '' }, h('i', {}, i + 1), h('span', {}, playerById[l.id].name, h('small', {}, T(l.team).short)), h('b', {}, g(l)))), !d[k].length && h('p', {}, 'まだ記録なし'))))); }
      if (cur === 'res') pane.replaceChildren(...(L.done ? L.titles.map(t => h('div.award', {}, face(playerById[t.id], 3.4, 'happy'), h('div', {}, h('small', {}, t.title), h('b', {}, playerById[t.id].name), h('span', {}, T(t.team).name)))) : L.days.slice(L.day, L.day + 8).map((d, i) => { const g = d.find(x => x.includes(L.teamId)), o = g.find(x => x !== L.teamId); return h('p.sched', {}, `第${L.day + i + 1}戦`, emb(o, 1.4), T(o).name, h('small', {}, g[0] === L.teamId ? '先攻' : '後攻')); })));
    }; draw();
    const side = h('div.panel.side');
    if (L.done) side.append(h('div.center', {}, emb(L.champion, 5), h('b', {}, `優勝 ${T(L.champion).name}`), h('p', {}, `あなたの${T(L.teamId).name}は${L.rank}位`), L.champion === L.teamId && h('p.new', {}, 'おめでとう！ゴールドユニフォーム解放')));
    else { const g = P.leagueGame(), o = g.find(x => x !== L.teamId), me = st.find(t => t.id === L.teamId); side.append(h('div.center', {}, h('small', {}, `第${L.day + 1}戦 / 全${L.days.length}戦　${L.innings}回制 ${LEVELS[L.level].name}`), h('div.row.vsrow', {}, emb(L.teamId, 3.2), h('b', {}, 'VS'), emb(o, 3.2)), h('b', {}, T(o).name), h('small', {}, `現在 ${me.rank}位（${me.w}勝${me.l}敗${me.d}分）`), btn('試合開始！', () => this.leaguePlay(), 'gold wide'), btn('おまかせで進める', () => { const r = P.skipLeagueDay(); if (L.done) { this.leagueEnd(); return; } this.league(cur); this.flash(`${T(r.g[0]).short} ${r.score[0]} - ${r.score[1]} ${T(r.g[1]).short}`); }, 'wide'))); }
    if (L.done) side.append(btn('新しいシーズン', () => this.leagueNew(), 'gold wide')); else side.append(btn('このシーズンをやめる', async () => { if ((await dialog(this.app.root, 'シーズンをやめる？', 'ここまでの順位と個人成績は消えます。', [['n', 'つづける'], ['y', 'やめる', 'red']])) === 'y') { save.league = null; persist(); this.leagueNew(); } }, 'back small'));
    this.show('ペナントレース', [h('div.col.grow', {}, tabs, pane), side], { back, cls: 'split' });
  }
  leagueNew() {
    const S = save.settings, c = { t: save.favTeam, r: 1 }, info = h('div.panel.side'), draw = () => info.replaceChildren(this.teamInfo(c.t)); this.redraw = draw; draw();
    const opts = h('div.opts', {}, h('div', {}, h('small', {}, '試合数'), choice([[1, '11試合'], [2, '22試合'], [3, '33試合']], 1, v => (c.r = v), '試合数')), h('div', {}, h('small', {}, 'イニング'), choice(INN, S.innings, v => { S.innings = v; persist(); }, 'イニング')), h('div', {}, h('small', {}, 'つよさ'), choice(LV, S.level, v => { S.level = v; persist(); }, 'つよさ')));
    this.show('ペナントレース', [h('div.col.grow', {}, h('p.lead', {}, '全12球団が総当たりで戦うリーグ戦。勝率1位が優勝！'), this.teamGrid(c.t, id => { c.t = id; draw(); })), info], { back: () => this.menu(), cls: 'split pick', foot: [opts, btn('開幕！', () => { save.favTeam = c.t; P.newLeague(c.t, c.r, S.innings, S.level); this.league(); }, 'gold')] });
  }
  leaguePlay() {
    const L = save.league, g = P.leagueGame(), side = g.indexOf(L.teamId), teams = g.map(id => (id === L.teamId ? P.myTeam(id, L.day) : buildTeam(id, { starter: L.day }))); clash(teams[side], teams[1 - side]);
    this.app.play({ teams, side, innings: L.innings, level: L.level, time: ['day', 'night', 'dusk'][L.day % 3], onQuit: () => this.league(), onEnd: m => this.result(m, P.finishMatch(m, side, 'league'), side, [['つぎへ', () => (L.done ? this.leagueEnd() : this.league()), 'gold']]) });
  }
  leagueEnd() { this.league('res'); jingle(save.league.champion === save.league.teamId ? 'win' : 'lose', 'menu'); if (save.league.champion === save.league.teamId) this.app.view.onEvent({ t: 'end' }); }

  // ───── トーナメント ─────
  cup() {
    const C = save.cup; if (!C) return this.cupNew();
    const cell = (g, k) => h('div.cc', { class: [g[k] === C.teamId ? 'me' : '', g.w && g.w !== g[k] ? 'lose' : ''].join(' ') }, emb(g[k], 1.5), h('span', {}, T(g[k]).short), g.w && h('b', {}, k === 'a' ? g.sa : g.sb));
    const bracket = h('div.panel.bracket.grow', {}, P.CUP_ROUNDS.map((n, i) => h('div.rd', {}, h('h3', {}, n), (C.rounds[i] || Array.from({ length: [4, 4, 2, 1][i] }, () => null)).map((g, j) => (g ? h('div.cg', {}, cell(g, 'a'), cell(g, 'b')) : h('div.cg.tba', {}, h('div.cc', {}, i === 1 ? `1回戦の勝者` : '？'), h('div.cc', {}, i === 1 && C.seeds[j] ? [emb(C.seeds[j], 1.5), h('span', {}, T(C.seeds[j]).short)] : '？')))))));
    const side = h('div.panel.side', {}, h('div.center', {}, C.over ? [emb(C.champion, 5), h('b', {}, `優勝 ${T(C.champion).name}`), h('p', {}, C.champion === C.teamId ? 'おめでとう！全国の頂点に立った！' : 'つぎこそ優勝だワン！'), btn('もう一度挑戦', () => this.cupNew(), 'gold wide')] : (() => { const g = P.cupGame(), o = g.a === C.teamId ? g.b : g.a; return [h('small', {}, `${P.CUP_ROUNDS[C.round]}　${C.innings}回制 ${LEVELS[C.level].name}`), h('div.row.vsrow', {}, emb(C.teamId, 4), h('b', {}, 'VS'), emb(o, 4)), h('b', {}, T(o).name), h('p', {}, T(o).trait), btn('試合開始！', () => this.cupPlay(o), 'gold wide'), btn('棄権する', async () => { if ((await dialog(this.app.root, '棄権する？', 'このトーナメントは終わりになります。', [['n', 'つづける'], ['y', '棄権する', 'red']])) === 'y') { save.cup = null; persist(); this.cupNew(); } }, 'back small')]; })()));
    this.show('トーナメント', [bracket, side], { back: () => this.menu(), cls: 'split' });
  }
  cupNew() {
    const S = save.settings, c = { t: save.favTeam }, info = h('div.panel.side'), draw = () => info.replaceChildren(this.teamInfo(c.t)); this.redraw = draw; draw();
    const opts = h('div.opts', {}, h('div', {}, h('small', {}, 'イニング'), choice(INN, S.innings, v => { S.innings = v; persist(); }, 'イニング')), h('div', {}, h('small', {}, 'つよさ'), choice(LV, S.level, v => { S.level = v; persist(); }, 'つよさ')));
    this.show('トーナメント', [h('div.col.grow', {}, h('p.lead', {}, '4回勝てば優勝。同点なら延長タイブレークで必ず決着！'), this.teamGrid(c.t, id => { c.t = id; draw(); })), info], { back: () => this.menu(), cls: 'split pick', foot: [opts, btn('抽選して出場！', () => { save.favTeam = c.t; P.newCup(c.t, S.innings, S.level); this.cup(); }, 'gold')] });
  }
  cupPlay(o) {
    const C = save.cup, side = C.round % 2, me = P.myTeam(C.teamId, C.round), op = buildTeam(o, { starter: C.round }); clash(me, op);
    this.app.play({ teams: side ? [op, me] : [me, op], side, innings: C.innings, level: C.level, tieBreak: true, time: ['day', 'day', 'dusk', 'night'][C.round], onQuit: () => this.cup(), onEnd: m => { const r = P.finishMatch(m, side, 'cup'); this.result(m, r, side, [['つぎへ', () => { this.cup(); if (r.cup.champion) { jingle('win', 'menu'); this.app.view.onEvent({ t: 'end' }); } }, 'gold']]); } });
  }

  // ───── ホームラン競争・練習 ─────
  derby() {
    const list = [...teamPlayers(save.favTeam).slice(0, 11), ...save.owned.map(id => playerById[id]).filter(p => p.pos)].map(P.grow).sort((a, b) => b.power - a.power); let cur = list[0];
    const box = h('div.pgrid'), info = h('div.panel.side'), draw = () => { box.replaceChildren(...list.map(p => h('button.pbtn', { type: 'button', class: p.id === cur.id ? 'on' : '', on: { click: () => { se('tap'); cur = p; draw(); } } }, face(p, 3.6), h('b', {}, p.name), h('small', {}, `パワー ${p.power}`)))); info.replaceChildren(h('div.center', {}, face(cur, 7), h('b', {}, cur.name), h('p', {}, '制限時間90秒。強振で柵の向こうへ！'), h('p', {}, `自己ベスト ${save.derby.best}本${save.derby.dist ? `　最長 ${save.derby.dist}m` : ''}`), h('small', {}, `※ ${T(save.favTeam).name}の選手から選べます`))); }; draw();
    this.show('ホームラン競争', [h('div.col.grow.scroll', {}, box), info], { back: () => this.menu(), cls: 'split', foot: [btn('打撃練習', () => this.practice(() => this.derby()), ''), btn('スタート！', () => this.derbyGo(cur), 'gold wide')] });
  }
  derbyGo(p) {
    const teams = [P.myTeam(save.favTeam), buildTeam(TEAMS.find(t => t.id !== save.favTeam).id)];
    this.app.derby({ batter: p, teams, seconds: 90, onQuit: () => this.derby(), onEnd: d => { const r = P.finishDerby(d); this.clear(); jingle(r.rec ? 'win' : 'lose', 'menu'); this.el = h('div.screen.result', {}, h('div.panel', {}, h('h1', { class: 'won' }, `${d.count}本！`), h('div.row', {}, face(p, 7, d.count ? 'happy' : 'sad'), h('div', {}, r.rec && h('p.new', {}, '自己ベスト更新！'), h('p', {}, `最長飛距離 ${d.best || '-'}m`), h('p', {}, `最多連発 ${d.maxStreak}連発`), h('p.bone', {}, `ほね +${r.bones}`), r.trophies.map(t => h('p.new', {}, 'トロフィー獲得：' + t.name)), groupUps(r.ups).map(u => h('p', {}, u)))), h('div.row.end', {}, btn('選手をかえる', () => this.derby()), btn('メニューへ', () => this.menu()), btn('もう一回！', () => this.derbyGo(P.grow(playerById[p.id])), 'gold')))); this.app.root.append(this.el); } });
  }
  practice(done) { const p = P.grow(teamPlayers(save.favTeam).slice(0, 8).reduce((a, b) => (b.power > a.power ? b : a))); this.app.derby({ batter: p, teams: [P.myTeam(save.favTeam), buildTeam(TEAMS.find(t => t.id !== save.favTeam).id)], seconds: 0, slow: true, time: 'day', onQuit: done, onEnd: done }); }

  // ───── 編成 ─────
  lineup(id = save.favTeam) {
    let l = JSON.parse(JSON.stringify(P.lineupOf(id))), sel = null; const free = () => save.owned.filter(x => !l.order.some(o => o.id === x) && !l.bench.includes(x) && !l.pitchers.includes(x));
    const G = x => P.grow(playerById[x]), store = () => { save.lineups[id] = l; persist(); };
    const at = s => (s[0] === 'o' ? l.order[s[1]].id : s[0] === 'f' ? s[1] : l[s[0] === 'b' ? 'bench' : 'pitchers'][s[1]]);
    const put = (s, v) => { if (s[0] === 'o') l.order[s[1]].id = v; else if (s[0] === 'b') l.bench[s[1]] = v; else if (s[0] === 'p') l.pitchers[s[1]] = v; };
    const tap = s => {
      if (!sel) { sel = s; return draw(); } const a = sel; sel = null; if (a[0] === s[0] && a[1] === s[1]) return draw();
      const pa = playerById[at(a)], pb = playerById[at(s)], pit = x => x[0] === 'p';
      if ((pit(a) && pb.pos !== 0) || (pit(s) && pa.pos !== 0) || (!pit(a) && a[0] !== 'f' && pb.pos === 0) || (!pit(s) && s[0] !== 'f' && pa.pos === 0)) { this.flash('投手と野手は入れかえできないワン'); return draw(); }
      if (a[0] === 'o' && s[0] === 'o') [l.order[a[1]], l.order[s[1]]] = [l.order[s[1]], l.order[a[1]]]; // 打順の入れ替え（守備位置ごと）
      else { const x = at(a), y = at(s); put(a, y); put(s, x); if (a[0] === 'f' || s[0] === 'f') { /* 押し出された選手はベンチ外へ。固有球団の選手なら控えに戻せるよう残す */ (save.reserve = save.reserve || {})[id] = [...new Set([...(save.reserve?.[id] || []), a[0] === 'f' ? y : x])]; } }
      se('ok'); store(); draw();
    };
    const row = (s, tag, sub) => { const p = G(at(s)); return h('button.lrow', { type: 'button', class: sel && sel[0] === s[0] && sel[1] === s[1] ? 'on' : '', on: { click: () => { se('tap'); tap(s); } } }, h('i', {}, tag), face(p, 2.4), h('b', {}, p.name), h('small', {}, sub ?? (p.pos === 0 ? `速${rank(p.arm)} 制${rank(p.control)} 変${rank(p.brk)} ス${rank(p.stamina)}` : `ミ${rank(p.meet)} パ${rank(p.power)} 走${rank(p.run)} 肩${rank(p.arm)} 守${rank(p.field)}`)), h('em', {}, overall(p))); };
    const box = h('div.lineup'), draw = () => {
      const res = (save.reserve?.[id] || []).filter(x => !l.order.some(o => o.id === x) && !l.bench.includes(x) && !l.pitchers.includes(x) && playerById[x].team === id), extra = [...free(), ...res];
      box.replaceChildren(h('div', {}, h('h3', {}, 'スタメン（打順）'), l.order.map((o, i) => row(['o', i], `${i + 1} ${POS[o.pos]}`)), h('p.hint', {}, '9番は投手が打ちます')), h('div', {}, h('h3', {}, '投手（上2匹が交代で先発）'), l.pitchers.map((_, i) => row(['p', i], i < 2 ? '先発' : '救援')), h('h3', {}, 'ひかえ'), l.bench.map((_, i) => row(['b', i], '控')), extra.length ? [h('h3', {}, 'スカウトしたパグ・登録外'), extra.map(x => row(['f', x], '外'))] : h('p.hint', {}, 'スカウトで仲間にしたパグをここから入れられます')));
    }; draw();
    this.show('チーム編成', [h('div.col.grow', {}, h('div.row.tabsline', {}, h('div.tline', {}, TEAMS.map(t => h('button.tmini', { type: 'button', class: t.id === id ? 'on' : '', 'aria-label': t.name, on: { click: () => { se('tap'); save.favTeam = t.id; persist(); this.lineup(t.id); } } }, emb(t.id, 2)))), h('b', {}, T(id).name)), h('div.scroll.grow', {}, box))], { back: () => this.menu(), foot: [h('span.hint', {}, '2匹を順にタップすると入れかわります'), btn('おすすめに戻す', () => { delete save.lineups[id]; if (save.reserve) delete save.reserve[id]; persist(); this.lineup(id); })] });
  }

  // ───── スカウト ─────
  scout() {
    const left = SPECIALS.length - save.owned.length, stage = h('div.stage', {}, left ? [face(SPECIALS.find(p => !save.owned.includes(p.id)), 8, 'normal', true), h('p', {}, `まだ見ぬスペシャルパグが${left}匹`)] : h('p', {}, '全員なかまにした！'));
    const go = btn(`スカウトに行く（ほね${P.SCOUT_COST}）`, async () => { const r = P.scout(); if (!r) return; go.disabled = true; stage.replaceChildren(bodyPic(MASCOT, uniOf(save.favTeam, 0), 9, 'front', 'cheer1'), h('p', {}, 'さがしています…')); se('bark'); await new Promise(f => setTimeout(f, 900)); if (!stage.isConnected) return; se('trophy'); this.scout(); this.el.querySelector('.stage').replaceChildren(face(r.p, 9, 'happy'), h('b', {}, `${r.p.name}が なかまになった！`), h('p', {}, r.p.note), h('small', {}, `${POS_NAME[r.p.pos]}　総合 ${overall(r.p)}　「チーム編成」で起用できます`)); r.trophies.forEach(t => this.flash('トロフィー獲得：' + t.name)); }, 'gold wide'); go.disabled = save.bones < P.SCOUT_COST || !left;
    this.show('スカウト', h('div.col.grow.center', {}, stage, h('p', {}, `もっている ほね：${save.bones}`), go, save.bones < P.SCOUT_COST && left ? h('small.hint', {}, '試合やホームラン競争、トロフィーで ほね がもらえます') : ''), { back: () => this.menu() });
  }

  // ───── 図鑑 ─────
  zukan(team = save.favTeam) {
    const list = team === 'sp' ? SPECIALS : teamPlayers(team), known = p => save.met[p.id] || save.owned.includes(p.id), info = h('div.panel.side'), box = h('div.pgrid'); let cur = list.find(known) || list[0];
    const draw = () => { box.replaceChildren(...list.map(p => h('button.pbtn', { type: 'button', class: p.id === cur.id ? 'on' : '', on: { click: () => { se('tap'); cur = p; draw(); } } }, face(p, 3.8, 'normal', !known(p)), h('b', {}, known(p) ? p.name : '？？？'), h('small', {}, known(p) ? POS_NAME[p.pos] : '未対戦')))); info.replaceChildren(known(cur) ? this.pcard(cur) : h('div.center', {}, face(cur, 7, 'normal', true), h('p', {}, cur.special ? 'スカウトで仲間にすると登録されます' : '試合で会うと登録されます'))); }; draw();
    const n = PLAYERS.filter(known).length;
    this.show(`選手図鑑 ${n}/${PLAYERS.length}`, [h('div.col.grow', {}, h('div.row.tabsline', {}, h('div.tline', {}, TEAMS.map(t => h('button.tmini', { type: 'button', class: t.id === team ? 'on' : '', 'aria-label': t.name, on: { click: () => { se('tap'); this.zukan(t.id); } } }, emb(t.id, 2))), h('button.tmini', { type: 'button', class: team === 'sp' ? 'on' : '', on: { click: () => { se('tap'); this.zukan('sp'); } } }, '★'))), h('div.scroll.grow', {}, box)), info], { back: () => this.menu(), cls: 'split' });
  }
  pcard(p0) {
    const p = P.grow(p0), g = save.growth[p.id] || { lv: 1, xp: 0 }, l = save.career[p.id], pit = p.pos === 0;
    return h('div.pcard', {}, h('div.row', {}, livePic(p, uniFor(p), 7.4, () => this.app.rot) || face(p, 6, 'normal'), h('div', {}, h('b', {}, p.name), h('small', {}, p.team ? T(p.team).name : 'スペシャルパグ'), h('small', {}, `${COATS[p.look.coat]}　背番号${p.num}`), h('small', {}, `${POS_NAME[p.pos]}　${p.throws === 'L' ? '左' : '右'}投${p.bats === 'L' ? '左' : '右'}打`), h('span.lv', {}, `Lv${g.lv}`, h('span.xp', {}, h('i', { style: { width: Math.min(100, (g.xp / P.needXp(g.lv)) * 100) + '%' } }))))), p.note && h('p', {}, p.note), h('div.bars', {}, STATS.filter(([k]) => pit || (k !== 'control' && k !== 'stamina')).map(([k, n]) => bar(n, p[k], p0[k])), pit && bar('変化球', p.brk, p0.brk), pit && h('small', {}, `得意球：${PITCHES[p.best].name}`)),
      l ? h('p.stat', {}, pit ? `通算 ${l.w}勝${l.l}敗${l.s}S 防御率${fmtEra(l.er, l.outs)} ${l.so}奪三振` : `通算 ${fmtAvg(l.h, l.ab)} ${l.hr}本 ${l.rbi}打点 ${l.sb}盗塁（${l.g}試合）`) : h('p.stat', {}, 'まだ通算記録はありません'));
  }
  teams() {
    let cur = save.favTeam; const info = h('div.panel.side'), draw = () => info.replaceChildren(this.teamInfo(cur), h('p', {}, `この球団に勝った数：${save.beat[cur] || 0}`)); this.redraw = draw; draw();
    this.show('球団図鑑', [h('div.col.grow', {}, this.teamGrid(cur, id => { cur = id; draw(); }), h('p.lead', {}, `勝ったことのある球団 ${Object.keys(save.beat).length}/12`)), info], { back: () => this.menu(), cls: 'split pick' });
  }

  // ───── 記録・トロフィー ─────
  records() {
    const t = P.careerTotals(), s = save.totals, all = Object.entries(save.career).map(([id, l]) => ({ id, ...l })), top = (n, f, v, q = () => true) => h('div', {}, h('h3', {}, n), all.filter(q).sort((a, b) => f(b) - f(a)).slice(0, 5).filter(l => f(l) > -99).map((l, i) => h('p', {}, h('i', {}, i + 1), h('span', {}, playerById[l.id]?.name), h('b', {}, v(l)))));
    const big = [['通算成績', `${s.w}勝 ${s.l}敗 ${s.d}分`], ['通算打率', fmtAvg(t.h, t.ab)], ['通算本塁打', t.hr], ['通算打点', t.rbi], ['通算勝利数（投手）', t.w], ['通算奪三振', t.so], ['通算盗塁', t.sb], ['防御率', fmtEra(t.er, t.outs)], ['最多連勝', s.bestStreak], ['満塁本塁打', s.slam], ['ホームラン競争', `${save.derby.best}本`], ['最長飛距離', `${Math.max(save.derby.dist, save.far || 0) || '-'}m`]];
    const rec = r => h('p', {}, `${r.date} ${T(r.team).name}（対${T(r.vs).name}・${r.inn}回）${r.p ? ' ' + playerById[r.p].name : ' 継投'}`);
    this.show('記録', h('div.scroll.grow.panel', {}, h('div.stats', {}, big.map(([n, v]) => h('div', {}, h('small', {}, n), h('b', {}, v)))), h('div.leaders', {}, top('打率（30打数以上）', l => l.h / l.ab, l => fmtAvg(l.h, l.ab), l => l.ab >= 30), top('本塁打', l => l.hr, l => l.hr, l => l.hr), top('打点', l => l.rbi, l => l.rbi, l => l.rbi), top('勝利', l => l.w, l => l.w, l => l.w)), h('h3', {}, `完全試合達成記録（${save.perfects.length}回）`), save.perfects.length ? save.perfects.map(rec) : h('p', {}, 'まだありません'), h('h3', {}, `ノーヒットノーラン（${save.nohits.length}回）`), save.nohits.map(rec), h('h3', {}, 'ペナントの個人タイトル'), save.awards.length ? h('div.awards', {}, save.awards.slice().reverse().map(a => h('div.award', {}, face(playerById[a.id], 3, 'happy'), h('div', {}, h('small', {}, a.title), h('b', {}, playerById[a.id].name), h('span', {}, `${T(a.team).name} ${a.date}`))))) : h('p', {}, 'ペナントレースを最後まで戦うと、最優秀選手賞・首位打者・本塁打王・最多勝などが決まります')), { back: () => this.menu() });
  }
  trophies() { const n = Object.keys(save.trophies).length; this.show(`トロフィー ${n}/${TROPHIES.length}`, h('div.scroll.grow', {}, h('div.trophies', {}, TROPHIES.map(t => h('div.trophy', { class: save.trophies[t.id] ? 'got' : '' }, h('i.cup'), h('div', {}, h('b', {}, t.name), h('small', {}, t.desc)))))), { back: () => this.menu() }); }

  // ───── あそびかた ─────
  tutorial(i = 0) {
    const u = uniOf('fawn', 0), bu = uniOf('kuro', 0), B = PLAYERS[2], F = PLAYERS[21], s = (p, un, f, po, r) => bodyPic(p, un, 7, f, po, r);
    const pages = [
      ['打つ', [s(F, bu, 'front', 'wind1'), s(B, u, 'side', 'swing2', 'bat')], ['ボールがホームに来た瞬間に「スイング」。', 'アシストONなら、ちぢむ輪が黄色になったときがベスト！', '早いと引っ張り、遅いと流し方向へ飛びます。']],
      ['打ち方を使い分ける', [s(B, u, 'side', 'bat', 'bat'), s(B, u, 'side', 'bunt', 'bat')], ['「強振」はホームランが出やすいけれど、当たりにくい。', '「バント」は走者を進めたいときに。', 'ボール球は「見送り」。4つでフォアボール！']],
      ['走る', [s(B, u, 'side', 'run0', 'run'), s(B, u, 'side', 'run2', 'run')], ['走塁は自動です。', '「進塁」でもう一つ先の塁へ、「帰塁」で戻ります。', '投球の前に「盗塁」を押すと、投球と同時にスタート。']],
      ['投げる', [s(F, bu, 'front', 'wind2'), s(F, bu, 'front', 'throw')], ['球種をえらび、マスでコースを決めて「投球」。', '★は得意球。すみをねらうと打たれにくい。', 'スタミナが減ったら、ポーズから投手交代！']],
      ['守る', [s(F, bu, 'side', 'dive'), s(F, bu, 'side', 'catch')], ['捕球もベースカバーも自動。送球先も自動で選びます。', '自分で決めたいときは、塁のボタンを先に押しておこう。']],
      ['ルールと、強くなる方法', [facePic(B, u, 7, 'happy'), bodyPic(MASCOT, u, 7, 'front', 'cheer1')], ['3アウトで攻守交代。同点なら延長戦（最大3回）。', '試合をすると選手がレベルアップし、「ほね」がもらえます。', 'ほね100本で、新しいパグをスカウト！']]];
    const [t, pics, text] = pages[i], last = i === pages.length - 1;
    this.show('あそびかた', h('div.panel.how.grow', {}, h('div.howpics', {}, pics), h('div', {}, h('h2', {}, `${i + 1}. ${t}`), text.map(x => h('p', {}, x)))), { back: () => this.menu(), foot: [h('span.hint', {}, `${i + 1} / ${pages.length}`), i > 0 && btn('まえへ', () => this.tutorial(i - 1)), last ? btn('打撃練習をする', () => this.practice(() => this.menu()), 'gold') : btn('つぎへ', () => this.tutorial(i + 1), 'gold')] });
  }

  // ───── 設定 ─────
  settings() {
    const S = save.settings, row = (l, c, d) => h('div.set', {}, h('span', {}, l, d && h('small', {}, d)), c), on = [[true, 'ON'], [false, 'OFF']], set = k => v => { S[k] = v; persist(); volume(S); };
    const vol = [[0, '切'], [0.3, '小'], [0.6, '中'], [1, '大']], near = v => vol.reduce((a, b) => (Math.abs(b[0] - v) < Math.abs(a[0] - v) ? b : a))[0];
    this.show('設定', h('div.panel.scroll.grow.setlist', {}, row('グラフィック', choice([['3d', '3D'], ['retro', 'レトロ']], S.gfx, async v => { S.gfx = v; persist(); await this.app.graphics(); this.settings(); if (v === '3d' && !this.app.cg) this.flash('この端末では3D表示を使えません'); }, 'グラフィック'), '動きが重いときや、ドット絵で遊びたいときは「レトロ」'), row('打撃アシスト', choice(on, S.assist, set('assist'), '打撃アシスト'), 'タイミングの輪を表示し、当たりやすくする'), row('送球オート', choice(on, S.autoThrow, set('autoThrow'), '送球オート'), 'OFFにすると自分で送球先を選ぶ'), row('投球おまかせ', choice(on, S.autoPitch, set('autoPitch'), '投球おまかせ'), 'CPUが代わりに投げてくれる'), row('テンポを速く', choice(on, S.fast, set('fast'), 'テンポを速く'), '投球中以外を早送り'), row('縦持ちのときは縦画面', choice(on, S.tall, v => { set('tall')(v); this.app.resize(); }, '縦持ちのときは縦画面'), 'OFFにすると、縦持ちでも横画面を回して表示'), row('BGM', choice(vol, near(S.bgm), set('bgm'), 'BGM')), row('効果音', choice(vol, near(S.se), v => { set('se')(v); se('crack'); }, '効果音')),
      row('セーブデータ', h('div.row', {}, btn('書き出す', () => { const a = h('a', { href: URL.createObjectURL(new Blob([exportSave()], { type: 'application/json' })), download: 'pugstadium-save.json' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }, 'small'), btn('読み込む', () => { const f = h('input', { type: 'file', accept: '.json,application/json' }); f.onchange = async () => { try { importSave(await f.files[0].text()); volume(save.settings); this.settings(); this.flash('読み込みました'); } catch { this.flash('読み込めないファイルです'); } }; f.click(); }, 'small'), btn('消す', async () => { if ((await dialog(this.app.root, 'ぜんぶ消しますか？', '選手の成長・記録・スカウトしたパグがすべて消えます。元に戻せません。', [['n', 'やめる'], ['y', '消す', 'red']])) === 'y') { reset(); volume(save.settings); this.title(); } }, 'small red')))), { back: () => this.menu() });
  }
  flash(t) { const e = h('div.flash', { role: 'status' }, t); this.app.root.append(e); setTimeout(() => e.remove(), 2400); }
}

function bar(n, v, base) { return h('div.bar2', {}, h('span', {}, n), h('span.track', {}, h('i', { style: { width: v + '%' }, class: 'r' + rank(v) })), h('b', { class: 'r' + rank(v) }, rank(v)), h('small', {}, v, base != null && v > base ? h('em', {}, `+${v - base}`) : '')); }
function groupUps(ups) { const m = new Map(); for (const u of ups) { const e = m.get(u.p.id) || { p: u.p, lv: 0, k: {} }; e.lv = Math.max(e.lv, u.lv); e.k[u.k] = (e.k[u.k] || 0) + 1; m.set(u.p.id, e); } return [...m.values()].map(e => `${e.p.name} Lv${e.lv}！ ${Object.entries(e.k).map(([k, n]) => `${P.statName(k)}+${n}`).join(' ')}`); }
/** ユニフォームの色が似ていたら相手をビジターに着替えさせる */
function clash(me, op) { const c = u => [1, 3, 5].map(i => parseInt(u.jersey.slice(i, i + 2), 16)), d = (a, b) => Math.hypot(...c(a).map((v, i) => v - c(b)[i])); if (d(me.uni, op.uni) < 110) { const alt = uniOf(op.id, 1); if (d(me.uni, alt) > d(me.uni, op.uni)) op.uni = alt; } }
export { defaultLineup };
