# 公開までの手順（tsubaki さんの作業）

2026-12-30 時点。上から順に進める。コマンドは、書いてある場所から動かす：

- **Mac**：`beer_link-renewal/` のターミナル
- **コンテナ**：`dip bash` で入った中。Cloudflare へのログインは、コンテナを抜けると消える。1 つの段階が終わるまで、抜けずに続ける

「Claude に頼む」と書いた所は、値を伝えてもらえれば、こちらで書いてコミットする。

## こちらで確かめてあること（2026-12-30）

- 型の検査 0 エラー、自動テスト 519 件、画面のテスト 188 件、検証用と本番のビルド：すべて通った（ログインで Google を主にし、クライアント ID を書いたあとに流した）
- 空の D1 に、下の 2-3・2-4 と同じ順でデータを入れて、手元の D1 と中身が同じになった（ブルワリー 65、ビール 332、スタイル 112）
- 確かめていないこと：本物の D1 でのマイグレーション（0003 以降）、本物のメール、Google でのログイン、ドメインの付け替え

---

## 1. 手元で見る（30 分くらい）

1. **Mac**：開発サーバーを立ち上げ直す。`dip down` → `dip up`
2. http://localhost:4331 を開いて、次を見る
   - トップ、スタイルの一覧と詳細（例：IPA）、ブルワリーの一覧と詳細、ビールの一覧と詳細（長い説明と補足情報のあるもの。例：反射炉ビヤの「早雲」）
   - スマホの幅でも見る
   - http://localhost:4331/admin （手元はログインなしで入れる）
3. 直したい所があれば、Claude に頼む。**2 へ進む前に済ませる**と、出し直しが要らない
4. 使っていないファイルを消す（任意）：`src/components/BreweryIcon.astro`。消したら Claude にコミットを頼む

## 2. 検証用に出す（1 時間くらい）

検証用（`https://staging.beer-link.com`）は、Access で閉じてあり、本番には影響しない。

### 2-1. push する

**Mac**：`git push -u origin renewal`

`renewal` への push では、GitHub Actions は検査だけをする。どこにも出ない。

### 2-2. ログインと、マイグレーション

1. **Mac**：`dip bash`
2. **コンテナ**：`npx cf auth login --device` → 出てきた URL をブラウザで開いて許可する
3. `npx cf auth whoami` で、自分のアカウントになっているかを見る
4. `node scripts/db.ts migrate --staging`
   - `0010_beer_supplement.sql` まで ✅ が並べばよい
   - **`0008_data_checks.sql` で止まったら、そこでやめて、エラーの文を Claude に渡す**（本物の D1 で通すのは、ここが初めて）

### 2-3. 旧版のデータを入れる

1. `node scripts/db.ts import-legacy legacy/supabase-export.json --dry-run`（件数だけ見る。`beer_styles 84`、`breweries 65`、`beers 7` なら、こちらで試したときと同じ）
2. `node scripts/db.ts import-legacy legacy/supabase-export.json --staging`

### 2-4. 集めたデータを入れる

1. `node scripts/data.ts import --overwrite-specs --staging`
2. 終わりに「新しいビール 325」と「検証用の D1 に入れた」が出る
3. もう一度、`node scripts/data.ts import --overwrite-specs --staging --dry-run`。「新しいブルワリー 0、新しいビール 0、項目を入れるブルワリー 0、項目を入れるビール 0」なら、全部入っている

**順番は必ず 2-3 → 2-4。** 2-3 をやり直したら、2-4 もやり直す（旧版の値に戻る項目があるため）。

### 2-5. Google のクライアントに、新しい帰り先を足す（先にやっておいてもよい）

ログインは Google が主で、メールのコードが予備。クライアントは、旧版で使っていたものを、検証用と本番で 1 つずつ使う。**クライアント ID は、設定に書いてある**（2026-12-30。`cloudflare-resources.ts` の `GOOGLE_CLIENT_IDS`）。

https://console.developers.google.com/auth/clients で、2 つのクライアントをそれぞれ開いて（本番の分は、4-4 までに済めばよい）：

