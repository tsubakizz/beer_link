# Claude Code 設定ファイル

このファイルはClaude Codeがプロジェクトのコンテキストを理解するための設定ファイルです。

## プロジェクト概要

Beer Link - クラフトビール情報共有プラットフォーム（beer-link.com）

**作り直しの途中**（ブランチ `renewal`）。計画と進み具合は `docs/renewal-plan.md`、動かし方・構成・デプロイは `README.md`。

- **フレームワーク**: Astro 7（`@astrojs/cloudflare`。全ページをリクエストのたびに Worker で描く）
- **実行環境**: Cloudflare Workers（CLI は `cf`、設定は `cloudflare.config.ts`）
- **データベース**: Cloudflare D1
- **ORM**: Drizzle ORM（SQLite 方言）
- **画像**: Cloudflare R2
- **管理画面と検証用の入り口**: Cloudflare Access（Worker の側でも JWT を確かめる）
- **会員のログイン**: Better Auth（Google が主、メールに届くコードが予備。パスワードは持たない）
- **スタイリング**: Tailwind CSS 4 + DaisyUI 5
- **テスト**: Vitest（unit・worker）、Playwright（e2e）
- **開発環境**: Docker Compose + dip（Node 26）

旧 Next.js 版（Supabase）のコードは `legacy/` にある。移植のときに見比べるための写しで、git には入れない。**`legacy/` の中は編集しない。**

## コマンド

Node と `cf` はコンテナの中にある。コマンドは dip から動かす（一覧は `README.md` の「コマンド」）。

```bash
dip check   # binding の型を作り直してから、型の検査
dip test    # 自動テスト（unit・worker）
dip e2e     # 画面のテスト。時間がかかるので、検証用・本番に出す前にだけ流す
dip up      # 開発サーバー（http://localhost:4331）
```

コードを変えたら、`dip check` と `dip test` を通す。

## スキーマ変更時の手順

テーブルの「いまの形」は、`src/lib/db/schema/` の定義が正。マイグレーションは手で書かず、定義との差から作る。

### 1. スキーマファイルの作成・編集

```
src/lib/db/schema/
```

新しいテーブルの場合は新規ファイルを作成し、`src/lib/db/schema/index.ts` でエクスポートを追加。

### 2. マイグレーションの作成

```bash
dip db generate --name <名前>
```

`migrations/NNNN_<名前>.sql` ができる。**当てる前に中身を読む。** マイグレーションのファイルと `migrations/meta/` は、手で直さない（下の 1 つを除く）。

**表を消す文（`DROP TABLE`）があるとき。** 列の型や制約を変えると、drizzle-kit は表を作り直す文（新しい表を作る → 写す → 古い表を消す → 名前を変える）を作る。D1 では `PRAGMA foreign_keys=OFF` が効かないので、古い表を消す所で、その表を参照している行が問題になる。**そのまま当てない。**

- `ON DELETE cascade` で参照している表の行は、一緒に消える（いまは、`beer_styles` を参照する `beer_style_other_names`・`beer_style_relations` と、`users` を参照する `sessions`・`accounts`）
- cascade でない参照（`beers` → `breweries`、`reviews`・`beer_favorites` → `beers` など）は、参照している行が 1 つでもあると、外部キーの違反でマイグレーションが止まる。空の D1 には当たるので、検証用・本番で通っても、データの入った D1 では止まる
- 作り直すと、番号の続き（`sqlite_sequence`）が「いま残っている行の、最大の番号」に戻る。いちばん大きい番号のものを消したあとだと、その番号が使い回される（古い URL が、別のものを指す）

参照されている表を作り直すマイグレーションは、D1 で通る並びに、手で書き直す。手本は `migrations/0008_data_checks.sql`。

1. 頭に `PRAGMA defer_foreign_keys = true` を置く（外部キーの確かめを、まとまりの終わりまで待たせる。drizzle-kit の並びにこれを足すだけでは通らない。別の名前の表に写した行は、違反を消さない）
2. 表ごとに、退避（`__keep_<表>`）→ 番号の続きの退避（`__keep_<表>_seq`）→ 表を消す → **同じ名前で**作る → 退避から戻す → 番号の続きを戻す → 退避を消す → 索引を作る。表の定義と列の並びは、生成された文（`__new_<表>`）のものを、名前だけ変えて使う
3. cascade の参照元がある表は、その外側に、参照元の退避と戻しも足す（待たせても、cascade で消えるのは止まらない。書き方は `migrations/0002_style_scale_from_zero.sql`）
4. 頭に `-- 表を消す文を確かめた：<確かめたこと>` の行を足す。ないと `dip test` が落ちる
5. そのマイグレーションそのものを、データの入った D1 に当てるテストを足す（`tests/worker/schema.test.ts` の「表を作り直すマイグレーション」）。手元に当てる前に、手元の D1 の写しでも試して、前後の件数を比べる

