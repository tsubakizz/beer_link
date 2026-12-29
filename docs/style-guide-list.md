# スタイルの解説：出典の割り当て

登録してあるスタイル（「その他」を除く）を、どの資料で書くかの表。1〜3 が、はじめから登録してあった 83 件、5 が、あとから足したもの。書き方は `docs/data-guide.md` の「スタイルの解説」、進め方はスキル `write-style-guide`。

**書いたかどうかは、ここに書かない。** `data/styles/` にファイルがあるかで見る。

- BJCP の URL：`https://www.bjcp.org/style/2021/<番号>/<番号と記号>/<名前>/`（例：`/21/21C/hazy-ipa/`、`/21/21B/specialty-ipa-black-ipa/`）。番号は 2021 年版。書く前に、ページを開いて番号と名前を確かめる。付録のもの（X3・X4）だけは形が違う（`https://www.bjcp.org/beer-styles/x3-italian-grape-ale/`、`https://www.bjcp.org/beer-styles/x4-catharina-sour/`）

## 1. BJCP に自分のページがあるもの（60 件と、試作の 5 件）

| スタイル | BJCP 2021 |
|---|---|
| アメリカンウィート | 1D |
| クリームエール | 1C |
| インターナショナル・ダークラガー | 2C |
| チェコ・アンバーラガー | 3C |
| チェコ・ダークラガー | 3D |
| ヘレス | 4A |
| マイボック | 4C |
| ケルシュ | 5B |
| ドルトムンダー・エクスポート | 5C |
| ジャーマン・ピルスナー（試作） | 5D |
| メルツェン | 6A |
| ラオホビア | 6B |
| ボック | 6C（Dunkles Bock） |
| ウィンナーラガー | 7A |
| アルトビア | 7B |
| デュンケル | 8A |
| シュバルツビア | 8B |
| ドッペルボック | 9A |
| アイスボック | 9B |
| バルチックポーター | 9C |
| ヴァイツェン（試作） | 10A |
| デュンケルヴァイツェン | 10B |
| ヴァイツェンボック | 10C |
| ベストビター | 11B |
| ESB | 11C（Strong Bitter） |
| マイルドエール | 13A（Dark Mild） |
| イングリッシュ・ブラウンエール | 13B（British Brown Ale） |
| アイリッシュスタウト（試作） | 15B |
| ミルクスタウト | 16A（Sweet Stout） |
| オートミールスタウト | 16B |
| トロピカルスタウト | 16C |
| フォーリン・エクストラスタウト | 16D |
| オールドエール | 17B |
| ウィーヘヴィー | 17C |
| ペールエール（試作） | 18B（American Pale Ale） |
| アンバーエール | 19A（American Amber Ale） |
| カリフォルニア・コモン | 19B |
| インペリアルスタウト | 20C |
| IPA（試作） | 21A（American IPA） |
| ブラックIPA | 21B Specialty IPA: Black IPA |
| ブリュットIPA | 21B Specialty IPA: Brut IPA |
| レッドIPA | 21B Specialty IPA: Red IPA |
| ライIPA | 21B Specialty IPA: Rye IPA |
| ホワイトIPA | 21B Specialty IPA: White IPA |
| ヘイジーIPA | 21C |
| ダブルIPA | 22A |
| ベルリナーヴァイセ | 23A |
| フランダース・レッドエール | 23B |
| アウトブライン | 23C |
| ランビック | 23D |
| グーズ | 23E |
| フルーツランビック | 23F |
| ゴーゼ | 23G |
| 白ビール | 24A（Witbier） |
| ベルジャン・ペールエール | 24B |
| ビエール・ド・ギャルド | 24C |
| ベルジャン・ブロンドエール | 25A |
| セゾン | 25B |
| ベルジャン・ゴールデンストロングエール | 25C |
| デュッベル | 26B |
| トリペル | 26C |
| クアドルペル | 26D（Belgian Dark Strong Ale） |
| ケンタッキーコモン | 27 Historical Beer: Kentucky Common |
| イタリアン・グレープエール | X3（付録の、地域のスタイル） |
| カタリナサワー | X4（付録の、地域のスタイル） |