1. 「承認済みのリダイレクト URI」に**足す**（1 文字でも違うと動かない）。前からある `…supabase.co/auth/v1/callback` は、旧版が使っているので消さない
   - 検証用（ID が `290581108765-ppgu…`）：`https://staging.beer-link.com/api/auth/callback/google`
   - 本番（ID が `290581108765-al78…`）：`https://beer-link.com/api/auth/callback/google`
2. シークレットの控えがあることを見る。なければ、同じ画面の Add Secret で新しく足す。出た値は、このときしか見られないので、パスワードの管理ツールに控える。前のシークレットは、消したり無効にしたりしない（旧版が使っている。2 つまで並べて使える）。シークレットは Claude に伝えない

画面の名前は変わっていることがある。半年使われていないクライアントは、Google が自動で消す（30 日前にメールが来る）。

### 2-6. secret を 4 つ入れる

同じコンテナの中で、1 つずつ。`read -rs KEY` のあとに値を貼って Enter（画面には出ない）。貼れたかは、`echo ${#KEY}` で文字数だけを見る（0 なら貼れていない。空のままでも、入れるコマンドは止まらない）。**入れた値は、あとから読み出せない。** 自動で作るログインの鍵のほかは、パスワードの管理ツールに控えておく。

1. ログインの鍵（自動で作る）
   ```bash
   KEY=$(node -e 'console.log(require("node:crypto").randomBytes(32).toString("base64"))')
   npx cf workers secrets update BETTER_AUTH_SECRET --mode staging --type secret_text --text "$KEY"
   ```
2. Resend の API キー（Resend の画面 → API Keys で作る。旧版のキーの控えがあれば、それでもよい）。同じ画面の Domains で、`beer-link.com` が Verified になっているかも見る（なっていないと、メールが送れない）
   ```bash
   read -rs KEY
   npx cf workers secrets update RESEND_API_KEY --mode staging --type secret_text --text "$KEY"
   ```
3. お問い合わせの知らせを受け取る、自分のメールアドレス
   ```bash
   read -rs KEY
   npx cf workers secrets update CONTACT_EMAIL --mode staging --type secret_text --text "$KEY"
   ```
4. Google のクライアント シークレット（2-5 で控えた、**検証用の**もの）
   ```bash
   read -rs KEY
   npx cf workers secrets update GOOGLE_CLIENT_SECRET --mode staging --type secret_text --text "$KEY"
   ```
5. `npx cf workers secrets list --mode staging` で、4 つの名前が並ぶことを見る

### 2-7. 出す

1. `npm run deploy:staging`
2. `https://staging.beer-link.com/healthz` を開く。Access のログインのあとに `{"stage":"staging","db":"ok","media":"ok"}` が出ればよい

`staging` ブランチへの push では出さない（GitHub の `staging` は旧版のままで、履歴がつながっていない）。

### 2-8. 検証用で確かめる

- [ ] トップ、スタイル・ブルワリー・ビールの一覧と詳細が開く
- [ ] Google でログイン：旧版で使っていたメールアドレスの Google アカウントを選ぶ → マイページが開き、前の表示名・レビュー・お気に入りがある
- [ ] ログアウト → 同じメールアドレスで、今度はコード：コードが届く → 入れる → 同じマイページが開く
- [ ] 旧版で使っていない Google アカウントがあれば、それでも入ってみる → 新しい会員になり、表示名は空。マイページで表示名を付ける
- [ ] レビューを 1 件書く → 直す → 消す。写真も 1 枚付けてみる
- [ ] お気に入りの付け外し
- [ ] お問い合わせを送る → 自分に知らせが届く → `/admin/contacts` に出る
- [ ] ビールの申請 → `/admin/beers` で確認済みにする → 公開のページに出る（終わったら削除）
- [ ] スマホの実機で、一通り見る

おかしい所があれば、URL と見えたものを Claude に伝える。

## 3. 公開の前に決めること・用意すること

