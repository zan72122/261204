# _render ― モックアップ画像の生成スクリプト（ゲーム実装ではありません）

`../images/*.png` を描き出すためだけの静止画レンダラです。操作・判定・進行などのゲームロジックは含みません。
three.js の3Dシーンを headless Chromium で 1 枚ずつ撮影しています。フィードバックを受けて画像を描き直すときに使います。

```bash
npm install
node serve.js &            # http://localhost:8765 で静的配信
./render.sh s1-a s5-b      # ../images/s1-a.png などを上書き
node shoot.js s5-a /tmp/preview.png 1194 834   # 半分の解像度で試し撮り
```

- シーンとカメラの定義: `src/scenes.js`（各案の cam / 光 / スタイル / ポスト処理）
- 部屋と機械とコード: `src/room.js`, `src/parts.js` ／ 猫と家族: `src/cat.js` ／ 庭と木: `src/garden.js`
- スタイル（real / clay / paper）と水彩・紙ポスト処理: `src/mat.js`, `src/post.js`
- Playwright と Chromium が必要です（SwiftShader の WebGL2 で動きます）
