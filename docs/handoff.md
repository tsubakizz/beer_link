# 引き継ぎ：残りの作業（2026-12-29 時点）

別のセッションで続きを進めるためのまとめ。経過と判断の理由は `docs/renewal-plan.md`（「N の進み具合」）、動かし方は `README.md`、規約は `CLAUDE.md`。**作業の前に `CLAUDE.md` を読む。**

## いまの状態

- 作業ツリー：`beer_link-renewal/`（ブランチ `renewal`）。旧 `beer_link/` は触らない
- 段階 2・3・6・7・8・9 を、手元で作ってコミット済み（最後は `976b032`）。**push はしていない**
- 型の検査 0 errors／自動テスト 437 件／画面のテスト 178 件／`dip build`、すべて通っている
- 手元の D1：マイグレーション 0009 まで当ててある。旧版のデータ＋試作の 5 ブルワリー（ビール 12）＋5 スタイルの解説が入っている
- 検証用・本番には、段階 3 以降のものは出ていない（検証用は `/healthz` までの土台だけ）
- 直す前と後の画面写真：`tmp/shots/before/`・`tmp/shots/after/`（git には入れていない）
- `docs/todo.txt` は未追跡のメモ。触らない・コミットしない（段階 6 以降は、このメモを tsubaki さんの指示として進めた。プランの「6 の進み具合」）

## 進め方の決まり（抜粋。正は CLAUDE.md とグローバルの設定）

- 返答は日本語。コマンドは dip から（`dip check`・`dip test`・`dip e2e`・`dip data …`）。Bash は 1 コール 1 コマンド。dip にパイプを付けない
- `git add`・`git commit` 以外の git は `GIT_CONFIG_GLOBAL=/dev/null git …`
- curl・wget は使わない（Web は WebFetch・WebSearch）。Mac 側から localhost を叩かない（画面は `dip e2e`）
- ファイルは消せない（`rm` は拒否される。別の手段で代用しない）。push・デプロイ・検証用と本番の D1 への書き込み・secret は、tsubaki さんが行う
- tsubaki さんの開発サーバー（`beer_link_renewal-app-1`、localhost:4331）は止めない
- コミットは区切りごとに続けてよい（`feat: …`／`docs: …`、日本語、issue 番号なし）
- **量産や、サブエージェントを多く並べる作業は、規模を伝えて了承を取ってから**
- e2e の全部は、デプロイの直前だけ。ふだんは触った spec だけ

## A. こちら（Claude）で進められる作業

### A1. スタイルの本文の量産（了承が要る）

**1 回目の 8 件まで済み**（2026-12-29。下の「始める前に、やること」の 1・2 も済み。経過はプランの「7 の進み具合」）。残りは、BJCP に自分のページがあるもの 53 件と、総称 6 件（`docs/style-guide-list.md` のうち、`data/styles/` にファイルのないもの）。1 スタイルあたり約 5 万トークンかかった。次に何件流すかは、tsubaki さんと決める。

始める前に、やること：

1. **スキルにスタイルの手順を足す**（まだない。`.claude/skills/collect-beer-data/`・`verify-beer-data/` は、ブルワリーとビールだけ）。決まりの正は `docs/data-guide.md` の「スタイルの解説」。試作で分かった、手順に入れること：
   - 節ごとに、いちばんの特徴から書き出す。資料の文の順・語の並びを、そのまま訳さない（試作では、IPA の香りなどが資料の順をなぞっていて、書き直した）
   - 程度の言葉（moderate・optional・often・may・a touch of）を取り違えない。確かめる側には、原文の短い引用を取らせる（WebFetch は要約を返すので、1 回目は言い換えになる）
   - 銘柄は、資料に載っている名前のまま、数個だけ。醸造所の正式名と国は、資料にないので書かない
   - 料理・グラス・温度は、書かない（出典にしていた CraftBeer.com を、2026-12-29 に外した）
   - 出典の URL の形：`https://www.bjcp.org/style/2021/<番号>/<番号と記号>/<名前>/`
2. **総称のスタイルの書き方を決める**（ピルスナー、スタウト、ラガー、サワーエール、フルーツビール など）。1 つの分類に結べないので、数値（`specs`）は書かず、下のスタイルへの案内を中心にする案。「IPA」「ペールエール」は、いまの数値がアメリカンのものだったので、`summary` に「BJCP の分類でいう◯◯のもの」と書いて出した
3. **BJCP にないスタイルの出典を探す**（白ビールのような日本での呼び名、ペストリースタウト・コールドIPA のような新しいもの）。出典が見つからないものは、書かない

1 スタイルの流れ：`data/styles/<名前>.yaml` を書く（`name` は DB の名前とぴったり同じ。一覧は `seeds/beer-styles.csv` の name）→ `dip data check --links` → 書いた本人ではないエージェントが出典と突き合わせ → 直す → `dip data import --dry-run` → `dip data import`。数値の食い違いは「人が見て決めること」に出るので、まとめて tsubaki さんに渡す。

### A2. ブルワリーとビールの量産（了承が要る）