| # | すること | くわしく |
|---|---|---|
| 3-1 | プライバシーポリシーと利用規約を読む | 検証用の `/privacy` と `/terms`。直す所があれば Claude に伝える。「最終更新日」は 2026年12月30日 にした（制定日は 2025年12月15日 のまま） |
| 3-2 | Google のアプリを「公開」にする | https://console.developers.google.com/auth/audience の「対象（Audience）」で、公開の状態が「テスト中（Testing）」なら「本番環境（In production）」にする。テスト中のままだと、登録したテストユーザーしか入れないことがある。求めるのはメールアドレスと基本のプロフィールだけなので、審査を求められたら、画面の文を Claude に見せる |
| 3-3 | 機械よけを入れるか決める | いまは、ログインのコードとお問い合わせのメールを、機械が大量に送らせることを止められない。**公開の前に、Cloudflare Turnstile を入れるのがおすすめ**。決めたら Claude が作る |
| 3-4 | GitHub の secret を足す | GitHub の `beer_link` → Settings → Secrets and variables → Actions → New repository secret。名前 `CLOUDFLARE_ACCOUNT_ID`、値は Cloudflare のアカウント ID（`npx cf auth whoami` か、Cloudflare の画面で見られる）。`CLOUDFLARE_API_TOKEN` は、もうあるはず |

## 4. 本番の準備（旧版のサイトには影響しない）

### 4-1. D1 を作る（済み。2026-12-30。id も設定に書いた）

1. **Mac** `dip bash` → **コンテナ** `npx cf auth login --device`
2. `npx cf d1 create --name beer-link --primary-location-hint apac`
3. 出てきた id を Claude に伝える（`D1_IDS.production` に書く。秘密ではない）

### 4-2. 管理画面を閉じる（済み。2026-12-30。AUD も設定に書いた）

1. Cloudflare の画面 → Zero Trust → Access controls → Applications で、アプリを新しく作る（Self-hosted。検証用のアプリと同じ作り方）
2. ドメインは `beer-link.com`、パスは `admin`。許可するのは、自分のメールアドレスだけ
3. アプリの AUD（Application Audience Tag。検証用のときに見たのと同じ場所）を Claude に伝える（`ACCESS.production` に書く。秘密ではない）

画面の名前は変わっていることがある。Access の設定が足りなくても、Worker の側が 403 で止めるので、管理画面が開いたままにはならない。

### 4-3. データを入れる

Claude が 4-1・4-2 の値を書いてコミットしたあとに。

1. 旧版のデータを取り直す（2026-12-27 のあとに、旧版で何か書いたなら）：Supabase の SQL Editor で `scripts/legacy-export.sql` を流し、結果を `legacy/supabase-export.json` に上書きする
2. **コンテナ**で、順に
   ```bash
   node scripts/db.ts migrate --production
   node scripts/db.ts import-legacy legacy/supabase-export.json --production
   node scripts/data.ts import --overwrite-specs --production
   node scripts/data.ts import --overwrite-specs --production --dry-run
   ```
   最後の結果が、2-4 の 3 と同じく全部 0 ならよい

### 4-4. 最初のデプロイ

**ドメインは、もう設定に書いてある（2026-12-30）。** まだこのデプロイをしていないなら、3 の前に、5 の 2（旧版からドメインを外す）をする。3 のデプロイが、そのまま切り替えになるので、5 の 3 は要らない。

1. **コンテナ**：ログインの鍵を作る。**検証用とは別の値にする**
   ```bash
   node -e 'console.log(require("node:crypto").randomBytes(32).toString("base64"))'
   ```
2. `beer_link-renewal/.secrets.production` を、エディタで作る（git には入らない）
   ```
   BETTER_AUTH_SECRET=（1 で作った値）
   RESEND_API_KEY=（Resend の API キー）
   CONTACT_EMAIL=（自分のメールアドレス）
   GOOGLE_CLIENT_SECRET=（2-5 で控えた、本番のクライアント シークレット。検証用とは別の値）
   ```
   値に `$` が入っていたら `\$` と書く
3. **コンテナ**：`npx cf deploy --mode production --secrets-file .secrets.production`
4. `npx cf workers secrets list --mode production` で名前が並んだら、`.secrets.production` を消す

## 5. 本番を切り替える（2026-12-30 に切り替えた）

**残っている確かめ**：管理画面に入れること、Google とメールのコードでのログイン、お問い合わせのメール（どれも、本人のアカウントが要る）。下の 4 で印を付けた所は、外から見て確かめた。

**付け替えのあいだ、サイトが数分開かなくなることがある。** 流入がほぼないので、いつやってもよい。