登録の名前と BJCP の名前の指す範囲が違うもの（括弧に BJCP の名前を書いた、マイルドエール・ボック・アンバーエールなど）は、`summary` に「BJCP の分類でいう◯◯のもの」と書く。

## 2. 総称（7 件）

1 つの分類に結べない。書き方は `docs/data-guide.md` の「総称のスタイル」。

| スタイル | 案内する先（登録してあるスタイル） | 登録がなく、文の中で触れるもの |
|---|---|---|
| ピルスナー | ボヘミアン・ピルスナー、ジャーマン・ピルスナー | |
| ラガー | インターナショナル・ペールラガー、ピルスナー、ヘレス、デュンケル、シュバルツビア、ウィンナーラガー、メルツェン、ボック | |
| スタウト | アイリッシュスタウト、ミルクスタウト、オートミールスタウト、フォーリン・エクストラスタウト、トロピカルスタウト、アメリカンスタウト、インペリアルスタウト | |
| ポーター | イングリッシュ・ポーター、アメリカンポーター、バルチックポーター | |
| バーレイワイン | イングリッシュ・バーレイワイン、アメリカン・バーレイワイン | |
| サワーエール | ベルリナーヴァイセ、ゴーゼ、ランビック、グーズ、フランダース・レッドエール、アウトブライン、カタリナサワー | |
| フルーツビール | フルーツランビック、カタリナサワー、イタリアン・グレープエール | BJCP 29A（Fruit Beer。土台のビールしだいで、数値の幅はない） |

## 3. BJCP に自分のページがないもの（11 件）

2026-12-30 に、tsubaki さんの了承で、BJCP 以外の出典も使って書いた。使った出典は、各ファイルの `sources`。下の表は、はじめに分かっていたこと。

- 使ったもの：醸造所の公式、生産者の団体（HORAL）、CC BY の論文、国税庁、専門の記事（Brew Your Own、The Brewers Journal、All About Beer、New School Beer）。どれも、事実だけを使い、誰の説明かを文に書いた
- Brew Your Own などの専門の記事は、利用規約が見つからなかった（著作権の表示だけ）。許可を得たわけではない
- 規約のために使わなかったもの：Founders、Stone、Firestone Walker、Hop Culture、Craft Beer & Brewing、Weihenstephan、Erdinger、Lindemans、Schneider Weisse、バイエルンの醸造者の団体、Comstock's、Great Lakes Brewing、Brauwelt、ビール酒造組合のサイト

| スタイル | 分かっていること |
|---|---|
| フランボワーズ、クリーク | BJCP は、フルーツランビック（23F）の中で扱う。23F のページにあることだけで、1 ページ分になるかを見る |
| クリスタルヴァイツェン | BJCP は、ヴァイツェン（10A）の中で触れるだけ。Brewers Association のガイドラインには、自分の項目がある |
| ウエストコーストIPA、セッションIPA、低アルコール/ノンアルコールビール、ペストリースタウト | Brewers Association のガイドラインに、同じか近い項目がある。BJCP は、セッションIPA を、Specialty IPA（21B）の強さの区分としてだけ書いている |
| ブラゴット | BJCP のミードのガイドラインの側にある（ビールの 2021 年版にはない） |
| コールドIPA、クワス、オイスタースタウト | どちらのガイドラインにも、項目が見当たらない |

## 4. 出典に使わない資料

**Brewers Association のもの（スタイルのガイドラインと、CraftBeer.com）は、出典に使わない。** CraftBeer.com を外すのは、2026-12-29 の tsubaki さんの決定（試作の 5 件から、合う料理とグラスの節ごと外した）。ガイドラインは、はじめから使っておらず、同じ扱いにする。上の 3 の表に「項目がある」と書いてあっても、そこからは書かない。別の出典を探す。

- ガイドラインの「Use of Guidelines」：再掲載するときは文を変えたり言い換えたりしないこと、商用では許可を求めること
- CraftBeer.com の利用規約：個人の非商用の利用を想定。一部でも、書面の同意なしに転載したり、それをもとに新しいものを作ったりしない