列を足すのと、制約を足す（＝表の作り直しになる）のは、分けて生成する（先に列だけを定義に足して `dip db generate`、次に制約を足して、もう一度）。列の追加が `ALTER TABLE … ADD` だけのマイグレーションになり、手で書き直すのが、制約の分だけで済む（0007 と 0008）。

### 3. 手元への反映とテスト

```bash
dip db migrate
dip test
```

定義を変えたのにマイグレーションを作り忘れると、`dip test` が落ちる（`tests/unit/migrations.test.ts`）。

### 4. 検証用・本番への反映

デプロイでは当たらない。出す前に、`dip bash` の中で手で当てる（本番への操作は tsubaki さんが行う）。

```bash
node scripts/db.ts migrate --staging
node scripts/db.ts migrate --production
```

### 5. マスターデータがある場合

どの環境にも同じものが要るデータ（都道府県など）は、`src/lib/db/master.ts` に足す。`dip db seed` で入る（何度流しても同じ結果になる書き方にする）。

## ディレクトリ構造

```
src/
├── pages/                  # ページ（Astro）
│   ├── styles/ breweries/ beers/  # 一覧・詳細・絞り込みの専用ページ
│   ├── guides/ contact/    # ガイド、お問い合わせ（about・terms・privacy は直下）
│   ├── login.astro register.astro logout.ts mypage.astro  # 会員のログインとマイページ
│   ├── beers/[id]/review/ beers/[id]/favorite.ts          # レビューを書く・直す・消す、お気に入り
│   ├── submit/             # 申請（ビール・ブルワリー・スタイルの追加）
│   ├── api/auth/callback/  # Google から帰ってくる所（Better Auth の入り口で、開けているのはここだけ）
│   ├── sitemap.xml.ts robots.txt.ts
│   ├── admin/              # 管理画面（Access で閉じる）。ダッシュボード、beers/ breweries/ styles/（一覧・new・[id]/edit）、contacts/
│   ├── media/              # 手元と検証用で、R2 の画像を配る道
│   └── healthz.ts          # D1・R2 につながっているかの確認
├── layouts/                # ページの枠（head・ヘッダー・フッター）。管理画面は AdminLayout.astro
├── components/             # ページの部品（.astro）。管理画面だけで使うものは admin/。一覧・ガイドの見出しは PageHeading.astro、泡のふちは FoamEdge.astro、ガイドの頭の面と終わりの面は GuideHero.astro・GuideCallout.astro
├── styles/                 # Tailwind + DaisyUI
├── middleware.ts           # Access で閉じている所の入り口と、ログインしている会員の読み出し（Astro.locals.user）
└── lib/
    ├── cloudflare-resources.ts  # Worker・D1・R2・Access の名前と id
    ├── access.ts           # Access の JWT の確かめ
    ├── auth.ts             # 会員のログイン（Better Auth）の設定
    ├── login.ts login-flow.ts  # ログインの画面の進め方、入力の確かめ、戻り先、コードのメール
    ├── member-page.ts      # 会員だけのページの入り口（memberOrRedirect）
    ├── *-form.ts           # フォームの入力の確かめ（レビュー、プロフィール、申請）
    ├── admin.ts admin-forms.ts admin-actions.ts  # 管理画面：メニューと状態の名前・絞り込み、フォームの入力の確かめ、一覧のボタンと画像つきの保存
    ├── uploads.ts          # 会員が上げる画像の確かめと、R2 への保存
    ├── runtime.ts          # binding を読む小さな関数（ページから使う）
    ├── site.ts             # サイトの名前・メニュー・title の作り方（pageTitle）、計測のタグ（gtmIdFor）、SNS 用の画像（shareImage）
    ├── query.ts            # URL の ? の後ろの読み方（一覧どうしで共通）
    ├── *-filters.ts        # 一覧ごとの絞り込み（読む・URL にする・転送先を決める）
    ├── name-order.ts       # 名前の順（一覧と選択肢。D1 の ORDER BY を使わず、Worker の側で並べる。読みがあれば読みの順）。似た名前を見つけるキー（similarityKey）
    ├── radar.ts            # 味のレーダーチャートの計算（形は、本番の旧版で描かれているものに合わせてある）
    ├── external-url.ts     # 外へのリンク（http(s) だけを通す）
    ├── mail.ts contact.ts  # メールの送信（Resend）、お問い合わせの入力と文面
    ├── brewery-label.ts    # ロゴのないブルワリーのラベル：名前の分け方、字の大きさ、色と柄（番号で決まる）
    ├── guides.ts           # ガイドの色と柄（入り口のカードと本文のページでそろえる）
    ├── beer-format.ts      # ビールの数字の見せ方、色（SRM）、グラスの絵の形
    ├── labels.ts           # DB に入れる値（regular・open など）の、日本語での呼び名
    ├── field-rules.ts      # ファイル（data/）と管理画面で同じにする、項目の決まり（読みの字、SNS のドメイン、緯度と経度の範囲、JAN、補足情報の見出し）
    ├── detail-facts.ts     # 詳細に出す項目を、画面に出す形にする（読みと英語名、住所、SNS・出典のリンク、日付）
    ├── structured-data.ts  # ブルワリーとビールの詳細の、構造化データ（JSON-LD）
    ├── data-files.ts       # 集めたデータのファイル（data/）の、読みと確かめ（通信も DB も使わない）
    ├── style-guide.ts      # スタイルの解説（beer_styles.guide の列の JSON）の形と読み方、色（SRM）の見本。ページからも読む
    ├── style-files.ts      # スタイルの解説のファイル（data/styles/）の、読みと確かめ（YAML を読むので Worker には載せない）
    ├── d1-cli.ts           # スクリプトから D1 を読み書きする道具（どの環境か、マイグレーション、文を流す、結果を読む）
    └── db/
        ├── schema/         # Drizzle スキーマ定義（テーブルの形の正）
        ├── client.ts       # DB接続（createDb）
        ├── master.ts       # マスターデータ
        ├── admin.ts admin-*.ts  # 管理画面からの読み書き（状態にかかわらず全部を読む）
        ├── home.ts         # トップページに出すもの（登録数、新しいビールとレビュー、ビールの多いスタイル、都道府県）
        ├── data-import.ts  # 集めたデータの取り込みの計画（D1 にあるものと突き合わせて、流す文・食い違い・不備を返す）
        ├── style-import.ts # スタイルの解説の取り込みの計画（解説はまるごと入れ替え、数値は空だけ埋める、新しいスタイルを足す）
        └── *.ts            # テーブルごとの読み書き（公開のページと会員の機能）
migrations/                 # D1 のマイグレーション（定義から作る。手で直さない）
data/breweries/             # 集めたデータ（ブルワリーとビール）。1 ブルワリーが 1 ファイル（YAML）
data/styles/                # スタイルの解説（ページの本文、分類、数値の幅）。1 スタイルが 1 ファイル（YAML）
docs/renewal-plan.md        # 改修の計画と進み具合
docs/release-steps.md       # 公開までの手順（検証用 → 本番の切り替え。tsubaki さんの作業）
docs/data-guide.md          # データのファイルの書き方（集めてよいもの、項目、出典、紹介文、取り込みの決まり）
docs/style-guide-list.md    # スタイルの解説を、どの資料で書くかの表（総称のもの、出典のないものの仕分けも）
.claude/skills/             # データを集めて書く（collect-beer-data）、スタイルの解説を書く（write-style-guide）、出典と突き合わせて確かめる（verify-beer-data）
scripts/db.ts               # D1 の準備（generate / migrate / seed / sample / import-legacy）
scripts/data.ts             # 集めたデータを確かめて、D1 に取り込む（dip data check / dip data import）
scripts/og-image.ts         # SNS 用の画像（public/og-image.png）を作る（dip og-image）
tests/
├── unit/                   # 通信しない関数、設定どうしの食い違い（Node）
├── worker/                 # D1・R2 を使うもの（workerd）
├── e2e/                    # 画面のテスト（Playwright）。データは見本（fixtures/sample-data.ts）
└── fixtures/               # テスト用の作りもののデータ
seeds/
├── sql/                    # 旧版の手動実行用SQLファイル
└── *.csv                   # ビアスタイルのCSV（移行のときに使う）
legacy/                     # 旧 Next.js 版のコードの写し（git に入れない。編集しない）
```

