# パグスタジアム！ 設計書

## 方針
- 素の HTML / CSS / JavaScript（ES Modules）。ビルド工程・外部通信なし。3D 描画用の three.js だけ `vendor/` に同梱。
- **試合ロジック（`js/game`）は DOM / Canvas / 音に触れない。** 状態を持ち、`step(dt)` で進み、
  出来事を `events` に積むだけ。描画・音・UI はそれを読む。だから Node だけで試合を丸ごと検証できる。
- 人間も CPU も同じ命令（`match.command()`）を使う。CPU だけの特別ルールは作らない。
- 物理はメートル・秒。描画時に 1m = 5.1px へ変換する。

## ファイル構成
```
index.html / css/style.css / manifest.webmanifest / sw.js
js/main.js            起動・画面サイズ・メインループ
js/core/util.js       乱数・数学
js/core/storage.js    LocalStorage（セーブデータの既定値と補完）
js/core/audio.js      8bit 音源（WebAudio で BGM・効果音を合成）
js/data/teams.js      12 球団（色・ロゴ・特徴）
js/data/players.js    選手 204 匹（能力・見た目）
js/data/trophies.js   実績
js/game/team.js       オーダー → 試合用チーム
js/game/field.js      球場の寸法・フェンス
js/game/physics.js    打球の物理・軌道予測
js/game/pitching.js   球種・制球・球の通り道
js/game/batting.js    タイミング → 打球
js/game/play.js       インプレー（守備・送球・走塁・アウト判定）
js/game/ai.js         CPU の配球・打撃・盗塁・継投
js/game/match.js      試合進行（カウント・回・得点・成績・延長）
js/game/derby.js      ホームラン競争／打撃練習
js/game/quicksim.js   ペナントの他球場の試合を高速計算
js/game/progress.js   経験値・解放・記録・リーグ戦・トーナメント
js/render/sprites.js  パグのドット絵（コードで描画）
js/render/stadium.js  球場と観客席
js/render/view.js     カメラ・選手・ボール・演出（レトロ表示）
js/render3d/view3d.js 3D 表示。View を継承し、選手の位置と姿勢はそのまま使って描画だけ差し替える
js/render3d/pug.js    立体のパグと姿勢
js/render3d/park.js   立体の球場・観客・照明
js/render3d/studio.js メニュー・図鑑用にパグと球団マークを撮影する
js/ui/art.js          メニューの絵の窓口（3D／レトロの切り替え）
vendor/three.min.js   three.js 0.188.0 から使う部品だけを esbuild でまとめたもの
fonts/mplus-rounded*  M PLUS Rounded 1c からゲーム内の文字だけを抜き出したもの（文字を増やしたら作り直す）
js/ui/dom.js          DOM ヘルパー
js/ui/screens.js      タイトル・メニュー・図鑑・編成など
js/ui/matchui.js      試合中の操作ボタンとスコアボード
tests/                Node 標準テストランナー / Playwright 通しテスト
```

## 試合の状態遷移
```
ready → windup → flight ─┬─ call（見逃し・空振り）──┐
                         ├─ live（インプレー）──────┤
                         └─ live（盗塁）───────────┤
      ┌────────────────────────────────────────────┘
      ├─ ready（次の球・次の打者）
      ├─ change（攻守交代）→ ready
      └─ over（試合終了）
```

## 打撃
スイングの早い・遅いが打球方向に、ズレの小ささが打球速度と角度に効く。ミートは
当たる時間幅、パワーは最高速度を決める。あとは物理演算任せで、ヒットかどうかは守備との競争で決まる。

## 守備・走塁
打球の軌道を先読みし、全員の到達時間を比べて一番早い選手が追う。残りはベースカバーと後詰め。
送球先は「走者の到達時間」と「ボールの到達時間」の差で決める。走者も同じ見積もりを（誤差つきで）
使って進塁を判断するので、クロスプレーが自然に生まれる。