登録済み 65 件のうち、試作済みは 5 件（銚子ビール、スワンレイクビール、横浜ビール、大山Gビール、Brewlab.108）。残り 60 件で 200〜250 万トークンの見込み。新しいブルワリーを足すかも、tsubaki さんと決める。進め方はスキル（`collect-beer-data`・`verify-beer-data`）と `docs/data-guide.md`。Shopify の通販は続けて読むと 429 になる。大山Gビールの公式サイトは読めない（証明書）。

### A3. 文書の手入れ

- `README.md` の冒頭の「いまの状態」の節を、段階 8・9 に合わせて見直す（段階 7 までと、画面写真のコマンドは書いた。デザインと購入リンクの説明は、まだ足していない）
- `CLAUDE.md` の「Cloudflare R2 画像管理」の静的アセットの表：トップの 3 つの絵（一覧機能・レビュー機能・みんなで作る）は、もう使っていない
- プランの §7「こちらで仮に決めたこと」に、7〜9 で仮に決めたこと（下の C）を写す

### A4. デプロイの直前に

`dip check`・`dip test`・`dip e2e`（全部）・`dip build`。束に `yaml` が入っていないこと（`.cloudflare/output` の `.mjs` に `parseDocument` がない）。

### A5. 収益化

やることの一覧は `docs/monetization.md`（プログラムへの参加、GTM の設定、楽天の商品検索 API での引き当て、AdSense）。こちらで進められるのは、いまの URL がアフィリエイトの形かを数える（2-1-2）、引き当てのスクリプト（4-1。楽天の ID が要る）など。

### A6. そのあと（プランの §6 の 10、§8）

入れると決めたものだけ。まだ決めていない。

## B. tsubaki さんの側の作業

1. **確認**：`docs/todo.txt` を指示として扱ったこと。画面写真（before／after）でのデザインの確認。5 スタイルの本文の読み
2. **手元**：開発サーバーの立ち上げ直し（D1 に 0007〜0009 が当たったので）。`src/components/BreweryIcon.astro` を消す（どこからも使っていない）
3. **push**：beer-link の `renewal`。kiyo-chihiro の `main`・`main:staging`
4. **検証用**（`dip bash` の中で）：`node scripts/db.ts migrate --staging`（**0008 の `sqlite_sequence` の文が本物の D1 で通るかは、ここで初めて分かる**）→ `node scripts/db.ts import-legacy legacy/supabase-export.json --staging` → `node scripts/data.ts import --staging` → デプロイ
5. **secret など**：`RESEND_API_KEY`・`CONTACT_EMAIL`・`BETTER_AUTH_SECRET`、Google の OAuth クライアント、GitHub secret `CLOUDFLARE_ACCOUNT_ID`、本番の Access のアプリ
6. **本番の切り替え**（プランの §6 の 4・5）：本番の D1 への投入、ドメインの付け替え、Search Console
7. **計測**：GTM で、`shop_click`（カスタム イベント）を GA4 に送る設定。しないと、購入リンクのクリックの数は見えない
8. **管理画面で直すもの**：カタリナサワーの苦味の正しい値。BJCP と食い違う数値（合わせるなら）— ジャーマン・ピルスナーの色の上（DB 5、BJCP 4）、アイリッシュスタウトの度数の下（DB 4、BJCP 3.8）と IBU の下（DB 30、BJCP 25）
9. **読み直し**：プライバシーポリシーと利用規約の全文、制定日・更新日
10. `kiyo-chihiro-renewal/` の worktree の削除

## C. 決めてほしいこと

- 量産の規模と順番（A1・A2）
- BJCP に、利用の許可を問い合わせるか（いまは、本文は自作で、分類の番号と名前・数値の幅・事実だけを出典つきで使っている）
- 書体と見た目（§5.6 の 8）は、2026-12-29 に作り直した（プランの「8 の進み具合」の「書体と見た目の作り直し」）。画面を見て、直したい所があれば
- `@fontsource-variable/geist` は、もう使っていない。`dip npm uninstall @fontsource-variable/geist` で外せる
- 機械よけ（お問い合わせ・会員登録）
- アフィリエイト：いま入っている購入先の URL が、アフィリエイトの形か。見分けているのは、楽天（`hb.afl.rakuten.co.jp`・`a.r10.to`）・Amazon（`amzn.to`・`tag=` 付き）・A8.net・バリューコマース・もしも だけ（足すのは `src/lib/external-url.ts` の `isAffiliateUrl()`）。プログラムの規約が求める文言（Amazon アソシエイトの一文など）と、プライバシーポリシーにプログラムの名前を書くか
- こちらで仮に決めたこと（違っていたら直す）
  - 閉業・終売でも、購入リンクは自動では隠さない／ロゴは許可の記録が必須／英数字で始まる名前は名前の順／管理画面の見出しは「営業状況」／登録にないスタイルは `custom_style`
  - スタイルの解説は、1 つの JSON の列（`beer_styles.guide`）で、表の制約なし。ファイルが正で、管理画面では直せない
  - primary の色は、金色ではなく深い琥珀色（`#b45309`。金色だと、白地のリンクの文字が読めない）。secondary はホップの緑
  - トップの「特徴」の 3 枚の絵をやめて、文字だけの「できること」にした
  - クリックの計測は、GTM に送るだけ（自前の中継 `/out` は作らない）
  - 大山Gビールは、公式サイトが読めず、項目が少ない