1. 本番のドメインを設定に書く（済み。2026-12-30。`DOMAINS.production`）。**ここから先は、本番に出すと、beer-link.com に付けようとする**
2. **Cloudflare の画面**：Workers & Pages → `beer-link-production`（旧版）→ Settings → Domains & Routes で、`beer-link.com` と `www.beer-link.com` を外す。**旧版の Worker そのものは消さない**（戻すときに使う）
   - 外さずに次へ進むと、「ほかの Worker に付いている」というエラー（409）になるはず
3. **コンテナ**：`npm run deploy:production`
4. 確かめる
   - [x] `https://beer-link.com/healthz` が `{"stage":"production","db":"ok","media":"ok"}`
   - [x] トップと、いくつかの詳細が開く。`https://www.beer-link.com` を開くと、`https://beer-link.com` に移る
   - [x] シークレットウィンドウで `/admin` を開くと、Access のログインが出る
   - [ ] そこから入ると、管理画面が開く
   - [ ] お問い合わせを送ると、自分に知らせが届き、`/admin/contacts` に出る
   - [ ] 前からのメールアドレスで、Google でも、メールのコードでもログインできる
   - [x] ページのソースに `googletagmanager` がある
5. **戻すとき**：画面で `beer-link`（新しいほう）からドメイン 2 つを外し、`beer-link-production` に付け直す（Settings → Domains & Routes → Add → Custom Domain）

## 6. `main` に入れる

**5 が済んでから。** 3-4 の secret も先に入れておく。

1. **Mac**：`git push`
2. GitHub で、`renewal` → `main` のプルリクエストを作る。検査が通ったらマージする
3. マージすると、GitHub Actions が新しい版を本番に出す（中身は 5 と同じ）。Actions の `deploy` が緑になることを見る。権限が足りずに落ちたら、エラーに出た権限を API トークンに足す

これより後は、`main` に push すると本番に出る。表を変えたときだけ、先に `node scripts/db.ts migrate --production` を手で流す。

## 7. 切り替えたあと

1. **Search Console**（https://search.google.com/search-console）：`beer-link.com` を登録し、サイトマップに `https://beer-link.com/sitemap.xml` を送る。数日後に、エラーが出ていないかを見る
2. **GTM**：購入リンクのクリックを数える設定。手順は `docs/monetization.md` の 3
3. **1〜2 か月ようすを見てから**：旧版の Worker（`beer-link-production`）と Supabase を止める。先に、Supabase の控えを取っておく。止めたら、Google のクライアントから、Supabase の帰り先と、前のシークレットを外す
4. 収益化の続きは `docs/monetization.md`

## 困ったとき

| 起きたこと | すること |
|---|---|
| コマンドが認証のエラーになる | コンテナを抜けるとログインが消える。`npx cf auth login --device` からやり直す |
| デプロイが「secret がない」で止まる | 2-6（本番は 4-4）の名前が全部入っているか、`npx cf workers secrets list --mode staging` で見る |
| デプロイが「Cloudflare 側に変更がある」で止まる | 画面や `secrets update` での変更が元のことがある。エラーの文を Claude に見せてから、`--force` を付けるか決める |
| 検証用の全ページが 403 | Access のアプリの AUD と、`cloudflare-resources.ts` の `ACCESS.staging` が合っているかを見る |
| 検証用・本番で、Google のボタンが出ない | 考えられるのは 2 つ。デプロイが途中で止まって前の版が出たままか、`GOOGLE_CLIENT_SECRET` が空。2-6 の 4 を文字数を見ながらやり直してから、もう一度デプロイし、最後まで通ったかを見る（手元の localhost:4331 では、もともと出ない） |
| Google の画面で `redirect_uri_mismatch` と出る | 2-5 の 1 の URI が、1 文字も違わずに入っているかを見る（直してから効くまで、少しかかることがある） |
| Google の画面で、アクセスできない・ブロックされたと出る | 公開の状態が「テスト中」なら、3-2 をするか、そのアカウントをテストユーザーに足す |
| Google から戻ると「Google でログインできませんでした」と出る | 使ったメールアドレスが旧版のものかどうかと、時刻を Claude に伝える |
| コードのメールが届かない | 迷惑メールを見る → Resend の画面の Logs を見る。同じ宛先へは 60 秒あける |
| データの取り込みが途中で止まった | 同じコマンドをもう一度流してよい（同じ結果になる） |