どちらも 2026-12-29 に確認した。このサイトは、収益化の予定がある。

## 5. あとから足したもの（28 件）

2026-12-30 に、tsubaki さんの了承で足した。どれも BJCP に自分のページがある。登録するときの値は、各ファイルの `register`。

| スタイル | BJCP 2021 | ファイル |
|---|---|---|
| ゴールデンエール | 18A Blonde Ale | `blonde-ale.yaml` |
| アメリカン・ブラウンエール | 19C | `american-brown-ale.yaml` |
| アメリカンポーター | 20A | `american-porter.yaml` |
| アメリカンスタウト | 20B | `american-stout.yaml` |
| アメリカン・バーレイワイン | 22C | `american-barleywine.yaml` |
| アイリッシュ・レッドエール | 15A | `irish-red-ale.yaml` |
| スコティッシュエール（総称の形） | 14A・14B・14C | `scottish-ale.yaml` |
| イングリッシュIPA | 12C | `english-ipa.yaml` |
| イングリッシュ・ポーター | 13C | `english-porter.yaml` |
| オーディナリービター | 11A | `ordinary-bitter.yaml` |
| イングリッシュ・バーレイワイン | 17D（URL は `/17/17D/english-barleywine/`） | `english-barleywine.yaml` |
| アメリカンラガー | 1B | `american-lager.yaml` |
| アメリカン・ライトラガー | 1A | `american-light-lager.yaml` |
| インターナショナル・ペールラガー | 2A | `international-pale-lager.yaml` |
| ボヘミアン・ピルスナー | 3B Czech Premium Pale Lager | `bohemian-pilsner.yaml` |
| フェストビア | 4B | `festbier.yaml` |
| ケラービア | 27 Historical Beer: Kellerbier | `kellerbier.yaml` |
| スパイス・ハーブビール | 30A Spice, Herb, or Vegetable Beer | `spice-herb-beer.yaml` |
| 木樽熟成ビール | 33A Wood-Aged Beer | `wood-aged-beer.yaml` |
| ブレットビア | 28A Brett Beer | `brett-beer.yaml` |

ビールのスタイルを決めるために足したもの（8 件。同じ日に、tsubaki さんの了承で）。BJCP にないものは、3 と同じ種類の資料で書いた（利用を制限する規約は見つからなかった、というだけで、許可を得たわけではない）。

| スタイル | 出典 | ファイル |
|---|---|---|
| ブラウンエール（総称） | BJCP 13B・19C | `brown-ale.yaml` |
| イングリッシュ・ペールエール（数値なし） | BJCP 11 の導入・11A・11B・11C・12B | `english-pale-ale.yaml` |
| ベルジャンIPA | BJCP 21B Specialty IPA: Belgian IPA | `belgian-ipa.yaml` |
| オーストラリアン・ペールエール（数値なし） | All About Beer、Brew Your Own、BJCP 12B | `australian-pale-ale.yaml` |
| インディア・ペールラガー | Brew Your Own | `india-pale-lager.yaml` |
| ヘイジーペールエール（数値なし） | Brew Your Own、The Brewers Journal、The Mad Fermentationist、BJCP 21C・18B | `hazy-pale-ale.yaml` |
| トリプルIPA（数値なし） | New School Beer、Brew Your Own、All About Beer、BJCP 22A | `triple-ipa.yaml` |
| サワーIPA（数値なし） | Hudson Valley・New Belgium の公式、Brew Your Own、All About Beer | `sour-ipa.yaml` |

規約のために使わなかったもの：Coopers、Coronado、Russian River、Beer Cartel、St Ives。

次の候補（BJCP にページがあり、まだ登録していないもの。足すかは tsubaki さんと決める）：ブリティッシュ・ゴールデンエール、ウィートワイン、ブラウンIPA、ベルジャン・シングル、サハティ、ロッゲンビア、グロジスキエ、禁酒法前のラガーなど、25 件ほど。ビールの側からは、ビター・レッドエール・ウィートエールの総称（それぞれ 1〜2 本が当たる。出典は未確認）。
