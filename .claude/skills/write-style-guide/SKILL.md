---
name: write-style-guide
description: ビアスタイルの解説（スタイルのページの本文・数値の幅・分類）を、BJCP などの資料で調べて data/styles/<名前>.yaml に書く。スタイルの解説を書く・増やす・量産する、と頼まれたときに使う。書いたあとの突き合わせは verify-beer-data（別のエージェントで行う）。
---

# スタイルの解説を書く

決まりの正は `docs/data-guide.md` の「スタイルの解説」「出典」。**書く前に読む。** どのスタイルをどの資料で書くかは `docs/style-guide-list.md`。形の見本は `data/styles/ipa.yaml`（総称は `data/styles/pilsner.yaml`）。

## 進め方

1. `docs/style-guide-list.md` で、出典を確かめる。「BJCP に自分のページがないもの」は、書かない
2. **資料を読む**（WebFetch）。1 スタイルにつき、BJCP のページを 1 回。間隔を空ける。**Brewers Association のもの（CraftBeer.com とスタイルのガイドライン）は、開かない・出典にしない**（利用規約のため。`docs/style-guide-list.md` の 4）。WebFetch は要約を返すので、頼む文に次を入れる
   - 節（Appearance・Aroma・Flavor・Mouthfeel・Characteristic Ingredients・Style Comparison）ごとに、**程度の言葉を原文の英語のまま**添えて、事実を箇条書きにすること
   - Vital Statistics、分類の番号と名前、Commercial Examples は、そのまま
   - 新しく登録するスタイルでは、Overall Impression・History・Comments の節も（`register` に使う）
3. **ファイルに書く**（`data/styles/<英語の名前>.yaml`）。`name` は、登録してある名前とぴったり同じに。新しく登録するスタイルは、`register` も書く（`docs/data-guide.md` の「新しいスタイルの登録」）
4. `dip data check`。不備は全部直す（サブエージェントでは `cd` が次のコールに残らず、dip が動かない。検査・取り込みは、呼び出した側がまとめて流す）
5. 書いた本人ではないエージェントが確かめる（`verify-beer-data`）→ 直す
6. `dip data check --links` → `dip data import --dry-run` → `dip data import`（手元の D1）。数値の食い違いは、まとめて tsubaki さんに渡す

## 本文の書き方

- **節ごとに、いちばんの特徴から書き出す。** 資料の文の順・語の並びを、そのまま訳さない。資料から事実を拾い終えたら、資料を離れて、「このスタイルを知らない人に、何から伝えるか」で組み立てる。資料にある細かな記述を、全部は入れない
- **書くのは、出典で確かめられることだけ。** 一般に知られていること（歴史、名前の由来）でも、開いたページになければ書かない
- 「です・ます」で、1 文を短く。横文字の並びより、飲んだときに分かる言葉で
- **程度の言葉を取り違えない**

  | 原文 | 書き方 |
  |---|---|
  | low／light | 弱い、軽い |
  | medium-low／medium（moderate）／medium-high | やや弱め／中くらい／やや強め |
  | none to low、low to none | ないか、あっても弱い |
  | up to moderate、medium at most | 強くても中くらいまで |
  | may、can、optional、sometimes | 〜こともある（あってもなくてもよい） |
  | often、frequently、commonly | よくある、多い（「こともある」にしない） |
  | usually、typically、generally | たいてい、ふつう |
  | a touch of、hint、slight | わずか、ほのか |

- `summary` は「◯◯とは、〜のビールです」。登録の名前と BJCP の名前の指す範囲が違うときは、「BJCP の分類でいう◯◯のもの」と書く
- `differences` は、BJCP の Style Comparison にあるものだけ。`style` は、登録してある名前（`docs/style-guide-list.md` の名前）。登録がないスタイルとの比較は、`faqs` で触れる
- **比べる向きを確かめる**（「A は B より苦い」を、逆にしない）
- `examples` は、資料に載っている名前のまま、4 つほど。醸造所の正式名と国は、資料にないので書かない
- `pairing`・`glassware`（合う料理、グラスと温度）は、書かない。使ってよい出典がない
- `faqs` は 2〜3 個。1 つは度数と苦味の目安。残りは、そのスタイルを調べる人が本当に迷うこと（似たスタイルとの違い、見た目の疑問）。本文の繰り返しだけの問いは作らない
- `specs` は、BJCP の Vital Statistics のまま。色（SRM）は整数しか書けないので、小数のもの（ケルシュの 3.5 など）は、`srm_min`・`srm_max` を両方とも書かない（丸めない）

- **直しが多かった所**（書く前に読む）
  - can・may・often・usually・somewhat・very・a bit を落とさない。幅（low to moderate）の片側を落とさない
  - 後味の話を味全体の話にしない。濃色と淡色など、種類で特徴が分かれるものは、取り違えない
  - ページにない理由づけ（「〜なので」「〜ためです」）を足さない
  - 「A と B の特徴を併せ持つ」という記述から、違いを作らない。似ている点として書く
  - 名前の意味や由来は書かない（サイトの既存の説明と食い違うことがある）
  - 出典にない案内（飲む量、原材料やアレルギーなど）を足さない
  - ボディの medium-full は「やや重め」。デコクションの説明は「もろみの一部を煮て戻す方法」

## 総称のスタイル

`docs/data-guide.md` の「総称のスタイル」。中のスタイルへの案内を中心にする。特徴の節は、中のスタイル全部に当てはまることだけを短く書き、なければ書かない。`specs` は書かない。中のスタイルどうしの違いと、登録のないスタイルの説明は `faqs` に入るので、`faqs` は 4〜5 個でよい。

## サブエージェントで動くときの決まり

- `dip` は動かないので試さない。上限は自分で守る（summary 200 文字、各節と faqs の答え 600 文字、differences の text 200 文字、faqs の質問 100 文字）。値に「: 」や先頭の記号を含む文は、引用符で囲む
- Bash は 1 コール 1 コマンド。curl・wget・rm は使えない。Web は WebFetch。git の操作はしない
- 担当のファイルだけを変える（同じ場所に、別のエージェントが書いている）

## まとめて書くとき

- 1 つのエージェントに 4 件まで。書く側と確かめる側を、別のエージェントに分ける
- 何件を、どのくらいの手間でやるかを tsubaki さんに伝えて、了承を取ってから始める
- 外のサービスへのリクエストに、tsubaki さんの名前・メールアドレス・プロジェクトの名前を入れない

## 報告に入れること

書いたファイル、資料が開けなかったもの、迷って決めた所（読み替え、範囲の違い）、書かなかった節とその理由。