## ビルド・環境設定変更時

以下を変更した場合は `README.md` も更新すること:

- 依存パッケージの追加・削除（package.json）
- binding や Cloudflare 上の資源の追加・変更（cloudflare.config.ts, src/lib/cloudflare-resources.ts）
- ビルドスクリプトの変更
- デプロイ手順の変更
- 開発環境のセットアップ手順の変更

## Cloudflare R2 画像管理

### R2バケットの種類

| バケット | つなぎ方 | 用途 |
|---------|---------|------|
| `beer-link-staging-public` | binding `MEDIA`（検証用） | ユーザーアップロード画像（ビール写真等） |
| `beer-link-production-public` | binding `MEDIA`（本番）。公開用のドメインは `https://r2.beer-link.com` | ユーザーアップロード画像（本番） |
| `beer-link-assets` | 公開用のドメイン `https://r2-assets.beer-link.com` | 静的アセット（ロゴ、KV、アイコン等） |

- DB には R2 のキーだけを持つ。URL は `imageUrl(key)`（`src/lib/runtime.ts`）で作る
- 手元と検証用は、Worker の `/media/<キー>` から配る。バケットにない画像は、本番の公開用のドメインへ転送する

### 静的アセットの追加手順

旧版（wrangler）のときの手順。新しい構成では、まだ使っていない。移植で静的アセットを足すときに、`cf` での上げ方を確かめて書き直す。

