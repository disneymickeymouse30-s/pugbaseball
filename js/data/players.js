import { RNG, clamp } from '../core/util.js';
import { TEAMS } from './teams.js';

const NAMES = {
  kuro: 'クロマメ ゴマ ヨウカン コクトウ カカオ イカスミ クロワッサン ショウユ オハギ モカ キクラゲ ノリマキ タドン ビターチョコ スミゾー',
  fawn: 'ハヤテ スバル コメット ナガレ ホシゾー キナコ ビスケ キャラメル トースト マロン プラネ カスタード ミルクティ ハチミツ ピューン',
  dragon: 'リュウノスケ タツマル ヒノコ キバゾー ワサビ ゴウカ ジンジャー トウガラシ ラーユ チリペッパ カプサ マグマ ボルケーノ ウロコ ハバネロ',
  tiger: 'トラノスケ ガオタ シマシマ ササマル ツメゾー タケノコ ナスビ ブドウ スミレ プルーン シソマキ ムラサキ イモヨウカン カシス アンコ',
  giants: 'オオモリ ドッシリ デカプリン ドラヤキ ヤマモリ マンプク カツドン ダイフク モナカ ドンブリ マルタロウ ゴハン トンカツ オニギリ ビッグベン',
  hawks: 'ツバサ カゼマル ソラマメ クモスケ ソーダ ラムネ アオゾラ フウセン ヒューイ カイト プロペラ ポンポン タカノスケ サイダー グライダ',
  bay: 'サクラモチ モモタ イチゴ ピンキー ナミノスケ カモメ ミナト ベリー マカロン チェリー ロゼ ハマグリ イカリ モモカン ラズ',
  swallow: 'ツバクロ ミカン ユズ カボス スダチ キンカン マンゴー アンズ ビワ パパイヤ カボチャ ニンジン ピーチ デコポン ポンカン',
  carp: 'コイノスケ ニシキ シズク ミズタマ アメンボ メダカ アユ ドジョウ スイスイ カワセミ ササブネ ミナモ タキノボリ キンタロウ フナキチ',
  marine: 'ウミノスケ シオン パール サンゴ コンブ モズク ヒジキ ホタテ チクワ カマボコ ラッコ イソベ シラス トビウオ アオサ',
  fighters: 'ガッツ キアイ パンチ ゲンコツ ダッシュ ドリル ナックル コブシ トックン ハチマキ ドッコイ キック ネッケツ ファイヤ オウエン',
  lions: 'タテガミ ガブリ マッチャ レタス ブロッコ キャベツ メロン ウグイス キウイ ヨモギ ピスタ ズンダ ライム エダマメ パセリ',
};
export const COATS = { black: '黒パグ', fawn: 'フォーンパグ', silver: 'シルバーパグ', apricot: 'アプリコットパグ', white: '白パグ' };
export const STATS = [['meet', 'ミート'], ['power', 'パワー'], ['run', '走力'], ['arm', '肩力'], ['field', '守備力'], ['control', '制球力'], ['stamina', 'スタミナ']];
const EYES = ['round', 'round', 'sleepy', 'sparkle', 'angry', 'wide'];
const MOUTHS = ['flat', 'tongue', 'smile', 'fang', 'frown'];
const ACCS = ['none', 'none', 'none', 'none', 'glasses', 'headband', 'scar', 'bandaid', 'shades', 'mustache'];
const BODIES = ['normal', 'normal', 'slim', 'chubby', 'big'];
// 守備位置ごとの傾向
const POS_MOD = [
  { meet: -26, power: -24, run: -14, field: -2 },
  { arm: 9, field: 6, run: -12, meet: -4 }, { power: 10, run: -9, field: -3, arm: -4 }, { field: 9, run: 5, power: -8, meet: 3 },
  { power: 7, arm: 7, run: -4 }, { field: 11, arm: 5, run: 7, power: -7 }, { power: 7, meet: 3, field: -4 }, { run: 12, field: 6, arm: 2 }, { arm: 9, power: 4, meet: 2 },
];
const NUMBERS = [18, 2, 3, 4, 5, 6, 7, 8, 9];

function look(rng, coat, body) {
  return { coat, body, eyes: rng.pick(EYES), mouth: rng.pick(MOUTHS), acc: rng.pick(ACCS), wrinkle: rng.int(0, 2), ear: rng.int(0, 1) };
}

