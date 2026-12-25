// 球団名を変えたいときはこのファイルの name / short だけ直せばよい。
// id は保存データのキーなので、名前と合わなくなっても変えないこと。
// mod: 能力値の補正。合計がだいたい同じになるように調整してある。
const u = (jersey, sleeve, cap, brim, pants, ink, style = 'plain') => ({ jersey, sleeve, cap, brim, pants, ink, style });
export const TEAMS = [
  { id: 'kuro', name: 'クロパグス', short: 'クロ', color: '#3a3444', sub: '#f2c14e', trait: '強打者ぞろい。一発で試合をひっくり返す', mark: 'bone',
    mod: { power: 13, meet: -2, run: -7, field: -7, control: -6 }, coats: ['black', 'black', 'black', 'silver'],
    uni: [u('#3a3444', '#f2c14e', '#26212e', '#f2c14e', '#e8e2d4', '#f2c14e'), u('#f2ead8', '#3a3444', '#26212e', '#f2c14e', '#d8ccb4', '#3a3444', 'pin')] },
  { id: 'fawn', name: 'フォーンスターズ', short: 'フォン', color: '#1f8f86', sub: '#ffe9b8', trait: '俊足軍団。塁に出たらどんどん走る', mark: 'star',
    mod: { run: 18, power: -5, meet: 3, arm: -3 }, coats: ['fawn', 'fawn', 'fawn', 'apricot'],
    uni: [u('#fff4d8', '#1f8f86', '#1f8f86', '#ffe9b8', '#fff4d8', '#1f8f86', 'raglan'), u('#1f8f86', '#ffe9b8', '#14645e', '#ffe9b8', '#e6efe6', '#ffe9b8')] },
  { id: 'dragon', name: 'メラメラファイアーズ', short: 'メラ', color: '#2f8a3a', sub: '#ff7a3c', trait: '投手王国。少ない点を守り切る', mark: 'flame',
    mod: { control: 11, brk: 10, stamina: 7, armP: 6, power: -3, meet: 0 }, coats: ['fawn', 'silver', 'black', 'apricot'],
    uni: [u('#f4f4ea', '#2f8a3a', '#2f8a3a', '#ff7a3c', '#f4f4ea', '#2f8a3a', 'pin'), u('#2f8a3a', '#ff7a3c', '#1d5c27', '#ff7a3c', '#dfe6d6', '#fff2d6')] },
  { id: 'tiger', name: 'ツメトギーズ', short: 'ツメ', color: '#7a3fa8', sub: '#ffd9f0', trait: 'つなぐ野球。ミートのうまい曲者が並ぶ', mark: 'claw',
    mod: { meet: 12, power: -4, field: 1, run: -2 }, coats: ['fawn', 'black', 'apricot', 'silver'],
    uni: [u('#f6eefa', '#7a3fa8', '#7a3fa8', '#ffd9f0', '#f6eefa', '#7a3fa8', 'raglan'), u('#7a3fa8', '#532a74', '#532a74', '#ffd9f0', '#e6daf0', '#ffd9f0')] },
  { id: 'giants', name: 'しっぽマウンテンズ', short: 'しっぽ', color: '#8a5a34', sub: '#8fd3f4', trait: '大型パグ打線。鈍足だが飛距離は一級品', mark: 'tail', big: true,
    mod: { power: 13, arm: 7, run: -14, stamina: 5, meet: -1, field: -3 }, coats: ['fawn', 'apricot', 'fawn', 'silver'],
    uni: [u('#8fd3f4', '#8a5a34', '#8a5a34', '#8fd3f4', '#f4ecdc', '#5b3a1e'), u('#f4ecdc', '#8a5a34', '#5b3a1e', '#8fd3f4', '#f4ecdc', '#8a5a34', 'pin')] },
  { id: 'hawks', name: 'バウバウウイングス', short: 'バウ', color: '#3d8fd9', sub: '#ffffff', trait: '鉄壁の守備と強肩。エラーはしない', mark: 'wing',
    mod: { field: 17, arm: 11, power: 0, meet: 2, control: 3 }, coats: ['white', 'silver', 'fawn', 'black'],
    uni: [u('#ffffff', '#3d8fd9', '#3d8fd9', '#ffffff', '#ffffff', '#3d8fd9'), u('#3d8fd9', '#ffffff', '#27659e', '#ffffff', '#e4edf4', '#ffffff', 'raglan')] },
  { id: 'bay', name: 'ももいろアンカーズ', short: 'もも', color: '#f06a9b', sub: '#26305e', trait: '長打と笑顔のバランス型', mark: 'anchor',
    mod: { power: 6, meet: 5, control: 1 }, coats: ['apricot', 'white', 'fawn', 'black'],
    uni: [u('#ffe3ee', '#f06a9b', '#26305e', '#f06a9b', '#ffffff', '#26305e', 'pin'), u('#26305e', '#f06a9b', '#26305e', '#f06a9b', '#eceaf2', '#ffb7d2')] },
  { id: 'swallow', name: 'オレンジダッシュ', short: 'オレンジ', color: '#f08a24', sub: '#fff6e0', trait: '足と守りで相手をかき回す', mark: 'orange',
    mod: { run: 9, field: 8, meet: 2, power: -3 }, coats: ['apricot', 'apricot', 'fawn', 'white'],
    uni: [u('#fff6e0', '#f08a24', '#f08a24', '#fff6e0', '#fff6e0', '#c4600c'), u('#f08a24', '#fff6e0', '#b85c0a', '#fff6e0', '#f2e8d8', '#fff6e0', 'raglan')] },
  { id: 'carp', name: 'スイスイフィンズ', short: 'スイ', color: '#28b4c8', sub: '#f5d76e', trait: '機動力と巧打の全員野球', mark: 'fish',
    mod: { meet: 8, run: 9, power: -1, stamina: 2 }, coats: ['silver', 'fawn', 'white', 'black'],
    uni: [u('#eafcff', '#28b4c8', '#28b4c8', '#f5d76e', '#eafcff', '#14788a', 'raglan'), u('#28b4c8', '#f5d76e', '#14788a', '#f5d76e', '#e2eeee', '#fff8d8')] },
  { id: 'marine', name: 'ほらがいシェルズ', short: 'シェル', color: '#1d4f6e', sub: '#9ff0c8', trait: '針の穴を通す制球派投手陣', mark: 'shell',
    mod: { control: 15, brk: 6, field: 4, meet: 2, power: 1 }, coats: ['silver', 'silver', 'black', 'fawn'],
    uni: [u('#e6fff4', '#1d4f6e', '#1d4f6e', '#9ff0c8', '#e6fff4', '#1d4f6e', 'pin'), u('#1d4f6e', '#9ff0c8', '#123650', '#9ff0c8', '#dfeae8', '#9ff0c8')] },
  { id: 'fighters', name: 'ガッツナックルズ', short: 'ガッツ', color: '#d8362f', sub: '#2b2b33', trait: '根性とスタミナ。終盤に強い', mark: 'fist',
    mod: { stamina: 16, power: 5, arm: 3, field: -3, meet: 1 }, coats: ['fawn', 'black', 'apricot', 'fawn'],
    uni: [u('#d8362f', '#2b2b33', '#2b2b33', '#d8362f', '#f0ece8', '#fff0e8'), u('#f4efec', '#d8362f', '#d8362f', '#2b2b33', '#f4efec', '#d8362f', 'raglan')] },
  { id: 'lions', name: 'たてがみロアーズ', short: 'ロア', color: '#8abf2a', sub: '#5a3b1c', trait: '剛腕と剛打。粗いがハマれば手がつけられない', mark: 'mane',
    mod: { armP: 13, power: 8, control: -9, meet: -6, arm: 5 }, coats: ['apricot', 'fawn', 'white', 'silver'],
    uni: [u('#f4fbe0', '#8abf2a', '#8abf2a', '#5a3b1c', '#f4fbe0', '#5a3b1c', 'pin'), u('#8abf2a', '#5a3b1c', '#5a3b1c', '#8abf2a', '#eef0dc', '#3c2610')] },
];
export const GOLD_UNI = u('#ffd84a', '#fff6c8', '#c98a12', '#fff6c8', '#fff8dc', '#a05a00', 'raglan');
export const UNI_NAMES = ['ホーム', 'ビジター', 'ゴールド'];
export const teamById = Object.fromEntries(TEAMS.map(t => [t.id, t]));
export const uniOf = (teamId, i) => (i === 2 ? GOLD_UNI : teamById[teamId].uni[i] || teamById[teamId].uni[0]);