```bash
# 1. UUIDを生成
uuidgen

# 2. R2にアップロード（ファイル名はUUID、小文字推奨）
# IMPORTANT: --cache-control を必ず指定すること（ブラウザキャッシュを有効化）
npx wrangler r2 object put beer-link-assets/<uuid>.<拡張子> \
  --file=<ローカルファイルパス> \
  --content-type="image/webp" \
  --cache-control="public, max-age=31536000, immutable" \
  --remote
```

### 現在の静的アセット一覧

| UUID | 用途 |
|------|------|
| `7fde81d3-c2be-4b41-8485-7ab75bf50055.webp` | ヘッダーロゴ |
| `a15279c4-18a7-434c-a4cf-1d23945fdd9c.webp` | トップページKV |
| `663adb8a-c867-47da-bea7-ace4f266ba75.webp` | 一覧機能アイコン（新しいトップでは使っていない） |
| `288284bf-c706-475f-98c5-c0fa26afd9cd.webp` | レビュー機能アイコン（新しいトップでは使っていない） |
| `0fd4da87-6a9b-4447-9b24-0707bd323abc.webp` | みんなで作るアイコン（新しいトップでは使っていない） |
| `4a9c3c2e-25f8-47c7-b1e7-d7b9f54e4466.webp` | 初心者ガイドアイコン |

## コーディング規約

### HTML はサーバーで描く（SEO対策）

**基本方針**: ページは `.astro` で、サーバー（Worker）で HTML にして返す。ブラウザ側の JavaScript は、操作が要る部品だけに使う