function build() {
  const list = [];
  for (const [ti, t] of TEAMS.entries()) {
    const rng = new RNG(7001 + ti * 977), names = NAMES[t.id].split(' ');
    // 0-7: 野手レギュラー（捕〜右） 8-10: 控え 11-14: 投手
    for (let i = 0; i < 15; i++) {
      const pitcher = i >= 11, pos = pitcher ? 0 : i < 8 ? i + 1 : rng.int(2, 8), pm = POS_MOD[pos];
      const lift = i < 8 ? 3 : pitcher ? 0 : -9; // 控えは少し弱い
      const s = {};
      for (const [k] of STATS) {
        let v = 54 + lift + rng.gauss(8) + (pm[k] || 0) + (t.mod[k] || 0) * ((k === 'control' || k === 'stamina') === pitcher || pitcher ? 1 : 0.9);
        if (!pitcher && (k === 'control' || k === 'stamina')) v = 24 + rng.gauss(8);
        if (pitcher && k === 'arm') v = 56 + rng.gauss(9) + (t.mod.armP || 0);
        if (pitcher && k === 'control') v += 3;
        if (pitcher && k === 'stamina') v += i < 13 ? 10 : -12;
        s[k] = Math.round(clamp(v, 5, 95));
      }
      const coat = rng.pick(t.coats), body = t.big && rng.chance(0.6) ? 'big' : rng.pick(BODIES);
      const lefty = rng.chance(0.3);
      list.push({
        id: `${t.id}${i}`, team: t.id, name: names[i], pos, num: pitcher ? [18, 11, 21, 47][i - 11] : i < 8 ? NUMBERS[pos] : [25, 33, 55][i - 8],
        bats: lefty ? 'L' : 'R', throws: pitcher && lefty ? 'L' : 'R', ...s,
        brk: Math.round(clamp(pitcher ? 54 + rng.gauss(10) + (t.mod.brk || 0) : 20, 5, 95)),
        best: rng.pick(['curve', 'slider', 'fork', 'shoot', 'straight']), look: look(rng, coat, body),
      });
    }
  }
  // スカウト・解放でしか会えないスペシャルパグ [名前, 役割, 毛色, 体格, アクセサリ, ひとこと, 能力(ミ/パ/走/肩/守/制/ス)]
  const SP = [
    ['キングパグ', 2, 'fawn', 'big', 'crown', '王冠より重いバットを振る', [74, 95, 38, 66, 60, 20, 30]],
    ['ニンジャパグ', 5, 'black', 'slim', 'ninja', '気づいたら二塁にいる', [72, 48, 97, 80, 94, 20, 30]],
    ['サムライパグ', 6, 'fawn', 'normal', 'topknot', '打球は一刀両断', [94, 72, 66, 70, 62, 20, 30]],
    ['ロボパグ', 0, 'silver', 'big', 'robot', '制球は誤差 0.1 ミリ', [30, 40, 30, 86, 60, 97, 94]],
    ['ウチュウパグ', 7, 'white', 'slim', 'antenna', '無重力キャッチの使い手', [70, 66, 90, 84, 92, 20, 30]],
    ['マジパグ', 0, 'black', 'slim', 'wizard', '消える魔球（本当は曲がるだけ）', [28, 24, 44, 72, 70, 82, 70]],
    ['オバケパグ', 3, 'white', 'normal', 'halo', '壁抜けはルール違反です', [78, 40, 88, 62, 88, 20, 30]],
    ['ハカセパグ', 1, 'silver', 'slim', 'glasses', '配球はすべて計算済み', [76, 58, 40, 88, 90, 20, 30]],
    ['アイドルパグ', 8, 'apricot', 'slim', 'ribbon', '歓声でパワーアップ', [84, 70, 78, 74, 72, 20, 30]],
    ['カイゾクパグ', 4, 'black', 'big', 'eyepatch', 'お宝はホームランボール', [66, 90, 48, 82, 64, 20, 30]],
    ['ユキパグ', 0, 'white', 'normal', 'scarf', '冷たいフォークを投げる', [26, 30, 40, 84, 66, 80, 86]],
    ['テンシパグ', 7, 'white', 'slim', 'halo', 'フライに届く羽つき（自称）', [80, 58, 94, 70, 88, 20, 30]],
    ['アクマパグ', 2, 'black', 'normal', 'horns', 'いたずらな流し打ち', [90, 82, 58, 60, 56, 20, 30]],
    ['コックパグ', 1, 'apricot', 'chubby', 'chef', 'ピッチャーの料理が得意', [70, 74, 32, 84, 82, 20, 30]],
    ['タンテイパグ', 5, 'fawn', 'normal', 'detective', 'サインを見破る名探偵', [82, 52, 74, 82, 90, 20, 30]],
    ['ヨコヅナパグ', 2, 'fawn', 'big', 'topknot', '走らない。打つから', [70, 98, 16, 70, 54, 20, 30]],
    ['ロッカーパグ', 0, 'black', 'slim', 'shades', '剛速球はロックだぜ', [32, 50, 52, 97, 52, 62, 80]],
    ['センニンパグ', 0, 'silver', 'slim', 'mustache', '球速は出ないが打てない', [30, 20, 20, 48, 74, 95, 88]],
    ['ベビーパグ', 3, 'apricot', 'slim', 'pacifier', '伸びしろしかない', [60, 40, 80, 50, 66, 20, 30]],
    ['ツキノパグ', 6, 'silver', 'normal', 'moon', 'ナイターで目が光る', [80, 86, 62, 72, 64, 20, 30]],
    ['タイヨウパグ', 8, 'apricot', 'big', 'headband', '情熱のレーザー送球', [74, 84, 64, 97, 78, 20, 30]],
    ['レインボーパグ', 7, 'white', 'normal', 'headband', '七色の打ち分け', [92, 78, 86, 72, 80, 20, 30]],
    ['プリンセスパグ', 3, 'white', 'normal', 'tiara', '優雅なダブルプレー', [86, 56, 76, 76, 95, 20, 30]],
    ['デンセツパグ', 4, 'fawn', 'normal', 'crown', '語りつがれる最強のパグ', [96, 96, 84, 90, 90, 20, 30]],
  ];
  SP.forEach(([name, pos, coat, body, acc, note, v], i) => {
    const rng = new RNG(99 + i), s = Object.fromEntries(STATS.map(([k], j) => [k, v[j]]));
    list.push({ id: `sp${i}`, team: null, special: true, name, pos, num: 77 + (i % 23), bats: i % 3 === 0 ? 'L' : 'R', throws: 'R', ...s, brk: pos === 0 ? 88 - (i % 5) * 3 : 20, best: rng.pick(['curve', 'slider', 'fork', 'shoot']), note, look: { ...look(rng, coat, body), acc } });
  });
  return list;
}
export const PLAYERS = build();
export const playerById = Object.fromEntries(PLAYERS.map(p => [p.id, p]));
export const SPECIALS = PLAYERS.filter(p => p.special);
export const teamPlayers = id => PLAYERS.filter(p => p.team === id);
export const overall = p => Math.round(p.pos === 0 ? (p.arm * 1.1 + p.control * 1.2 + p.stamina * 0.7 + p.brk) / 4 : (p.meet * 1.4 + p.power * 1.3 + p.run + p.arm * 0.6 + p.field * 0.7) / 5);
export const rank = v => (v >= 90 ? 'S' : v >= 78 ? 'A' : v >= 66 ? 'B' : v >= 54 ? 'C' : v >= 42 ? 'D' : v >= 30 ? 'E' : 'F');

/** 初期オーダー：足 → 巧打 → 強打の順に並べ、投手は 9 番 */
export function defaultLineup(teamId) {
  const all = teamPlayers(teamId), reg = all.slice(0, 8), left = reg.slice();
  const take = score => left.splice(left.indexOf(left.reduce((a, b) => (score(b) > score(a) ? b : a))), 1)[0];
  const o = [];
  o[3] = take(p => p.power * 1.3 + p.meet); o[2] = take(p => p.meet + p.power); o[0] = take(p => p.run * 1.3 + p.meet);
  o[4] = take(p => p.power); o[1] = take(p => p.meet + p.run * 0.5); o[5] = take(p => p.meet + p.power); o[6] = take(p => p.meet); o[7] = left[0];
  return {
    order: o.map(p => ({ id: p.id, pos: p.pos })), // 8 人。9 番は投手
    bench: all.slice(8, 11).map(p => p.id),
    pitchers: all.slice(11).map(p => p.id), // 先頭から先発ローテ 2 人 + 救援
  };
}
