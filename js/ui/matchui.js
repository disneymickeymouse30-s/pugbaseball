// 試合中の操作ボタン・スコアボード・メッセージ。命令は match.command() に渡すだけ。
import { h, btn, choice, dialog, pic } from './dom.js';
import { PITCHES, PITCH_KEYS } from '../game/pitching.js';
import { save, persist } from '../core/storage.js';
import { se, bgm, jingle, volume } from '../core/audio.js';
import { portrait } from '../render/sprites.js';
import { fmtAvg, clamp } from '../core/util.js';
import { overall, rank } from '../data/players.js';

export class MatchUI {
  constructor(app) {
    this.app = app; this.root = h('div', { id: 'hud' }); this.keys = e => this.key(e);
    this.sb = h('div.sb'); this.info = h('div.info'); this.msg = h('div.msg', { role: 'status', 'aria-live': 'polite' }); this.tip = h('div.tip'); this.left = h('div.ctl.l'); this.right = h('div.ctl.r'); this.timing = h('div.timing');
    this.root.append(this.sb, this.info, this.msg, this.tip, this.timing, h('button.pausebtn', { type: 'button', 'aria-label': 'ポーズ', on: { click: () => this.pause() } }, 'Ⅱ'), this.left, this.right);
    this.root.addEventListener('pointerdown', e => { if (e.target === this.root) this.m?.command('skip'); });
  }
  start(m, opt) { this.m = m; this.opt = opt; this.mode = null; this.sig = ''; this.isig = ''; this.msg.textContent = ''; this.tip.textContent = ''; this.app.root.append(this.root); addEventListener('keydown', this.keys); this.update(); }
  stop() { this.root.remove(); removeEventListener('keydown', this.keys); this.m = null; }

  /** 左上の表示が中央の投手に重ならない大きさまで縮める（ノッチや時計を避けて右へ寄るときに効く） */
  fit() {
    const W = this.root.clientWidth, cv = this.app.view.cv, w = Math.max(this.sb.offsetWidth, this.info.offsetWidth); if (!W || !w) return;
    if (this.app.tall) { // 縦画面：ポーズボタンの手前まで。表示の下からボタンの上までをカメラに伝える
      const H = this.root.clientHeight, rem = this.root.querySelector('.pausebtn').offsetWidth / 2.9, p = this.root.querySelector('.pausebtn').offsetLeft;
      this.root.style.setProperty('--fit', clamp((p - this.sb.offsetLeft - rem * 0.7) / this.sb.offsetWidth, 0.5, 1).toFixed(3));
      const foot = H - this.right.offsetTop - this.right.offsetHeight, low = this.m?.derby ? this.sb : this.info; this.app.view.band((low.offsetTop + low.offsetHeight + rem * 0.3) / H, 1 - (rem * 13 + foot) / H); return;
    }
    const s = clamp((W / 2 - 48 * (W / cv.width) - this.sb.offsetLeft) / w, 0.6, 1); this.root.style.setProperty('--fit', s.toFixed(3));
  }

  // ───── ボタン ─────
  /** 押した瞬間に反応するボタン */
  act(label, cls, fn, key) { return h('button.act', { type: 'button', class: cls, on: { pointerdown: e => { e.preventDefault(); this.vib(8); fn(e); }, keydown: e => { if (e.key === 'Enter') fn(e); }, contextmenu: e => e.preventDefault() } }, h('b', {}, label), key && h('small', {}, key)); }
  vib(n) { try { navigator.vibrate?.(n); } catch { } }
  cmd(t, a) { this.m.command(t, a); }