- タイトル、説明文、一覧、詳細などの中身は、`.astro` のページと部品で描く（検索エンジンにそのまま読める）
- データの読み出しは、ページの frontmatter から `src/lib/db/` の関数を呼ぶ
- title・description・canonical は、`BaseLayout.astro` に渡す。title は `pageTitle()`（`src/lib/site.ts`）で作る（形は「ページの名前 | Beer Link」）
- SNS で共有したときの画像（`og:image`）は、何も渡さなければサイトの画像（`public/og-image.png`）。そのページの写真があるときは、`BaseLayout.astro` の `ogImage` に `imageUrl()` の結果を渡す
- 計測のタグ（GTM）は、`BaseLayout.astro` が本番だけで出す（`gtmIdFor()`）。ページの側で足さない。計測に混ぜないページの枠は `analytics={false}`（管理画面）
- 色は、DaisyUI のテーマ（`src/styles/global.css` の `daisyui/theme`）で決める：primary は深い琥珀色、secondary はホップの緑、accent は濃い茶色。ボタン・バッジ・リンクは、テーマの色のクラス（`btn-primary`・`link-primary` など）で書き、琥珀色を直接（`bg-amber-600 text-white` など）書かない。色を足す・変えるときは、文字と地の比（4.5 以上）を測る。補足の文字の薄さは `text-base-content/70` まで（`/60` は足りない）。大きな面の色は `bg-lager`（ヘッダーと帯）・`bg-stout`（フッターと、いちばん押してほしいボタン）・`text-foam`（スタウトの上の文字）
- 見た目は平らに：影（`shadow-*`）とグラデーションを使わず、線（`border-base-300`）と色の面で分ける（例外は、トップの写真の上に文字を載せるための暗い幕）。カードは `.tile`、「すべて見る →」のような続きへのリンクは `.more`（どちらも `global.css`）
- 画像は、ないのがふつう（ほかのサイトから取ってこない）。画像のないビールは `BeerPlaceholder.astro`（スタイルの色のグラスの絵。形もスタイルの名前で変わる。`glassShape()`）、ロゴのないブルワリーは `BreweryPlaceholder.astro`（名前を組んだラベル。色 10 組 × 柄 7 種が番号で決まる。`src/lib/brewery-label.ts`）。柄（`LabelMotif.astro`）を足す・直すときは、左上（名前）と左下（都道府県）に、`accent` の色を置かない（文字が読めなくなる）。カードに出すビール（`BeerSummary`）は、そのためにスタイルの色（SRM）も読む
- 星は `StarRating.astro`（数字も一緒に出る。横に数字を足さない）
- 0 件のときは、数（「0 ビール」）や空の枠を出さない。足せるものなら、追加への導線にする
- 泡は、ヘッダー・フッターと、トップのいちばん下の帯だけ。本文の後ろに置かない。動きを減らす設定の端末では止める
- 見た目を直すときは、前と後の画面写真を撮る（`dip e2e -- --grep @shots`。`tmp/shots/current/` にできるので、フォルダの名前を変えて残す）
- 書体は 3 つ（`src/styles/global.css` の `--font-*`）。本文（`font-sans`）は端末のもの。見出し・ボタン・印（`font-display`。h1〜h4・`.btn`・`.badge` には自動で当たる）は Bricolage Grotesque と LINE Seed JP（太さは 700 だけ）。ブルワリーのラベル（`font-label`）は Dela Gothic One で、`BreweryPlaceholder.astro` だけが読み込む。長い文章に `font-display` を当てない（使う字の分だけファイルを読み込むので、重くなる）。書体のファイルは npm の `@fontsource` から自分のサイトで配り、外の配信（Google Fonts など）を `<link>` で足さない
- 公開のページに出すのは、公開（`status` が `approved`）のものだけ。絞り込みは、DB を読む関数（`src/lib/db/*.ts`）の側でやる
- パンくずは `Breadcrumb.astro`（構造化データも一緒に出る）。ほかの構造化データは `JsonLd.astro`。ブルワリーとビールの詳細の中身は、`src/lib/structured-data.ts` で組み立てる（ページに直接書かない。値のある項目だけを出す）
- 出典と確かめた日は `Sources.astro`（どちらもなければ、枠ごと出ない）。名前の下の読みと英語名は `alternateNames()`、SNS のリンクは `snsLinks()`、住所は `fullAddress()`（`src/lib/detail-facts.ts`）。住所の列には、都道府県から書いたもの（`data/` のもの）と、市区町村から書いたもの（旧版のもの）があるので、都道府県の名前とじかにつながない
- 詳細の本文の紹介は、長いほう（`description`）がなければ、短いほう（`shortDescription`）を出す。集めたビールの半分ほどは、長いほうがない
- ビールの詳細に出すスタイルの説明は `BeerStyleSection.astro`、下に並べる「ほかのビール」は `BeerRow.astro`（読むのは `getRelatedBeers()`）。スタイルの説明は、そのビールの味ではないので、注意書きを外さない
- ビールの細かな情報（原材料、ホップの品種、合う料理、受賞歴など）は、列を分けず、補足情報（`beers.supplement`）の 1 列に「見出し：中身」の行でまとめる。書ける見出しと並びは `SUPPLEMENT_LABELS`（`src/lib/field-rules.ts`）、読むのは `parseSupplement()`。種類を増やすときは、列ではなく見出しを足す。絞り込みや並べ替えに使うもの（度数、苦味など）だけを、列にする。容量は載せない
- 閉業したブルワリー・終売のビールは、印を付けて出す。購入先のリンクは、自動では隠さない（管理者が URL を外す）
- 絞り込みの結果のページは、検索に載せない（`noindex`）。空の欄の付いた URL は、整えた URL へ転送する。1 つだけの絞り込みは、専用のページ（`/beers/style/<番号>` など。検索に載せる）へ転送する
- 人が書いた URL（Web サイト、購入先）は、`externalUrl()`・`shopLinks()`（`src/lib/external-url.ts`）を通してからリンクにする
- 購入先のリンクは、`ShopLinks.astro` だけで出す（ページに直接ボタンを書かない）。アフィリエイトのリンク（`isAffiliateUrl()`。URL の形で決める）には「PR」の印と注意書きが付き、押されたことが計測（GTM の `shop_click`）に送られる。**ASP やアフィリエイトのプログラムを足したら、`isAffiliateUrl()` にドメインを足す**（広告なのに印が出ないのは、景品表示法に触れる）。プライバシーポリシー（`/privacy#affiliate`）にも書いてある
- ログインが要る所へのリンクは `AuthRequiredLink.astro`
- ページを足したら、sitemap（`src/lib/db/sitemap.ts`）に載せるかを決める
- 操作のある部品（画像のアップロード、検索つきの選択欄など）だけを、ブラウザ側で動かす。どれをそうするかは、移植のときに決める（プランの §4）

