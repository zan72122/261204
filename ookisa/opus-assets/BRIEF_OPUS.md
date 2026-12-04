# おおきさくらべ Opus 5.5 版 実装ブリーフ

## 仕様（他の版と同一）
リポジトリ内の `ookisa/opus-assets/BRIEF.md` と `ookisa/opus-assets/STYLE_FIX.md` が仕様書です。まず両方を読んでください。
要点：5歳児向け。2つのものをタップし、大きい方が小さい方の何倍かを視覚的に表現する。大きさの観点は 高さ／横幅／面積／体積 の4種（自動選択＋切替可）。「まほうの星」で非現実の描写（ものがものの上に乗る）から現実の描写（タワーが揺れて崩れる、下の人が怒る、水はビシャーと一体化する等）へ切り替える。文字に頼らない。正確な操作を要求しない。グロテスク・寄生虫の描写は禁止。失敗は優しく直せる形に。開始60秒以内に大きな変化を見せる。

## この版の作り方（素材先入れ方式）
- アイテムの絵は、リポジトリ内 `ookisa/opus-assets/` にある29品の実物写真風・背景透過WebPを必ず使うこと。**コードで部品を組み立てた3Dモデルや、ベタ塗りイラストでアイテムを描かないこと。**
- 「目の前にあるような存在感」は素材の質感で担保する。あなたの仕事は、配置・スケーリング（実寸比）・影・光のなじませ・物理と動きで「現実の振る舞い」を作ること。特に現実パート（崩れる／揺れる／怒る／水が一体化する／転がる／潰れる／溶ける等）は、材質ごとの動きと効果（粒子・波紋・湯気など）で質を出すこと。
- 描写スタイルの大枠は STYLE_FIX.md のとおり：「目の前にあるような存在感は必須。その上で、比較対象ごとに描写スタイルを毎回変える」。語彙リストから場面ごとに選ぶのはあなた自身。背景や光は場面に合わせてコード側で作ってよい。
- 実装先：このリポジトリ（zan72122/261204）の `ookisa/opus/` フォルダ。相対パスで完結する静的Webアプリにし、GitHub Pages のサブパス配信でそのまま動くこと。素材へは `../opus-assets/<id>.webp` を参照する。
- 完了したら、場面ごとに選んだ語彙の一覧を `ookisa/opus/STYLES.md` に残し、プッシュして報告すること。

## アイテム表（id / 名前 / 幅m / 高さm / 奥行m / 体積m3 / 材質 / 種別）
素材ファイルは `<id>.webp`。
ant あり 0.008/0.0045/0.004 living animal
block つみき 0.05 rigid object
pudding プリン 0.09/0.07 soft food
apple りんご 0.085/0.09 round food
cup コップのみず 0.07/0.1 liquid object
icecream アイス 0.16 melty food
ball ボール 0.25 round object
cat ねこ 0.45/0.32 living animal
bucket バケツのみず 0.32/0.3 liquid object
teddy くまのぬいぐるみ 0.4 soft object
balloon ふうせん 0.5 floaty object
dog いぬ 0.65/0.5 living animal
futon おふとん 2/0.45 soft object
girl おんなのこ 1.1 living person
bathtub おふろ 1.5/0.6 liquid object
man おとこのひと 1.7 living person
car くるま 4.4/1.6 rigid vehicle
elephant ぞう 5.5/3.2 living animal
bus バス 11/3.1 rigid vehicle
giraffe きりん 5 living animal
dino きょうりゅう 10/5 living animal
house おうち 9/7.5 rigid building
whale くじら 24/6 living animal
shinkansen しんかんせん 25/3.7 rigid vehicle
pool プール 25/1.5 liquid object
rocket ロケット 53 rigid vehicle
dome とうきょうドーム 216/56 rigid building
tower とうきょうタワー 333 rigid building
fuji ふじさん 38000/3776 rigid nature
（幅・奥行の詳細が必要なら Fable 版リポジトリ zan72122/261204-ookisa の js/catalog.js に全値がある）