  modeOf() {
    const m = this.m, s = m.state; if (m.over || s === 'intro' || s === 'change') return 'none';
    if (m.play && m.play.hr && !m.derby) return 'none';
    if (m.humanBats) return m.derby ? 'derby' : s === 'live' ? (m.play.kind === 'hit' || m.stealing ? 'run' : 'bat') : m.play && s === 'call' ? 'none' : 'bat';
    if (m.humanFields) return s === 'live' || s === 'flight' ? 'field' : m.humanPitches && s === 'ready' ? 'pitch' : 'none';
    return 'none';
  }
  setMode(mode) {
    this.mode = mode; this.root.dataset.mode = mode; this.since = performance.now(); const L = [], R = [], c = (t, a) => () => this.cmd(t, a), pc = matchMedia('(hover:hover) and (pointer:fine)').matches, k = s => (pc ? s : null);
    // 直前のボタン連打が別の操作に化けないよう、切り替え直後は少しだけ受け付けない
    const guard = f => () => { if (performance.now() - this.since > 420) f(); };
    if (mode === 'bat' || mode === 'derby') {
      R.push(h('div.batpad', {}, this.act('強振', 'red mid', c('swing', 'power'), k('X')), this.act('スイング', 'big gold', c('swing', 'normal'), k('Space')), mode === 'bat' && this.act('バント', 'blue sm', c('swing', 'bunt'), k('C'))));
      if (mode === 'bat') L.push(h('div.stack', {}, (this.stealBtn = this.act('盗塁', 'green sm', c('steal'), k('S'))), this.act('見送り', 'gray mid', () => { this.cmd('take'); this.toast('じっくり見る'); }, k('V'))));
    } else if (mode === 'run') {
      L.push(this.act('帰塁', 'blue mid', guard(c('back')), k('←'))); R.push(this.act('進塁', 'green big', guard(c('advance')), k('→')));
    } else if (mode === 'field') {
      const b = (n, t, cl, key) => this.act(t, 'base ' + cl, () => { this.cmd('throw', n); this.right.querySelectorAll('.base').forEach(x => x.classList.toggle('sel', x.classList.contains(cl))); }, k(key));
      R.push(h('div.diamond', {}, b(2, '2塁', 'b2', '↑'), b(3, '3塁', 'b3', '←'), b(1, '1塁', 'b1', '→'), b(4, '本塁', 'b4', '↓'), h('span.dlabel', {}, '送球')));
    } else if (mode === 'pitch') {
      const p = this.m.pick, best = this.m.def.pitcher.p.best;
      const types = h('div.types', { role: 'group', 'aria-label': '球種' }, PITCH_KEYS.map((q, i) => this.act([PITCHES[q].short, best === q ? '★' : ''].join(''), 'type ' + q, () => { this.cmd('type', q); this.selType(); se('tap'); }, k(i + 1))));
      this.types = types; L.push(types);
      this.dot = h('i.dot'); const pad = h('div.course', { 'aria-label': 'コース', on: { pointerdown: e => { e.preventDefault(); pad.setPointerCapture(e.pointerId); this.aim(e, pad); }, pointermove: e => { if (e.buttons || e.pressure > 0) this.aim(e, pad); } } }, h('div.zone', {}, Array.from({ length: 9 }, () => h('i'))), this.dot);
      R.push(pad, this.act('投球', 'big red', c('pitch'), k('Space'))); this.placeDot(p); setTimeout(() => this.selType());
    }
    this.left.replaceChildren(...L); this.right.replaceChildren(...R); this.updateTip();
  }
  selType() { this.types?.querySelectorAll('.type').forEach(b => { const on = b.classList.contains(this.m.pick.type); b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on); }); }
  aim(e, pad) { const [x, y] = this.app.localPoint(e, pad); this.cmd('aim', [(x - 0.5) * 3.2, (0.5 - y) * 3.2]); this.placeDot(this.m.pick); }
  placeDot(p) { this.dot.style.left = (p.x / 3.2 + 0.5) * 100 + '%'; this.dot.style.top = (0.5 - p.y / 3.2) * 100 + '%'; }

  key(e) {
    if (!this.m || this.app.paused || e.repeat && !/Arrow/.test(e.key)) return; const m = this.m, k = e.key, c = e.code; let used = true;
    if (k === 'Escape' || c === 'KeyP') return void this.pause();
    if (this.mode === 'bat' || this.mode === 'derby') { if (c === 'Space' || c === 'KeyZ') this.cmd('swing', 'normal'); else if (c === 'KeyX') this.cmd('swing', 'power'); else if (c === 'KeyC') this.cmd('swing', 'bunt'); else if (c === 'KeyV') this.cmd('take'); else if (c === 'KeyS') this.cmd('steal'); else used = false; }
    else if (this.mode === 'pitch') {
      const d = { ArrowLeft: [-0.4, 0], ArrowRight: [0.4, 0], ArrowUp: [0, 0.4], ArrowDown: [0, -0.4] }[k];
      if (d) { this.cmd('aim', [m.pick.x + d[0], m.pick.y + d[1]]); this.placeDot(m.pick); } else if (/^[1-5]$/.test(k)) { this.cmd('type', PITCH_KEYS[k - 1]); this.selType(); } else if (c === 'Space' || c === 'KeyZ') this.cmd('pitch'); else used = false;
    } else if (this.mode === 'field') { const b = { ArrowRight: 1, ArrowUp: 2, ArrowLeft: 3, ArrowDown: 4 }[k]; if (b) this.right.querySelector('.b' + b)?.dispatchEvent(new PointerEvent('pointerdown')); else used = false; }
    else if (this.mode === 'run') { if (k === 'ArrowRight' || c === 'KeyD') this.cmd('advance'); else if (k === 'ArrowLeft' || c === 'KeyA') this.cmd('back'); else used = false; }
    else if (c === 'Space' || k === 'Enter') this.cmd('skip'); else used = false;
    if (used) e.preventDefault();
  }

  // ───── 表示 ─────
  update() {
    const m = this.m; if (!m) return; const mode = this.modeOf(); if (mode !== this.mode) this.setMode(mode);
    const box = [this.root.clientWidth, this.sb.offsetWidth, this.info.offsetWidth, this.sb.offsetLeft, this.root.clientHeight, this.info.offsetHeight, this.app.tall].join(); if (box !== this.box) { this.box = box; this.fit(); }
    if (this.stealBtn && this.mode === 'bat') { const ok = m.canSteal() && !m.stealing && m.state !== 'flight'; if (this.stealBtn.disabled === ok) this.stealBtn.disabled = !ok; }
    if (m.derby) {
      const t = m.practice ? '練習' : Math.ceil(m.left), sig = [t, m.count, m.best].join(); if (sig === this.sig) return; this.sig = sig;
      this.sb.replaceChildren(h('div.derby', {}, h('span', {}, m.practice ? '打撃練習' : `のこり ${t}秒`), h('b', {}, `${m.count}本`), h('span', {}, m.best ? `最長 ${m.best}m` : '')), !m.practice && h('div.bar', {}, h('i', { style: { width: (m.left / m.total) * 100 + '%' } }))); return;
    }
    const R = m.state === 'live' ? m.play.r.filter(r => !r.out && !r.scored).map(r => Math.round(r.pos)) : m.bases.map((b, i) => b && i + 1).filter(Boolean);
    const liveOuts = Math.min(3, m.state === 'live' ? m.play.outsNow : m.outs), sig = [m.inning, m.half, m.balls, m.strikes, liveOuts, m.sides[0].score, m.sides[1].score, R].join();
    if (sig !== this.sig) {
      this.sig = sig; const lamps = (l, n, on, c) => h('div.lamp', {}, h('span', {}, l), Array.from({ length: n }, (_, i) => h('i', { class: i < on ? c : '' })));
      this.sb.replaceChildren(
        h('div.inn', {}, m.inning > m.innings ? '延長' : '', h('b', {}, m.inning), '回', h('em', {}, m.half ? '裏' : '表')),
        h('div.sc', {}, m.sides.map((s, i) => h('div', { class: i === m.half && !m.over ? 'atk' : '' }, h('i.chip', { style: { background: s.team.color } }), h('span', {}, s.team.short), h('b', {}, s.score)))),
        h('div.cnt', {}, lamps('B', 3, m.balls, 'g'), lamps('S', 2, m.strikes, 'y'), lamps('O', 2, liveOuts, 'r')),
        h('div.dia', { 'aria-label': 'ランナー' }, [2, 3, 1].map(b => h('i', { class: 'd' + b + (R.includes(b) ? ' on' : '') }))));
    }
    const b = m.batter, p = m.def.pitcher, en = Math.round(p.energy / 5), is = [b.id, p.p.id, en, m.box[b.id]?.pa, m.state === 'change'].join();
    if (is !== this.isig) {
      this.isig = is; const l = m.box[b.id] || {}, car = save.career[b.id];
      this.info.replaceChildren(h('div.who', {}, h('span.tag', {}, `${m.off.bat + 1}番`), h('b', {}, b.name), h('small', {}, l.pa ? `${l.ab}打数${l.h}安打` : car && car.ab > 9 && m.humanBats ? `通算${fmtAvg(car.h, car.ab)}` : `ミ${rank(b.meet)} パ${rank(b.power)} 走${rank(b.run)}`)),
        h('div.who', {}, h('span.tag.p', {}, '投手'), h('b', {}, p.p.name), h('span.sta', { title: 'スタミナ' }, h('i', { style: { width: en * 5 + '%', background: en > 9 ? '#6ad06a' : en > 5 ? '#ffc83c' : '#ff5a4a' } }))));
    }
  }
  updateTip() {
    const m = this.m; if (m.humanBats && (this.mode === 'bat' || this.mode === 'derby') && (m.practice || save.totals.games < 2)) this.tip.textContent = m.assist ? '輪が黄色になった瞬間にスイング！' : 'ボールがホームに来る直前にスイング！';
    else if (this.mode === 'pitch' && save.totals.games < 2) this.tip.textContent = '球種 → コース → 投球！'; else if (this.mode === 'run' && save.totals.games < 2) this.tip.textContent = '走塁はオート。もう一つ狙うなら「進塁」'; else if (this.mode === 'field' && save.totals.games < 2) this.tip.textContent = '守備はオート。送球先を選ぶこともできるよ'; else this.tip.textContent = '';
  }
  toast(text, big) { this.msg.className = 'msg'; void this.msg.offsetWidth; this.msg.textContent = text; this.msg.className = 'msg show ' + (big ? 'large' : 'small') + (text.length > 9 ? ' long' : ''); }

  onEvent(e) {
    const m = this.m, mine = m.humanBats || m.derby;
    switch (e.t) {
      case 'msg': this.toast(e.text, !e.small); break;
      case 'half': if (!m.derby) { this.toast(`${e.inning}回${e.half ? '裏' : '表'} ${m.off.team.name}の攻撃`, true); bgm('game'); } break;
      case 'batter': { const c = m.humanBats && m.bases.filter(Boolean).length >= 2; bgm(c ? 'chance' : 'game'); break; }
      case 'windup': se('windup'); break; case 'pitch': se('pitch'); break; case 'swing': se('swing'); break; case 'mitt': se('mitt'); break;
      case 'hit': se(e.q > 0.72 ? 'crack' : 'hit'); if (m.humanBats) this.vib(e.q > 0.72 ? 35 : 15); break;
      case 'tip': se('tip'); break; case 'strike': se('strike'); break; case 'ball': se('ball'); break; case 'land': se('bounce'); break; case 'wall': se('wall'); break;
      case 'catch': se('catch'); if (e.dive) { this.toast('ダイビングキャッチ！', true); se('cheerS'); } break; case 'throw': se('throw'); break; case 'error': se('error'); break; case 'out': se('out'); break; case 'steal': this.toast('走った！'); break;
      case 'stolen': se('safe'); if (mine) se('cheerS'); break; case 'walk': se('safe'); break; case 'hbp': se('tip'); se('error'); if (mine) this.vib(60); break; case 'strikeout': se('out'); if (!m.humanBats) se('cheerS'); break;
      case 'homerun': this.toast('ホームラン！！', true); se('cheerL'); jingle('homerun', m.derby ? 'chance' : 'game'); this.vib([40, 40, 80]); break;
      case 'run': se('cheer'); break; case 'result': if (e.hit && e.hit < 4) se('safe'); break;
      case 'timing': { const a = Math.abs(e.e), t = e.e < 0 ? 'はやい' : 'おそい'; this.timing.className = 'timing'; void this.timing.offsetWidth; this.timing.textContent = a < 0.28 ? 'ジャスト！' : a < 0.6 ? `すこし${t}` : t; this.timing.className = 'timing show ' + (a < 0.28 ? 'just' : e.e < 0 ? 'early' : 'late'); break; }
      case 'start': if (!m.derby) jingle('start', 'game'); else bgm('chance'); break;
    }
  }

  // ───── ポーズ ─────
  async pause() {
    if (this.app.paused || !this.m || this.m.over) return; const m = this.m; this.app.paused = true; se('tap');
    const S = save.settings, sw = (k, label, on) => h('label.set', {}, h('span', {}, label), choice([[true, 'ON'], [false, 'OFF']], S[k], v => { S[k] = v; persist(); on(v); }, label));
    const items = [['go', 'つづける', 'gold']];
    if (!m.derby && m.humanFields && m.state === 'ready' && m.def.pen.length) items.unshift(['pit', '投手交代']); if (!m.derby && m.humanBats && m.state === 'ready' && !m.pitchNo && m.off.bench.length) items.unshift(['ph', '代打']);
    items.unshift(['quit', m.derby ? 'やめる' : '試合をやめる', 'back']);
    const body = h('div.setlist', {}, sw('assist', '打撃アシスト（タイミングの輪・当たりやすさ）', v => (m.assist = v)), !m.derby && sw('autoThrow', '送球オート', v => { m.autoThrow = v; }), !m.derby && sw('autoPitch', '投球おまかせ', v => { m.autoPitch = v; this.mode = null; }), sw('fast', 'テンポを速く', () => { }), sw('tall', '縦持ちのときは縦画面', () => this.app.resize()), h('label.set', {}, h('span', {}, '音'), choice([[1, 'ON'], [0, 'OFF']], S.bgm || S.se ? 1 : 0, v => { S.bgm = v ? 0.6 : 0; S.se = v ? 0.8 : 0; volume(S); persist(); }, '音')));
    const r = await dialog(this.app.root, 'ポーズ', body, items);
    if (r === 'quit') { const y = await dialog(this.app.root, 'やめますか？', 'この試合の記録は残りません。', [['no', 'つづける'], ['yes', 'やめる', 'red']]); this.app.paused = false; if (y === 'yes') this.opt.onQuit(); return; }
    if (r === 'pit' || r === 'ph') {
      const list = r === 'pit' ? m.def.pen : m.off.bench, side = r === 'pit' ? 1 - m.half : m.half;
      const n = await dialog(this.app.root, r === 'pit' ? 'だれに代える？' : `${m.batter.name}の代打は？`, '', [[-1, 'やめる', 'back'], ...list.map((p, i) => [i, h('span.pickp', {}, pic(portrait(p, m.sides[side].team.uni), 3), h('span', {}, p.name, h('small', {}, `総合${overall(p)} ${r === 'pit' ? `制${rank(p.control)} 肩${rank(p.arm)}` : `ミ${rank(p.meet)} パ${rank(p.power)}`}`)))])]);
      if (n >= 0) { if (r === 'pit') m.changePitcher(side, n); else m.pinchHit(side, n); this.isig = ''; this.mode = null; }
    }
    this.app.paused = false;
  }
}
export { clamp };