### 会員の機能

- ログインしている会員は `Astro.locals.user`（`src/middleware.ts` が入れる。していなければ null）。会員だけのページは、frontmatter の頭で `memberOrRedirect(Astro)`（`src/lib/member-page.ts`）を呼ぶ（していなければ、ログインの画面へ転送し、あとで戻ってくる）
- 書き込みは、ふつうのフォームの POST で受ける（JavaScript なしで動く）。済んだら 303 で転送する。入力に不備があれば、400 で同じ画面を出し直す。別のサイトからの POST は、Astro が断る（`security.checkOrigin`）
- 会員のデータを書き換える関数（`src/lib/db/reviews.ts` など）は、会員の id を引数に取り、WHERE で「その会員のもの」に絞る。ページの側の判定だけに頼らない
- 画像は、`readImage()` で確かめてから `storeImage()` で R2 に置く（`src/lib/uploads.ts`）。種類は中身の先頭で決め、キーに人が付けたファイル名を使わない
- Better Auth の入り口（`/api/auth/*`）を足さない。コードの送信・確認・ログアウトは、`src/lib/login-flow.ts` から、サーバーの中で `auth.api.*` を呼ぶ（入り口を開けると、コードのメールの送り直しの制限を通らずに呼べる）
- Better Auth の表（`users` の一部・`sessions`・`accounts`・`verifications`）の列は、Better Auth の決まり。変えるときは、入れてあるパッケージの定義と見比べる
- 手元のログインのコードは `000000`（メールは送らない）
- 表示名はレビューに出るので、Google の名前（本名のことが多い）を入れない（`auth.ts` の `mapProfileToUser`）。Google のボタンは `GoogleButton.astro`（色とロゴは Google の決まり。テーマの色にしない）
- 会員が足すもの（申請）は、`status` を `pending`、`submitted_by` をその会員にして入れる（`src/lib/db/submissions.ts`）。公開のページに出るのは、管理画面で `approved` にしたあと。申請中のものを人に見せるのは、申請した本人にだけ（フォームの選択肢と、マイページの「申請したもの」）

### 管理画面

