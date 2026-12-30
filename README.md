# Beer Link

クラフトビールの図鑑とレビューのサイト（beer-link.com）。Astro で作り、Cloudflare Workers で配信する。データは D1、画像は R2 に置く。

## いまの状態

**作り直しの途中**（このブランチ `renewal`）。本番はまだ、`main` ブランチの Next.js 版（Worker `beer-link-production`、Supabase）が出ている。

- **公開までの手順（検証用 → 本番の切り替え）：[docs/release-steps.md](./docs/release-steps.md)**
- 改修の計画と進み具合：[docs/renewal-plan.md](./docs/renewal-plan.md)。残りの作業：[docs/handoff.md](./docs/handoff.md)
- **作るものは、手元で一通り出来ている**：公開のページ、会員の機能（ログイン、レビュー、お気に入り、マイページ、申請）、管理画面、集めたデータの取り込み、スタイルの解説、デザイン、購入リンクの広告の印とクリックの計測
- **データ**：65 ブルワリー、ビール 330 本ほど、スタイル 111 件の解説（`data/`）。手元の D1 に入っている
- 検証用（`https://staging.beer-link.com`。Access で閉じてある）に出してあるのは、土台まで（2026-12-27）
- 見た目：色は DaisyUI のテーマ（深い琥珀色・ホップの緑・濃い茶色）、画像のないビールはグラスの絵、ロゴのないブルワリーは名前を組んだラベル。決まりは `CLAUDE.md` の「HTML はサーバーで描く」
- 購入先のリンク：`ShopLinks.astro` だけで出す。アフィリエイトの URL には「PR」の印が付き、クリックは GTM の `shop_click` で数える。やることの一覧は [docs/monetization.md](./docs/monetization.md)
- 旧 Next.js 版のコードは、参照用に `legacy/` に移してある（[legacy/](#legacy)）

## 動かす

Docker と [dip](https://github.com/bibendi/dip) があれば動く。Node と Cloudflare の CLI（`cf`）は、コンテナの中に入っている。dip のコマンドは `dip.yml` にあり、どれも `docker compose run --rm …` を呼ぶだけ。

```bash
dip provision   # 初回：イメージを作り、依存を入れる
dip db seed     # 手元の D1 に表を作り、マスターデータ（都道府県）を入れる
dip up          # 開発サーバー（http://localhost:4331）。止めるのは dip down
dip ls          # 使えるコマンドの一覧
```

- 依存（`node_modules`）と、手元の D1・R2 のデータ（`.cloudflare/state`）は、コンテナ側のボリュームにある（`beer_link_renewal_…`）。`package.json` を変えたら `dip npm install`。Dockerfile を変えたら `dip compose build`
- 生成した型（`.astro/`、`.cloudflare/types/`）は Mac 側に出る。エディタは、これを読んで binding（`env.DB` など）の型を知る
- ポートは 4331（開発サーバー）と 4332（画面のテスト）。旧 beer_link（3000）・kiyo-chihiro（4321）・grammar_drill（5173）と重ならない番号にしてある
- ホストで直接動かす場合は Node 22.23.4 以上が要る（コンテナは Node 26。スクリプトは `.ts` を Node でそのまま動かす）

## コマンド

| コマンド | すること |
|---|---|
| `dip up` | 開発サーバー（`cf dev` → `astro dev`。workerd の上で動き、D1・R2 は手元のシミュレーション） |
| `dip db generate --name <名前>` | テーブルの定義（`src/lib/db/schema/`）と `migrations/` の差から、新しいマイグレーションを作る（[テーブルを変える](#テーブルを変える)） |
| `dip db migrate` | `migrations/` の、まだ当てていない分を手元の D1 に当てる |
| `dip db seed` | 当ててから、マスターデータ（`src/lib/db/master.ts`。いまは都道府県）を入れる。何度流しても同じ結果になる。ほかのデータには触れない |
| `dip db sample` | 当ててから、マスターデータと、画面のテスト用の見本データ（`tests/fixtures/sample-data.ts`。作りもの）を入れる。手元だけ。`dip e2e` が、始めるときに自分で流す |
| `dip db import-legacy <ファイル> [--dry-run]` | 旧版（Supabase）から取り出したデータを入れる（[旧版のデータを入れる](#旧版のデータを入れる)） |
| `dip data check [--links]` | 集めたデータのファイル（`data/breweries/*.yaml` と、スタイルの解説の `data/styles/*.yaml`）を確かめる。通信しない。`--links` を付けると、書いてある URL が開くかも見る（[データを集めて入れる](#データを集めて入れる)） |
| `dip data import [--dry-run] [--overwrite-specs]` | 確かめてから、手元の D1 にあるものと突き合わせて、足りないものを入れる。`--dry-run` は、何をするかを出すだけ。`--overwrite-specs` は、食い違うスタイルの数値を、ファイルに合わせる |
| `dip test` | 自動テスト（vitest） |
| `dip e2e` | 画面のテスト（Playwright）。初回は `dip compose build e2e` でブラウザ入りのイメージを作る。時間がかかるので、検証用・本番に出す前にだけ流す |
| `dip e2e -- --grep @shots` | 主なページの画面写真を、スマホと PC の幅で撮る（`tmp/shots/current/`。git には入れない）。見た目を直す前と後を並べて見るため。ふだんの `dip e2e` では流れない |
| `dip check` | binding の型を作り直してから、型の検査（`astro check`。テストとスクリプトも見る） |
| `dip build` | 本番向けのビルド。検証用は `dip build --mode staging` |
| `dip og-image` | SNS 用の画像（`public/og-image.png`）を作り直す（[書体・計測のタグ・SNS 用の画像](#書体計測のタグsns-用の画像)）。見た目を変えたときだけ |
| `dip cf <引数>` | Cloudflare の CLI をそのまま実行する（例：`dip cf d1 list`） |
| `dip npm <引数>` | npm をそのまま実行する（例：`dip npm install`） |
| `dip bash` | コンテナのシェル |

## 構成

| 場所 | 内容 |
|---|---|
| `astro.config.mjs` | Astro の設定。全ページを、リクエストのたびに Worker で描く（`output: "server"`） |
| `cloudflare.config.ts` | Worker の設定（名前、ドメイン、binding）。`--mode` で、手元・検証用・本番を切り替える |
| `drizzle.config.ts` | drizzle-kit の設定。マイグレーションを作るのにだけ使う |
| `src/lib/db/schema/` | **テーブルの定義**（Drizzle）。ここが「いまの形」の正 |
| `migrations/` | D1 のマイグレーション。定義から機械的に作る。`meta/` は drizzle-kit の記録（前の形）。どちらも手で直さない |
| `src/pages/` | ページ。`admin/` は管理画面、`media/` は手元と検証用で画像を配る道、`login`・`register`・`logout`・`mypage`・`submit/` と `beers/<番号>/review`・`favorite` は会員の機能、`api/auth/callback/` は Google から帰ってくる所 |
| `src/middleware.ts` | Access で閉じている所の入り口（検証用はサイト全体、本番は `/admin`）。JWT を確かめる（`src/lib/access.ts`）。ログインしている会員を読んで、ページに渡す（`Astro.locals.user`） |
| `src/layouts/`・`src/styles/` | ページの枠と、スタイル（Tailwind 4 ＋ DaisyUI 5。旧版の `globals.css` を持ってきた） |
| `src/lib/` | 処理。下の表 |
| `scripts/db.ts` | D1 の準備（マイグレーションを作る・当てる、マスターデータを入れる、旧版のデータを入れる） |
| `scripts/data.ts` | 集めたデータのファイルを確かめて、D1 に取り込む |
| `data/breweries/` | **集めたデータ**（ブルワリーとビール）。1 ブルワリーが 1 ファイル（YAML）。書き方は `docs/data-guide.md` |
| `data/styles/` | **スタイルの解説**（ページの本文、分類、数値の幅）。1 スタイルが 1 ファイル（YAML） |
| `scripts/og-image.ts` | SNS 用の画像を作る（HTML を Chromium で描いて撮る） |
| `tests/` | テスト。`unit/`（Node）・`worker/`（workerd と D1・R2）・`e2e/`（Playwright） |
| `public/` | そのまま配る静的なファイル（`favicon.ico`、SNS 用の画像 `og-image.png`） |
| `seeds/` | ビアスタイルの CSV（旧版から。移行のときに使う） |
| `docs/` | 公開までの手順（`release-steps.md`）、改修の計画（`renewal-plan.md`）、残りの作業（`handoff.md`）、データの書き方（`data-guide.md`）、収益化（`monetization.md`） |
| `legacy/` | 旧 Next.js 版のコードの写し（git には入れない。[legacy/](#legacy)） |

`src/lib/` のおもなもの：

| ファイル | 内容 |
|---|---|
| `cloudflare-resources.ts` | Worker・D1・R2 の名前と id、付けるドメイン、画像を配るドメイン、Access の設定。Cloudflare 上で作ったら、ここに書く |
| `site.ts` | サイトの名前・URL・説明文、title の形（`pageTitle`）、計測のタグを読み込むかどうか（`gtmIdFor`）、SNS 用の画像（`shareImage`） |
| `access.ts` | Access を通った人かを確かめる（JWT）。どの URL を閉じるかも、ここで決める |
| `auth.ts` | 会員のログイン（Better Auth）の設定と、クッキーから会員を読む関数 |
| `login.ts`・`login-flow.ts` | ログインの画面の進め方（メールアドレス → 届いたコード）。入力の確かめ、戻り先、コードのメールの文面 |
| `member-page.ts` | 会員だけのページの入り口（ログインしていなければ、ログインの画面へ） |
| `review-form.ts`・`profile-form.ts`・`submit-form.ts` | レビュー・プロフィール・申請の入力の確かめ |
| `uploads.ts` | 会員が上げる画像の確かめ（中身で種類を決める）と、R2 への保存 |
| `admin.ts`・`admin-forms.ts`・`admin-actions.ts` | 管理画面のメニューと状態の名前、一覧の絞り込みの読み方／フォーム（ビール・ブルワリー・スタイル）の入力の確かめ／一覧のボタン（確認・削除）と、画像つきの保存の進め方 |
| `db/admin.ts`・`db/admin-*.ts` | 管理画面からの読み書き（状態にかかわらず全部を読む。作る・直す・状態を変える・消す）。公開のページ用の関数（`db/beers.ts` など）とは分けてある |
| `db/schema/` | テーブルの定義 |
| `db/client.ts` | D1 を Drizzle で読み書きする入り口（`createDb`）。DB を読む関数は、これを引数で受け取る |
| `db/prefectures.ts` | 都道府県の読み出し |
| `name-order.ts` | 名前の順（一覧と選択肢）。D1 の `ORDER BY` は文字コードの順にしか並べられない（カタカナとひらがな、濁点、大文字と小文字で分かれる）ので、Worker の側で、辞書に近い順に並べる。決まりはファイルの頭。読み（`name_kana`）のある名前は、読みで並べる（英数字で始まる名前は、読みがあっても名前のまま。見えている字と、並ぶ場所を合わせる）。似た名前（かなの種類・大文字と小文字・記号だけが違う名前）を見つけるキー（`similarityKey`）も、ここ |
| `db/search.ts` | キーワードでの絞り込み（`instr`。D1 は LIKE の言葉を 50 バイトまでしか受け付けないので、LIKE は使わない）。名前で探すときは `nameContains()`・`containsInAnyKana()`：ひらがなで書いてもカタカナで書いても当たる（D1 は、かなの種類を区別するので、書かれたまま・ひらがな・カタカナの 3 通りを当てる）。ブルワリーとビールは、読みと英語名にも当てる |
| `radar.ts` | 味のレーダーチャートを、サーバーで SVG にするための計算（形は、本番の旧版で描かれているものに合わせてある） |
| `db/master.ts` | マスターデータ（どの環境にも同じものが要るデータ）と、それを入れる文 |
| `db/statements.ts`・`sql.ts` | Drizzle で文を組み立てて、コマンド（`cf d1 raw`）に渡せる形にする |
| `d1-cli.ts` | スクリプト（`scripts/db.ts`・`scripts/data.ts`）から D1 を読み書きする道具。どの環境かの読み方（`--staging`・`--production`）、マイグレーションを当てる、文を流す、SELECT の結果を読む |
| `data-files.ts` | 集めたデータのファイルの、読みと確かめ（通信も DB も使わない）。項目の決まりは、ここが正 |
| `style-guide.ts` | スタイルの解説（`beer_styles.guide` の列に JSON で入れるもの）の形と読み方、色の数字（SRM）を画面の色にする表。ページからも読む |
| `style-files.ts` | スタイルの解説のファイルの、読みと確かめ（YAML を読むので Worker には載せない） |
| `db/style-import.ts` | スタイルの解説の取り込みの計画（解説はファイルでまるごと入れ替え、数値は空だけ埋める、`register` のある新しいスタイルを足す） |
| `db/data-import.ts` | 取り込みの計画。ファイルの中身と D1 にあるものを突き合わせて、流す文・食い違い・不備を返す（流すのは `scripts/data.ts`） |
| `labels.ts` | DB に入れる値（`regular`・`open` など）の、日本語での呼び名。ファイルに書くときも、画面に出すときも、ここから |
| `field-rules.ts` | ファイルと管理画面で同じにする、項目の決まり（読みに使える字、SNS のドメイン、日本の緯度と経度の範囲、JAN の検査の桁）。Worker に載る側から読めるように、`data-files.ts`（YAML を読むので Worker には載せない）から分けてある |
| `detail-facts.ts` | ブルワリーとビールの詳細に出す項目を、画面に出す形にする（名前の下の読みと英語名、公式の SNS のリンク、出典のリンク、日付） |
| `structured-data.ts` | ブルワリーとビールの詳細の、構造化データ（JSON-LD）。値のある項目だけを出す（別の書き方、創業の年、公式サイトと SNS、緯度と経度、JAN コード、評価の集計） |
| `media.ts` | 画像のキーから URL を作る。`/media` で配ってよいキーかを確かめる |
| `runtime.ts` | binding を読む小さな関数（`db()`、`imageUrl()` など）。ページと部品から使う |
| `http.ts` | 応答にヘッダーを足す |

binding（Worker から使う資源）：

| 名前 | 中身 |
|---|---|
| `STAGE` | `local`・`staging`・`production`。手元だけ Access なしで開ける。検証用はサイト全体を閉じる |
| `DB` | D1。サイトのデータ |
| `MEDIA` | R2。画像の置き場所。検証用・本番は、旧版と同じバケット（`beer-link-staging-public`・`beer-link-production-public`） |
| `MEDIA_BASE_URL` | 画像の URL の頭。本番は R2 の公開用のドメイン（`https://r2.beer-link.com`）、手元と検証用は Worker の `/media`。DB には R2 のキーだけを持ち、表示のときに組み合わせる |
| `MEDIA_FALLBACK_URL` | 手元と検証用だけ。`/media` で、バケットにない画像（本番のデータを写してきたときの画像）を転送する先（本番の公開用のドメイン） |
| `BETTER_AUTH_SECRET` | ログインのクッキーに署名する鍵。手元は決まった値。検証用・本番は secret（[ログイン](#ログイン)） |
| `GOOGLE_CLIENT_ID`・`GOOGLE_CLIENT_SECRET` | Google でログインするための OAuth のクライアント。ID を `cloudflare-resources.ts` の `GOOGLE_CLIENT_IDS` に書くまでは空で、Google のボタンは出ない。書いたら、秘密のほうは secret |
| `RESEND_API_KEY` | メールを送る Resend の鍵。手元は空（送らない）。検証用・本番は secret（[メール](#メール)） |
| `CONTACT_EMAIL` | お問い合わせの知らせを受け取るメールアドレス。手元は空（送らない）。検証用・本番は secret |
| `ACCESS_TEAM_DOMAIN`・`ACCESS_AUD` | サイト（検証用）と管理画面（本番）を閉じている Access。JWT を確かめるのに使う。書くまでは、閉じている所は開けない（403） |

コードからは `import { env } from "cloudflare:workers"` で `env.DB` のように使う。

import は相対パス（`../lib/site.ts`）で書かず、`src/` からのパスを `#/` で書く（`#/lib/site.ts`、`#/layouts/BaseLayout.astro`）。テストの見本のデータなどは `#tests/`。どのファイルかが一目でわかるようにするため。`package.json` の `imports` で `#/*` を `./src/*` に、`#tests/*` を `./tests/*` にしているので、Astro（Vite）・テスト・drizzle-kit・Node で直接動かすスクリプトのどれでも同じ書き方で通る。

### 手元・検証用・本番

| | Worker の名前 | どこで見えるか | 切り替え方 |
|---|---|---|---|
| 手元 | — | http://localhost:4331 | `dip up` |
| 検証用 | `beer-link-staging` | staging.beer-link.com（サイト全体を Access で閉じる） | `--mode staging` |
| 本番 | `beer-link` | まだ、どこからも見えない。beer-link.com は、切り替えのとき（プランの §6 の 4）に付ける | `--mode production`（`--mode` なしも本番になる） |

- 検証用の Worker の名前は、旧 Next.js 版の検証用と同じ。**初めて出したときに、旧版の検証用と入れ替わる**（`staging.beer-link.com` は付いたまま）
- 本番の Worker は、旧版（`beer-link-production`）とは別の名前。切り替えるまで、旧版はそのまま動き続ける。本番のドメインは `src/lib/cloudflare-resources.ts` の `DOMAINS.production` に書くまで付かないので、まちがって本番向けに出しても、いまのサイトには影響しない
- どの Worker も workers.dev では見せない（Access をかけたドメインの脇から開かないように）

## テーブルを変える

テーブルの「いまの形」は、`src/lib/db/schema/` の定義が正。マイグレーションは手で書かず、定義との差から作る。

1. `src/lib/db/schema/` を直す。表を足すなら、ファイルを作って `index.ts` から出す
2. `dip db generate --name <名前>`。`migrations/NNNN_<名前>.sql` ができる。**当てる前に、中身を読む。** 列の名前を変えたときは、「名前を変えたのか、消して足したのか」を聞かれる
3. `dip db migrate`（手元に当てる）→ `dip test`
4. 検証用・本番には、出す前に手で当てる：`dip bash` の中で `node scripts/db.ts migrate --staging`／`--production`（[デプロイ](#デプロイ)）

- **表を消す文（`DROP TABLE`）が出たら、そのまま当てない。** 列の型や制約を変えると、drizzle-kit は表を作り直す文を作る。D1 では、参照されている表を消す所で、`ON DELETE cascade` で参照している表の行は一緒に消え（`beer_styles` を作り直すと、別名と関係が消える）、cascade でない参照（ブルワリーのビールなど）は、行が 1 つでもあると外部キーの違反で止まる（空の D1 には当たるので、検証用・本番で通っても、データの入った D1 では止まる）。番号の続きも、いま残っている行の最大の番号に戻る。どれも `tests/worker/schema.test.ts` で確かめた。D1 で通る並び（確かめを終わりまで待たせる → 退避 → 消す → 同じ名前で作る → 戻す）に手で書き直し、`-- 表を消す文を確かめた：<確かめたこと>` の行を足す（ないと `dip test` が落ちる。手順は `CLAUDE.md`、手本は `migrations/0008_data_checks.sql`）
- 列を足すのと、制約を足す（表の作り直しになる）のは、分けて生成する。列の追加が `ALTER TABLE … ADD` だけのマイグレーションになり、手で書き直す範囲が小さくなる
- マイグレーションのファイルと `migrations/meta/` は、上の場合のほかは、手で直さない。直したいときは、定義を直して作り直す（まだどこにも当てていないものなら、ファイルと `meta/` の記録を消してから `dip db generate`）
- 定義を変えたのにマイグレーションを作り忘れると、`dip test` が落ちる（`tests/unit/migrations.test.ts`）
- drizzle-kit は、失敗しても終了コードが 0 のことがある。`dip db generate` の出力に `Error` が出ていないかを見る
- drizzle-kit と drizzle-orm は 0.x の安定版を使う（drizzle-kit 0.31・drizzle-orm 0.45）。1.0 系はマイグレーションのフォルダの形が変わるので、上げるときは `cf d1 migrations apply` で読めるかを先に確かめる

## 旧版のデータを入れる

旧版（Supabase）のデータを、新しい表に移す道具。番号（id）は変えない。

1. Supabase の画面 → SQL Editor で、`scripts/legacy-export.sql` を流す（読むだけ）。結果の 1 つのセルの中身を、`legacy/supabase-export.json` に保存する（`legacy/` は git に入らない。会員のメールアドレスが入っているので、ほかの場所に置かない）
2. `dip db import-legacy legacy/supabase-export.json --dry-run`：表ごとの件数と、移すときに変わる所が出る。入れない
3. `dip db import-legacy legacy/supabase-export.json`：手元の D1 に入れる（先に、マイグレーションとマスターデータも当たる）。検証用・本番は、`dip bash` の中で `node scripts/db.ts import-legacy legacy/supabase-export.json --staging`（`--production`）

- 何度流しても同じ結果になる（なければ足し、あれば取り出したデータに合わせる）。取り出したデータに無い行は、消さない
- 移すときに変わる所：日時は秒（UTC）になる。画像は URL から R2 のキーになる。ブルワリーのロゴは外れる。移転した公式サイト・違っていた住所・スタイルの一部の文と空欄と別名は、確かめたものに直る（`legacy-import.ts` の表）。都道府県は入れず、番号と名前が同じことだけ確かめる（違えば止まる）。`remember_tokens` と Supabase のログインの情報は移さない。スタイルの申請（`beer_style_requests`）も移さない（新しい側に表がない。旧版でも 0 件。行が入っていたら、止まる）
- 値が表の制約に合わないと（評価が 1〜5 でない、など）、そこで止まる。止まったら、どの行かを見て、直し方を決める

## データを集めて入れる

ブルワリーとビールを増やすときは、管理画面で 1 件ずつ打つのではなく、集めた情報をファイルに書いて、取り込む。ファイルは repo に置くので、何を足したか・どこで確かめたかが、差分と出典で残る。**書き方と、集めてよいもの・いけないものは [docs/data-guide.md](./docs/data-guide.md)。**

1. `data/breweries/<取り込み用の名前>.yaml` を書く。1 ブルワリーが 1 ファイルで、ビールはその中の `beers:` に書く。事実には、確かめたページ（出典）と日付を必ず付ける
2. `dip data check`：形と中身を確かめる（必須の項目、長さ、日付、URL の形、JAN の検査の桁、同じ名前・似た名前）。通信しない。不備は、ファイルごとに、項目の名前つきで全部出る
3. `dip data check --links`：加えて、書いてある URL が開くかを見る（SNS は機械からの読み出しを断るので、見ない。同じサイトへは 1 秒あける）
4. 書いた人とは別の人（別のエージェント）が、出典のページと突き合わせて確かめる
5. `dip data import --dry-run`：手元の D1 と突き合わせて、何が入るか・何が食い違うかを出す。入れない
6. `dip data import`：手元の D1 に入れる。検証用・本番は、`dip bash` の中で `node scripts/data.ts import --staging`（`--production`）

- 新しいものは足し（確認済みで入る）、すでにあるものは**空の項目だけ**を入れる。入っている値は上書きしない。値が食い違う項目は、「人が見て決めること」に出るので、ファイルか DB（管理画面）のどちらかを直す
- ファイルと DB の行は、取り込み用の名前（`import_key`。ブルワリーはファイルの名前、ビールは `<ファイルの名前>/<ビールの key>`）で結ぶ。まだ結ばれていない行（旧版から移した 65 ブルワリーなど）は、名前がぴったり同じならつなぐ。似ているだけの名前は、入れずに出す（同じものを 2 つ作らないため）
- スタイルは、サイトに登録してある名前か別名で書く。登録にないスタイルは、`data/styles/` に `register` つきで一緒に足す（`dip data undecided` で、スタイルの決まっていないビールが並ぶ）。どちらにもない名前が 1 つでもあると、何も入れない（スタイルの名前は DB を見ないと分からないので、`check` ではなく `import --dry-run` で分かる）
- 消さない。何度流しても同じ結果になる
- 取り込んだ項目は、ブルワリーとビールの詳細に出る：名前の下の読みと英語名、創業の年、公式の SNS、閉業の印、提供の別（一覧のカードには、季節・限定・終売だけ）、ページの下の「この情報の出典」と最終確認日。構造化データにも出す。読みは、一覧の並びと検索にも使う（漢字の名前を、かなで探せる）
- 閉業したブルワリー・終売のビールも、消さずに残す（印が付く）。購入先のリンクは、自動では隠さない。なくなっていたら、管理画面で URL を外す
- 出典と確かめた日の正は、ファイル。管理画面では直せず、編集の画面の「取り込みの記録」で見るだけ（管理画面でほかの欄を保存しても、記録は残る）
- 進め方は、スキルにしてある：`.claude/skills/collect-beer-data/`（ブルワリーとビールを調べて書く）、`.claude/skills/write-style-guide/`（スタイルの解説を書く。出典の割り当ては `docs/style-guide-list.md`）、`.claude/skills/verify-beer-data/`（出典と突き合わせて確かめる。書いた本人ではないエージェントが行う）
- 不備のあるファイルを置いたままにすると、`dip test` が落ちる（`tests/unit/data-files.test.ts`・`tests/unit/style-files.test.ts` が、repo のファイルを同じ検査に通す）
- **スタイルの解説**（スタイルのページの本文）も、同じコマンドで扱う：`data/styles/<名前>.yaml` に書く → 検査 → 別の人が確かめる → 取り込み。登録してある名前と結ぶ。登録にないスタイルは、`register`（短い説明、味の 5 段階、別名など）を書いたときだけ、公開で足す。解説はファイルが正で、取り込むたびにまるごと入れ替える（`beer_styles.guide`、マイグレーション 0009）。数値の幅は、空の項目だけを入れ、食い違いは出すだけ（`--overwrite-specs` を付けると、ファイルに合わせる）

## テスト

| 種類 | 場所 | 確かめること |
|---|---|---|
| unit | `tests/unit/` | title の形、計測のタグを読み込む条件（本番だけ・管理画面は除く）、SNS 用の画像（ファイルの大きさが書いてある値と同じこと）、絞り込みの URL の読み書きと転送先、苦味・度数の段階、名前の並べ方（かなの種類・濁点・長音・大文字と小文字、読みのある名前）、詳細に出す項目の形（名前の別の書き方、SNS、出典、日付）と構造化データ、レーダーチャートの形（本番で測った値）、外へのリンク、sitemap・robots、メールの送信、お問い合わせの入力、ログインの入力と戻り先（外のサイトへ戻さない）、レビュー・プロフィール・申請の入力、管理画面のフォームの入力（数の範囲、URL、別名の分け方、読み・SNS・緯度と経度・JAN、ロゴの許可の記録）と一覧の絞り込み、画像の種類の判定、Access の JWT の確かめ（ほかのアプリ・ほかの鍵・期限切れを通さない）、閉じる URL の決め方、画像の URL とキー、SQL の組み立て、応答へのヘッダーの足し方、設定どうしの食い違い（ドメイン・ポート・検証用と本番の取り違え）、テーブルの定義とマイグレーションのずれ、集めたデータのファイルの読みと確かめ（必須の項目、書き間違い、日付、URL、JAN、似た名前。repo に置いてあるファイルも、同じ検査に通す）、スクリプトが D1 の結果を読む所 |
| worker | `tests/worker/` | スタイル・ブルワリー・ビールの読み出し（公開のものだけ、絞り込み、集計）、一覧と選択肢の並び（名前の順。読みがあれば読みの順。ページの切れ目も同じ順で決まる。度数・苦味の専用ページは数字の順）、かなの種類を問わない検索（読みと英語名にも当てる）、ログインの進め方（Better Auth と D1 を通す。コードの送り直しの制限、間違えた回数、旧版の会員が同じ会員のままになること、ログアウト）、レビューとお気に入り（自分のものだけ直せる・消せる）、申請（申請中で入る、公開の一覧に出ない、選べるのは公開のものと自分が申請中のものだけ、同じ名前を断る、マイページに出す自分の申請の一覧）、管理画面からの読み書き（状態ごとの件数、作る・直す・消す、同じ名前と別名の重なりを断る、レビューの付いたビールやビールのあるブルワリーは消さない、画像の置き換えと片付け、取り込みの記録が管理画面の保存で消えないこと、お問い合わせの状態とメモ）、sitemap に載せるページ、D1 の読み出し（Drizzle 経由）、マスターデータの入れ直し、表の制約、表を作り直すマイグレーション（データが入っていても、行・参照・番号の続きが残る）、集めたデータの取り込み（足す、空の項目だけを入れる、食い違いを出す、似た名前は入れない、何度流しても同じ）、`/healthz` と `/media`。本番と同じ workerd で、テストのファイルごとに空の D1・R2 にマイグレーションとマスターデータを入れて動かす |
| e2e | `tests/e2e/` | 開発サーバーの上で、公開ページが描け、スタイルが当たり（書体は、本文が端末のもの、見出しが自分のサイトから配るもの）、ブルワリーのラベルから文字がはみ出さず、絞り込み・転送・404・構造化データ・お問い合わせが動くこと、SNS 用の画像のタグ、ログインして、レビュー・お気に入り・プロフィール・申請を操作できること、管理画面で、申請を確認済みにすると公開のページに出て、却下や削除で外れること、集めたデータの項目（読み・創業の年・SNS・閉業と提供の別の印・出典）が詳細と構造化データに出ること、管理画面のその欄と、ロゴの許可の記録、取り込みの記録（スマホと PC の幅）。データは見本（`tests/fixtures/sample-data.ts`）。始めるたびに、前の回のテストが作った会員やレビューを消して、見本を入れ直す。開発サーバーは、手元のものとは別の D1 とポートで立てる |

## メール

お問い合わせを受けたときに、Resend（`https://api.resend.com/emails`）から 2 通送る：管理者への知らせ（中身は書かない。管理画面で読む）と、送った人への受け付けの知らせ。差出人は `noreply@beer-link.com`（旧版と同じ。Resend で認証済みのドメイン）。

- お問い合わせは、先に D1（`contacts`）に保存する。メールが送れなくても、受け付けは済む（ログに残る）
- 手元では送らない（鍵が空）
- 検証用・本番は、**デプロイの前に** secret を 2 つ入れる（設定に secret と書いてあるので、ないとデプロイが通らない）。`dip bash` の中で、`read -rs KEY` で値を貼ってから（画面にも履歴にも残らない）：
  - `npx cf workers secrets update RESEND_API_KEY --mode staging --type secret_text --text "$KEY"`（Resend の API キー。控えがなければ、新しく作る。入れた値は、あとから読み出せない）
  - `npx cf workers secrets update CONTACT_EMAIL --mode staging --type secret_text --text "$KEY"`（知らせを受け取るメールアドレス）
  - 本番は `--mode production`。Worker がまだないうちは、このコマンドは使えない。初回のデプロイで、`.secrets.production`（git には入らない）に `RESEND_API_KEY=…` と `CONTACT_EMAIL=…` を書いて、`npx cf deploy --mode production --secrets-file .secrets.production`
- フォームは、別のサイトからの POST を断る（Astro の `security.checkOrigin`）。人には見えない欄を機械が埋めてきたら、保存しない

## ログイン

会員のログインは [Better Auth](https://www.better-auth.com/)（`src/lib/auth.ts`）。パスワードは持たない。管理画面のログイン（Cloudflare Access）とは別のもの。

| 入り方 | 内容 |
|---|---|
| Google（主） | 画面のいちばん上のボタン。初めてなら、そのまま会員登録になる。同じメールアドレスの会員がいれば、その会員につながる（旧版の会員も）。OAuth のクライアントを設定するまで、ボタンは出ない（下の手順） |
| メールに届くコード（予備） | メールアドレスを入れると、6 桁のコードが届く（10 分のあいだ使える）。入れると、ログインする。初めてのメールアドレスなら、そのまま会員登録になる。メールは Resend から送る（[メール](#メール)） |

- **手元では、メールを送らない。コードはいつも `000000`**（`LOCAL_OTP`。開発サーバーのログにも出る）
- 旧版（Supabase）の会員は、同じメールアドレスの Google で入るか、コードを受け取れば、同じ会員としてログインできる（レビューとお気に入りがつながる）。旧版のパスワードは移していない
- Google でつながるのは、メールアドレスを確かめてある会員（`users.email_verified`）だけ。旧版は登録のときに確かめているので、移すときに「確かめてある」にする（`legacy-import.ts`）。確かめていない会員につなぐと、人のメールアドレスで先に登録しておいた人に、あとから入った本人のものが渡ってしまう
- **Google の名前は、表示名に入れない**（本名のことが多く、表示名はレビューに出るため）。Google で初めて入った人の表示名は空で始まり、マイページで自分で付ける
- ログインの状態は、クッキー（30 日。使っていれば延びる）と D1 の `sessions`。会員は `users`、Google とのつなぎは `accounts`、コードの控えは `verifications`（Better Auth の表）
- ログインの画面は、ふつうのフォーム（JavaScript なしで動く）。ページからは `Astro.locals.user` で、ログインしている会員が分かる。会員だけのページは `memberOrRedirect()`（`src/lib/member-page.ts`）
- **Better Auth の入り口（`/api/auth/*`）は、Google から帰ってくる所（`/api/auth/callback/google`）のほかは開けていない。** コードの送信や確認は、ログインの画面からサーバーの中で呼ぶ。全部開けると、下の制限を通らずにコードのメールを送らせることができる
- コードのメールは、同じ宛先に続けて送らない（60 秒あける。控えは D1 の `login_code_sends`）。コードは 3 回間違えると使えなくなる。D1 には、コードそのものではなく、鍵つきのハッシュを持つ
- 機械からの大量の送信（いろいろな宛先へコードを送らせる）を止める仕組みは、まだない。公開の前に、Turnstile か、Cloudflare のレート制限のルールを入れるかを決める（プランの「残っていること」）

検証用・本番に出す前に：

1. 表と列を足したので、マイグレーションを当てる：`node scripts/db.ts migrate --staging`（`0003_auth`・`0004_login_code_sends`・`0005_submitted_by`。そのあとの `0006_drop_style_requests` は、使っていない表を消すだけ）
2. `BETTER_AUTH_SECRET` を入れる。`dip bash` の中で、`KEY=$(node -e 'console.log(require("node:crypto").randomBytes(32).toString("base64"))')` で作ってから、`npx cf workers secrets update BETTER_AUTH_SECRET --mode staging --type secret_text --text "$KEY"`。検証用と本番で、別の値にする。あとで変えると、全員がログアウトになる
3. `RESEND_API_KEY` を入れる（[メール](#メール)。ないと、コードを送れない）

Google でログインできるようにする（1 つずつの手順は `docs/release-steps.md` の 2-5 と 2-6）：

1. Google Cloud のプロジェクトは、環境ごとに分かれている（旧版のときから）。それぞれの [Clients](https://console.developers.google.com/auth/clients) で、OAuth のクライアントの「承認済みのリダイレクト URI」に、検証用は `https://staging.beer-link.com/api/auth/callback/google`、本番は `https://beer-link.com/api/auth/callback/google` を足す（完全に一致していないと動かない）。シークレットは、作った直後にしか見られないので、控える
2. クライアント ID を、`src/lib/cloudflare-resources.ts` の `GOOGLE_CLIENT_IDS` に書く（秘密ではない）
3. クライアント シークレットを secret に入れる：`npx cf workers secrets update GOOGLE_CLIENT_SECRET --mode staging --type secret_text --text "$KEY"`。ID を書いたら secret が要る（ないと、デプロイが通らない）
4. 検証用は、サイト全体を Access で閉じているので、Google から帰ってくるときにも Access のログインが要る（同じブラウザなら、済んでいる）
- **Google のログインは、まだ実物で確かめていない**（クライアントがないので、自動テストで、Google の応答をまねて確かめた：初めての会員、旧版の会員、2 回目、断ったとき）。設定したら、検証用で一度通して確かめる
- ボタンの見た目は、[Google の決まり](https://developers.google.com/identity/branding-guidelines)に合わせてある（`GoogleButton.astro`。G のロゴと色は変えない）
- パスキーは入れていない。足すなら、ブラウザ側の JavaScript、追加のパッケージ（`@better-auth/passkey`）と表、Better Auth の入り口を開けることが要る。最初の会員登録には、別の入り方も要る

## 管理画面

`/admin` 以下。入れるかどうかは Cloudflare Access が決める（会員のログインとは別。会員の `role` は見ていない）。Worker の側でも、`src/middleware.ts` が Access の JWT を確かめてから通す。

| | 入り方 |
|---|---|
| 手元 | そのまま開く（http://localhost:4331/admin）。Access はない |
| 検証用 | サイト全体を Access で閉じているので、サイトに入れれば管理画面にも入れる |
| 本番 | `/admin` を閉じる Access のアプリを作り、AUD を `src/lib/cloudflare-resources.ts` の `ACCESS.production` に書く（切り替えのとき。書くまでは 403） |

| 画面 | できること |
|---|---|
| ダッシュボード（`/admin`） | 確認済みの件数、確認を待っている件数（ビール・スタイル・ブルワリー）、未対応のお問い合わせの件数。「確認する」で、未確認の一覧へ |
| ビール・ブルワリー・スタイル（`/admin/beers` など） | 一覧（状態とキーワードで絞り込む。1 ページ 30 件）、新規作成、編集、削除。未確認の行の「確認」か、編集の画面の「保存して確認済みにする」で、公開のページに出る |
| お問い合わせ（`/admin/contacts`） | 状態（未対応・確認済み・返信済み・完了）ごとの一覧。状態を変える、管理者メモを残す、メールで返信する（メールソフトが開く） |

- **状態**は 3 つ：未確認（申請されたまま）・確認済み（公開のページに出る）・却下（出さない。行は残る）。管理画面から作ったものは、はじめから確認済み
- ビールは、ブルワリーも確認済みのときだけ公開のページに出る。一覧のブルワリー名の横に「未確認」が付いていたら、ブルワリーも確認する
- **消せないもの**：レビューかお気に入りの付いたビール、ビールが登録されているブルワリー、ビールで使っているスタイル、「その他」のスタイル（スタイルが一覧にないビールの入れ物。名前と状態も変えられない）。公開のページから外したいだけなら、状態を「却下」にする
- 消したら、その画像も R2 から消す。画像を差し替えたときも、前の画像を消す
- 画像は JPEG・PNG・WebP、8MB まで（会員の画像と同じ確かめ）。ブルワリーのロゴは、使ってよいと確かめたものだけを上げる。**ロゴを載せるときは、「ロゴの許可の記録」（誰から、いつ、どの形で許可を得たか）が必須**（空のままでは保存できない。公開のページには出ない）
- 集めたデータ（[データを集めて入れる](#データを集めて入れる)）と同じ項目は、管理画面でも直せる：ブルワリーの読み・英語名・創業年・営業状況（営業中・閉業）・緯度と経度・公式の SNS、ビールの読み・英語名・提供の別・JAN コード。決まりは、ファイルと同じ（読みはひらがなと「ー」だけ、SNS はその SNS の URL、緯度と経度は両方そろえる、JAN は検査の桁まで見る）
- 取り込みで入ったものの編集の画面には、「取り込みの記録」（どのファイルか、確かめた日、出典）が出る。ここでは直せない。ファイルと違う値を管理画面で保存すると、次の取り込みで「食い違い」として出る
- スタイルの別名は、1 行に 1 つ（20 個まで）。ほかのスタイルの名前・別名と重なるものは断る。スタイルどうしの関係（親・子・近いスタイル）は、管理画面からは直せない（旧版と同じ）
- 書き込みは、ふつうのフォームの POST（JavaScript なしでも動く。スクリプトを使うのは、削除の前の確かめの窓、「その他」のスタイル名の欄の出し入れ、画像を縮めてから送る所）。別のサイトからの POST は、Astro が断る

## 書体・計測のタグ・SNS 用の画像

どれも、ページの枠（`src/layouts/BaseLayout.astro`）が head に出す。

| | 内容 |
|---|---|
| 書体 | 3 つを使い分ける（`src/styles/global.css` の `--font-*`）。**本文**は端末の書体（配らない）。**見出し・ボタン・印**は、英数字が Bricolage Grotesque、日本語が LINE Seed JP（太さは 700 だけ）。**ブルワリーのラベル**は Dela Gothic One（ラベルの出るページだけ）。どれも SIL Open Font License で、npm の `@fontsource` のパッケージから、自分のサイトで配る（外の配信は使わない）。日本語の書体は 120 ほどのファイルに分かれていて、ページに出ている字の分だけ（1 つ 10KB ほど）読み込む。実際のデータで測ると、多くのページで 100〜300KB、日本語の名前のラベルが 30 個並ぶブルワリーの一覧で、いちばん重く 780KB（2026-12-29。2 回目からはブラウザに残る） |
| 計測のタグ（Google タグ マネージャー） | **本番だけで読み込む**（`src/lib/site.ts` の `gtmIdFor`）。手元と検証用の閲覧は、計測に混ぜない。管理画面でも読み込まない。コンテナは、旧版の本番と同じ（`GTM_ID`） |
| SNS 用の画像（`og:image`） | サイトの画像は `public/og-image.png`（1200×630。大きい枠 `summary_large_image` で出る）。ビールとブルワリーの詳細は、写真があればそれを出す（大きさがまちまちなので、小さい枠 `summary`） |
| AdSense | 所有の確認のメタタグだけ。広告のスクリプトは、審査が通るまで読み込まない |

- サイトの画像を作り直すとき：`scripts/og-image.ts` の中の HTML を直して、`dip og-image`。画面のテストのコンテナ（Chromium が入っている）で描いて撮る。書体は、サイトの見出しと同じもの。ロゴを R2（`r2-assets.beer-link.com`）から読むので、ネットワークが要る。出来た画像は git に入れる。大きさを変えるなら、`src/lib/site.ts` の `OG_IMAGE` も直す（食い違うと `dip test` が落ちる）
- 計測のタグは、手元では出ないので、画面のテストでは「手元では読み込まない」ことだけを確かめている。**本番に切り替えたら、ページのソースに `googletagmanager` があること（管理画面にはないこと）と、GTM の画面にデータが届くことを確かめる**

## 検証用に出す

2026-12-27 に、この手順で出した（`/healthz` まで確かめた）。1〜3 は最初の 1 回だけで、次からは 4（マイグレーションがあるとき）〜7。Cloudflare へのログインの情報はコンテナを消すと残らないので、`dip bash` でコンテナに入り、その中で続けて行う。

1. ログインする：`npx cf auth login --device`
2. D1 を作る：`npx cf d1 create --name beer-link-staging --primary-location-hint apac`。出てきた id を `src/lib/cloudflare-resources.ts` の `D1_IDS.staging` に書く
3. Access のアプリを作る（まだなければ）：Zero Trust → Access controls → Applications → Add an application → Self-hosted。ドメインは `staging.beer-link.com`（パスは空。サイト全体を閉じる）。許可するのは自分のメールアドレスだけ。アプリの Additional settings の AUD と、チームのドメイン（`https://tsubakizz.cloudflareaccess.com`。チーム名はアカウントに 1 つで、kiyo-chihiro と同じ）を、`ACCESS.staging` に書く
4. 表を作り、マスターデータを入れる：`node scripts/db.ts seed --staging`。secret（[メール](#メール) の 2 つと、[ログイン](#ログイン) の `BETTER_AUTH_SECRET`）を入れる
5. `dip check`・`dip test`・`dip e2e` を通す（`dip bash` の外で）
6. デプロイする：`npm run deploy:staging`。**旧 Next.js 版の検証用（同じ名前の Worker）が、これで入れ替わる**
7. `https://staging.beer-link.com/healthz` を開き、Access のログインのあとに `{"stage":"staging","db":"ok","media":"ok"}` が出ればよい。`/styles` などの一覧に、D1 のデータが出る

- 3 を書かずに出すと、検証用はどのページも 403 になる（閉じ忘れで開かないようにしてある）。Access のアプリがないままでも、外からは見えない
- 旧版の検証用に戻したいときは、旧版のコードで、旧版の GitHub Actions を流し直す（旧版の手順は、`staging` への push か、`main` へのプルリクエストで、検証用に出る）
- 逆に、作り直しの途中で、旧版のブランチから `main` へプルリクエストを出すと、旧版の手順が動いて、検証用（同じ Worker）が旧版に入れ替わる。そのときは 6 をやり直す
- R2 は、旧版と同じ検証用のバケット（`beer-link-staging-public`）につながる。作り直す必要はない

## デプロイ

GitHub Actions（`.github/workflows/deploy.yml`）で出す。

| ブランチ | 出す先 |
|---|---|
| `main` に push | 本番（`beer-link`） |
| `staging` に push | 検証用（`beer-link-staging`、staging.beer-link.com） |
| ほかのブランチ（`renewal` など）・プルリクエスト | 出さない（確かめるだけ） |

- 出す前に、型の検査（`npm run check`）と unit・worker のテスト（`npm test`）を通す。落ちたら出さない
- 画面のテスト（e2e）は重いので CI では流さない。`main` や `staging` に入れる前に、手元で `dip e2e`
- **D1 のマイグレーションは自動では当てない。** 表を変える変更（`migrations/` に足したとき）は、push する前に `node scripts/db.ts migrate --staging`／`--production` を手で当てる（新しい表を前提にしたコードが、表より先に出ないように）
- GitHub の secret：`CLOUDFLARE_API_TOKEN`（旧版から使っているもの）と、**新しく要る `CLOUDFLARE_ACCOUNT_ID`**。権限が足りずに落ちたら、エラーに出た権限をトークンに足す
- 手で出すこともできる：`dip bash` → `npx cf auth login --device` → `npm run deploy:staging`／`npm run deploy:production`
- `main` には、切り替え（プランの §6 の 4）までこのブランチを入れない。いまの `main` は旧 Next.js 版で、push すると旧版の手順で本番（`beer-link-production`）に出る

## 依存の脆弱性の指摘（npm audit）

2026-12-27 の時点で、`npm audit` は 10 件（moderate 8・high 2）を出す。どれも、ビルドと開発のときだけ使う依存の中のもの。

| 指摘 | どこから入るか | 扱い |
|---|---|---|
| `css-what`・`css-select`・`domutils`（深い入れ子で止まる・遅くなる） | `astro` → `svgo`（SVG の最適化） | そのまま。直すには astro を 5 系に下げるしかない。読ませるのは自分たちの SVG だけ |
| `esbuild` 0.18（開発サーバーに、ほかのサイトから要求を送れる） | `drizzle-kit` → `@esbuild-kit/*` | そのまま。drizzle-kit は esbuild の開発サーバーを使わない |

Worker に載る束（`.cloudflare/output/` のソースマップ）には、これらのパッケージは入っていないことを確かめた。依存を上げたら、あらためて `dip npm audit` を見る。`better-auth` を足したあとも、指摘は増えていない（同じ 10 件）。`yaml`（開発のときだけ使う。集めたデータのファイルを読む。Worker には載らない）を足したあとも、同じ。

## legacy/

旧 Next.js 版のコード一式（`src/`、設定、`supabase/`、旧 README とデプロイの手順書など）を、`legacy/` に移してある。中身は `main` の `e70a29c` と同じ。

- **移植のときに見比べるための写し。** git には入れない（`.gitignore`）。Docker のイメージにも、Tailwind のクラス探しにも、型の検査にも入らない
- 旧版のコードは git の履歴（`main`）にもあるので、`legacy/` を消しても失われない
- 移植（プランの §6 の 3）が済んだら、フォルダごと消す