- 入れるかどうかは Access が決める。`src/middleware.ts` が Access の JWT を確かめてから通すので、ページの側で管理者の判定を書かない（会員の `role` も見ない）
- ページの枠は `AdminLayout.astro`（`noindex`）。部品は `src/components/admin/`
- 読み書きは `src/lib/db/admin*.ts`。公開のページ用の関数（`db/beers.ts` など。公開のものだけを返す）を、管理画面から使い回さない。逆も同じ
- 書き込みは、会員の機能と同じ形（フォームの POST → 済んだら 303、不備は 400 で同じ画面）。一覧の行のボタン（確認・削除）は `runRowAction()`、画像つきの保存は `saveWithImage()`（`src/lib/admin-actions.ts`）
- フォームの入力の確かめは `src/lib/admin-forms.ts`。欄を足したら、ここと、DB の関数と、フォームの部品の 3 か所をそろえる
- 取り込みが書く列のうち、`import_key`・`sources`・`verified_on` は、フォームに入れない（正はファイル。編集の画面の `ImportRecord.astro` で見せるだけ。管理画面で保存しても、残る）。ほかの列（読み、SNS、提供の別など）は、フォームで直せるようにしておく（取り込みの「食い違い」を、管理画面で解けるように）
- ブルワリーのロゴを載せるときは、許可の記録（`image_permission`）が必須。`parseBreweryForm(values, { hasLogo: willHaveImage(form, いまのキー) })` の形で確かめる
- 営業の欄の見出しは「営業状況」（「状態」＝確認済みかどうか、と取り違えないように。画面のテストも「状態」の名前で欄を探している）
- 名前の重なりは、表の制約（UNIQUE）に任せる。作るときは `onConflictDoNothing()` で入らなかったことを見て、直すときはエラーを見分ける（`isUniqueError`）。スタイルの名前と別名の重なりだけは、表をまたぐので、先に調べる（`nameConflict`）
- 消せないもの（レビューの付いたビールなど）は、外部キーのエラーを見分ける（`isForeignKeyError`）。先に数えてから消す書き方にしない（数えたあとに足されると、すり抜ける）
- 「その他」のスタイル（`OTHER_STYLE_NAME`）は、名前と状態を変えさせず、消させない

### 集めたデータ（`data/`）

ブルワリーとビールを増やすときは、D1 に直接入れず、ファイル（`data/breweries/<取り込み用の名前>.yaml`）に書いて、`dip data check` → `dip data import` で取り込む。**書く前に `docs/data-guide.md` を読む**（集めてよいもの・いけないもの、項目、出典、紹介文の決まり）。

- 事実には、確かめたページ（出典）と日付を必ず付ける。分からない項目は書かない（推測で埋めない）。紹介文は写さず、事実をもとに自分の言葉で書く。画像・ロゴ・個人の名前や連絡先は集めない
- 書いた人とは別の人（別のエージェント）が、出典と突き合わせて確かめてから、取り込む
- ファイルの名前と、ビールの `key` は、一度取り込んだら変えない（DB の `import_key` と結んである）
- 取り込みは、足すのと、空の項目を埋めるのだけ。入っている値は上書きせず、食い違いは出すだけ（スタイルが「その他」のビールだけは、まだ決まっていないものとして、ファイルのスタイルに付け替える）。消さない。この決まりを変えるときは、`tests/worker/data-import.test.ts` を先に直す
- ファイルの項目を足すときは、`src/lib/data-files.ts`（読みと確かめ）・`src/lib/db/data-import.ts`（突き合わせ）・`docs/data-guide.md`（項目の表）の 3 か所をそろえる。DB に入れる値の日本語での呼び名は `src/lib/labels.ts`。管理画面のフォームにも足す（上の「管理画面」）
- ファイルと管理画面で同じにする決まり（読みに使える字、SNS のドメインなど）は、`src/lib/field-rules.ts` に書く。`data-files.ts` は YAML を読むので、Worker に載る側（ページ、`admin-forms.ts`）から import しない
- スタイルの解説（スタイルのページの本文）は、`data/styles/<名前>.yaml` に書く（`docs/data-guide.md` の「スタイルの解説」）。登録してある名前と結ぶ。登録にないスタイルは、`register` を書いたときだけ足す（足すときの 1 回だけ使い、登録したあとは管理画面が正。ビールを足すときに登録にないスタイルがあれば、一緒に足す。判断の順はスキル `collect-beer-data`）。解説（`beer_styles.guide`）はファイルが正で、取り込むたびにまるごと入れ替える。管理画面のフォームに入れない。数値の幅は、ブルワリーと同じく、空だけ埋めて、食い違いは出すだけ（ファイルに合わせるのは、tsubaki さんの了承のうえで `--overwrite-specs` を付けたときだけ）。この決まりを変えるときは、`tests/worker/style-import.test.ts` を先に直す
- 解説の項目を足すときは、`src/lib/style-guide.ts`（形と読み直し）・`src/lib/style-files.ts`（読みと確かめ）・`src/pages/styles/[id].astro`（出す所）・`docs/data-guide.md`（項目の表）をそろえる。`guide` の列には表の制約がないので、ページは `readStyleGuide()` を通したものだけを使う
- 資料（BJCP など）の文を写さない・訳しただけにしない。使うのは、分類の番号と名前、数値の幅、事実だけ
- 検証用・本番への取り込み（`node scripts/data.ts import --staging`／`--production`）は、tsubaki さんが行う

### その他の規約

- import は相対パス（`../lib/site.ts`）で書かず、`#/`（`src/`）と `#tests/`（`tests/`）で書く
- DB を読む関数（`src/lib/db/*.ts`）は、`Db`（`createDb` の戻り値）を引数で受け取る。ページからは `db()`（`src/lib/runtime.ts`）を渡す
- binding（`env.DB` など）は `import { env } from "cloudflare:workers"` で読む。Cloudflare 上の名前や id は `src/lib/cloudflare-resources.ts` に書く
- D1 は、1 つの文に渡せる値が 100 個まで。番号の並びを `inArray()` に渡すのは、数が決まっているとき（1 ページ分など）だけにして、それ以外は副問い合わせで絞る
- 名前の順に並べるものは、D1 の `ORDER BY name` で並べない（文字コードの順になり、カタカナとひらがな・濁点・大文字と小文字で分かれる）。`sortByName()`（`src/lib/name-order.ts`）で並べる。読み（`name_kana`）のある表は、読みも一緒に読んで渡す（読みの順になる。英数字で始まる名前は、読みがあっても名前のまま）。ページ送りのある一覧は、番号と名前を全部読む → 並べて 1 ページ分の番号を決める（`pageIds`）→ その番号だけ読み直して並べ直す（`inOrderOf`）、の 3 段（`listStyles` など）。数字の順（度数・苦味の専用ページ）も、同じ道（`selectBeerPage`）を通す
- 名前をキーワードで探すときは、`nameContains()`（`src/lib/db/search.ts`）。名前だけの列（スタイルとその別名）は `containsInAnyKana()`。D1 は、かなの種類を区別するので、名前の列に `contains()` を直接当てない（ひらがなで書くと、カタカナの名前に当たらない）。LIKE は使わない（D1 は、LIKE の言葉を 50 バイトまでしか受け付けず、長いキーワードで一覧が落ちる。`contains()` は `instr` で探す）
- 旧版の見た目に合わせる所は、旧版のコードではなく、本番で実際に出ているものを測って決める（書体・一覧の並び・レーダーチャートで、コードを読んだだけの判断が外れた。プランの「本番との見比べ」）
- 処理を足したら、テストも足す（通信しない関数は `tests/unit/`、D1・R2 を使うものは `tests/worker/`）
- TypeScript は、消すだけで JavaScript になる書き方だけを使う（`erasableSyntaxOnly`。スクリプトを Node でそのまま動かすため）。`enum` と、コンストラクタの引数での項目の宣言（`constructor(private readonly x: T)`）は使えない。項目は、クラスの中で宣言して、コンストラクタで代入する
- スクリプト（`scripts/`）から D1 を読み書きするときは、`src/lib/d1-cli.ts` の関数を通す（`d1Query`・`d1Run`・`d1Migrate`。どの環境に行うかは `readStage`）。`cf` を直接呼ぶ所を増やさない

## Git & GitHub ワークフロー

### コミットメッセージ

**フォーマット**: `(#<issue番号>) <prefix>: <メッセージ>`

**Prefix一覧**:

- `feat`: 新機能の追加
- `fix`: バグ修正
- `docs`: ドキュメントのみの変更
- `style`: コードの意味に影響しない変更（空白、フォーマット、セミコロン等）
- `refactor`: バグ修正や機能追加を伴わないコード変更
- `perf`: パフォーマンス改善
- `test`: テストの追加・修正
- `chore`: ビルドプロセスやツール、ライブラリの変更

**例**:

```bash
(#29) refactor: 認証ページをServer/Client Componentに分離
(#26) fix: ヘッダーのドロップダウンメニューが表示されない問題を修正
(#29) docs: Server Component優先のガイドラインを追加
```

**原則**:

- コミットはできるだけ細かいまとまりに分ける
- 1つのコミットは1つの論理的な変更を含む
- コミットメッセージは日本語で記述

### Pull Request

**Description形式**: Markdown形式で記述

**テンプレート**:

```markdown
## 概要

[変更の概要を簡潔に説明]

Closes #<issue番号>

## 変更内容

[主要な変更点を箇条書きで列挙]

## 確認事項

- [ ] チェック項目1
- [ ] チェック項目2

## テスト

- [ ] テスト項目1
- [ ] テスト項目2
```
