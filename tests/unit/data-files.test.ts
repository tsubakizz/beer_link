// 集めたデータのファイル（data/breweries/*.yaml）の、読みと確かめ（src/lib/data-files.ts）。

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { stringify } from "yaml";
import { checkAcrossFiles, isDate, parseBreweryFile, todayInJapan, undecidedStyles, urlsOf } from "#/lib/data-files.ts";
import { isJanCode } from "#/lib/field-rules.ts";

const TODAY = "2026-12-28";
const parse = (text: string, key = "mihon-brewing") => parseBreweryFile(key, text, { today: TODAY });

const SOURCE = { url: "https://example.com/about", fetched: "2026-12-27" };
/** 必ず要る項目だけのブルワリー */
const BREWERY = { name: "見本ブルーイング", verified: "2026-12-28", sources: [SOURCE] };
/** 必ず要る項目だけのビール */
const BEER = { key: "pale-ale", name: "ペールエール", sources: [SOURCE] };

/** 項目を足した（undefined なら外した）ブルワリーを読む */
const brewery = (fields: Record<string, unknown> = {}) => parse(stringify({ ...BREWERY, ...fields }));
const beer = (fields: Record<string, unknown> = {}) => brewery({ beers: [{ ...BEER, ...fields }] });

// 人が書く形（コメント、引用符、複数行）のままの見本
const FULL = `
# 見本
name: 見本ブルーイング
name_kana: みほんぶるーいんぐ
name_en: Mihon Brewing
prefecture: 山形県
address: 山形県見本市1-2-3
latitude: 38.36
longitude: 140.37
founded_year: 2018
status: 営業中
website: https://example.com/
x: https://x.com/mihon
instagram: https://www.instagram.com/mihon/
facebook: https://www.facebook.com/mihon
official_shop: https://shop.example.com/
short_description: 見本の町の小さな醸造所。
description: |
  1 段落目。

  2 段落目。
verified: 2026-12-28
sources:
  - url: https://example.com/about
    fetched: 2026-12-27
    note: 所在地と創業の年
beers:
  - key: koji-weizen
    name: "#006 KOJI【こうじ】"
    name_kana: こうじ
    name_en: KOJI
    style: ヴァイツェン
    abv: 6.0
    ibu: 12
    availability: 定番
    jan: "4901234567894"
    official_url: https://example.com/beers/koji
    short_description: 麹を使った白ビール。
    description: 説明。
    supplement: |
      原材料：麦芽、麹
      合う料理：和食
    verified: 2026-12-20
    sources:
      - url: https://example.com/beers/koji
        fetched: 2026-12-20
  - key: pale-ale
    name: ペールエール
    sources:
      - url: https://example.com/beers
        fetched: 2026-12-27
`;

describe("ファイルを読む", () => {
  it("必ず要るのは、名前・確かめた日・出典だけ。ほかは空（営業の状態は、営業中）", () => {
    expect(brewery()).toEqual({
      problems: [],
      entry: {
        key: "mihon-brewing",
        name: "見本ブルーイング",
        nameKana: null,
        nameEn: null,
        prefecture: null,
        address: null,
        latitude: null,
        longitude: null,
        foundedYear: null,
        operatingStatus: "open",
        websiteUrl: null,
        xUrl: null,
        instagramUrl: null,
        facebookUrl: null,
        officialShopUrl: null,
        shortDescription: null,
        description: null,
        verifiedOn: "2026-12-28",
        sources: [SOURCE],
        beers: [],
      },
    });
  });

  it("全部の項目を書いたファイル", () => {
    const { entry, problems } = parse(FULL);
    expect(problems).toEqual([]);
    expect(entry).toMatchObject({
      nameKana: "みほんぶるーいんぐ",
      nameEn: "Mihon Brewing",
      prefecture: "山形県",
      address: "山形県見本市1-2-3",
      latitude: 38.36,
      longitude: 140.37,
      foundedYear: 2018,
      operatingStatus: "open",
      websiteUrl: "https://example.com/",
      xUrl: "https://x.com/mihon",
      instagramUrl: "https://www.instagram.com/mihon/",
      facebookUrl: "https://www.facebook.com/mihon",
      officialShopUrl: "https://shop.example.com/",
      shortDescription: "見本の町の小さな醸造所。",
      description: "1 段落目。\n\n2 段落目。",
      sources: [{ url: "https://example.com/about", fetched: "2026-12-27", note: "所在地と創業の年" }],
    });
    expect(entry?.beers[0]).toEqual({
      key: "koji-weizen",
      name: "#006 KOJI【こうじ】",
      nameKana: "こうじ",
      nameEn: "KOJI",
      style: "ヴァイツェン",
      customStyleText: null,
      abv: 6,
      ibu: 12,
      availability: "regular",
      janCode: "4901234567894",
      officialUrl: "https://example.com/beers/koji",
      shortDescription: "麹を使った白ビール。",
      description: "説明。",
      supplement: "原材料：麦芽、麹\n合う料理：和食",
      verifiedOn: "2026-12-20",
      sources: [{ url: "https://example.com/beers/koji", fetched: "2026-12-20" }],
    });
  });

  it("ビールの確かめた日は、書いていなければ、ブルワリーと同じ", () => {
    expect(parse(FULL).entry?.beers[1]).toMatchObject({ key: "pale-ale", verifiedOn: "2026-12-28", availability: null, abv: null });
  });

  it("閉じたブルワリー", () => {
    expect(brewery({ status: "閉業" }).entry?.operatingStatus).toBe("closed");
  });

  it("不備があれば、entry を返さない。不備は、見つけたものを全部出す", () => {
    const result = brewery({ name: undefined, verified: undefined, sources: undefined });
    expect(result.entry).toBeNull();
    expect(result.problems).toEqual([
      "verified：書いていない（必ず要る）",
      "name：書いていない（必ず要る）",
      "sources：書いていない（どのページで確かめたかを、1 つ以上書く）",
    ]);
  });

  it("YAML として読めないもの、項目の並びでないもの", () => {
    expect(parse("name: [閉じていない").problems[0]).toMatch(/^YAML として読めない：/);
    expect(parse("- name: 並びで書いた").problems).toEqual(["「項目: 値」の並びで書く"]);
    expect(parse("").problems).toEqual(["「項目: 値」の並びで書く"]);
    // 同じ項目を 2 回書いたら、後ろで上書きせずに、止める
    expect(parse(`${stringify(BREWERY)}name: もう 1 回\n`).problems[0]).toMatch(/^YAML として読めない：/);
  });

  it("ファイルの名前は、英小文字・数字・ハイフンだけ", () => {
    expect(parse(stringify(BREWERY), "brewlab-108").problems).toEqual([]);
    for (const key of ["Mihon-Brewing", "mihon_brewing", "見本", "-mihon", "mihon--brewing", "a".repeat(61)]) {
      expect(parse(stringify(BREWERY), key).problems).toEqual([
        "ファイルの名前：英小文字・数字・ハイフンだけで、60 文字までにする（例：brewlab-108.yaml）",
      ]);
    }
  });
});

describe("項目の確かめ", () => {
  it("知らない項目は、書き間違いとして出す", () => {
    expect(brewery({ adress: "山形県" }).problems).toEqual([expect.stringMatching(/^adress：知らない項目（書けるのは name・/)]);
    expect(beer({ ABV: 5 }).problems).toEqual([expect.stringMatching(/^beers の 1 件目「ペールエール」の ABV：知らない項目（書けるのは key・/)]);
  });

  it("文字の項目に、数や true/false を書いたら断る（引用符で囲んでもらう）", () => {
    expect(brewery({ name: 108 }).problems).toEqual(["name：文字で書く（数や true/false に見える値は、引用符で囲む）"]);
    expect(beer({ jan: 4901234567894 }).problems).toEqual([
      "beers の 1 件目「ペールエール」の jan：文字で書く（数や true/false に見える値は、引用符で囲む）",
    ]);
  });

  it("長さと、1 行の項目の改行", () => {
    expect(brewery({ short_description: "あ".repeat(100) }).problems).toEqual([]);
    expect(brewery({ short_description: "あ".repeat(101) }).problems).toEqual(["short_description：100 文字まで（いまは 101 文字）"]);
    expect(brewery({ address: "1 行目\n2 行目" }).problems).toEqual(["address：1 行で書く（改行やタブは入れられない）"]);
    expect(brewery({ description: "1 行目\n2 行目" }).problems).toEqual([]);
  });

  it("補足情報は、決まった見出しの「見出し：中身」だけ", () => {
    expect(parse(FULL.replace("合う料理：和食", "容量：350ml")).problems).toEqual([
      expect.stringMatching(/^beers の 1 件目「#006 KOJI【こうじ】」の supplement：「容量：350ml」は「見出し：中身」の形ではない/),
    ]);
  });

  it("読みは、ひらがなと「ー」だけ", () => {
    expect(brewery({ name_kana: "ぶるーらぼいちまるはち" }).problems).toEqual([]);
    for (const value of ["ブルーラボ", "ぶるー らぼ", "ぶるーらぼ108", "ぶるーらぼ・いち"]) {
      expect(brewery({ name_kana: value }).problems).toEqual([expect.stringMatching(/^name_kana：ひらがなと「ー」だけで書く/)]);
    }
  });

  it("都道府県は、決まった名前だけ", () => {
    expect(brewery({ prefecture: "東京都" }).problems).toEqual([]);
    expect(brewery({ prefecture: "東京" }).problems).toEqual(["prefecture：都道府県の名前を、「県」「府」「都」まで書く（例：山形県）"]);
  });

  it("緯度と経度は、両方書く。都道府県があるのに日本の外なら、断る", () => {
    expect(brewery({ latitude: 38.36 }).problems).toEqual(["longitude：緯度と経度は、両方書くか、両方書かない"]);
    expect(brewery({ longitude: 140.37 }).problems).toEqual(["latitude：緯度と経度は、両方書くか、両方書かない"]);
    expect(brewery({ latitude: 91, longitude: 140 }).problems).toEqual(["latitude：-90〜90 の数で書く", "latitude：緯度と経度は、両方書くか、両方書かない"]);
    expect(brewery({ prefecture: "山形県", latitude: 140.37, longitude: 38.36 }).problems).toEqual([
      "latitude：-90〜90 の数で書く",
      "latitude：緯度と経度は、両方書くか、両方書かない",
    ]);
    expect(brewery({ prefecture: "山形県", latitude: 48.85, longitude: 2.35 }).problems).toEqual([
      "latitude：日本の範囲の外になっている（緯度と経度を、逆に書いていないか）",
    ]);
    // 都道府県を書いていなければ、場所は問わない
    expect(brewery({ latitude: 48.85, longitude: 2.35 }).problems).toEqual([]);
  });

  it("創業の年は、整数で、確かめた日より先にならない", () => {
    expect(brewery({ founded_year: 2026 }).problems).toEqual([]);
    expect(brewery({ founded_year: 2027 }).problems).toEqual(["founded_year：確かめた日（verified）より先の年になっている"]);
    expect(brewery({ founded_year: 999 }).problems).toEqual(["founded_year：1000〜2100 の間で書く"]);
    expect(brewery({ founded_year: 2018.5 }).problems).toEqual(["founded_year：整数で書く"]);
    expect(brewery({ founded_year: "2018" }).problems).toEqual(["founded_year：数で書く（引用符で囲まない）"]);
  });

  it("URL は http(s) だけ。SNS は、そのサイトのものだけ", () => {
    expect(brewery({ website: "javascript:alert(1)" }).problems).toEqual(["website：http:// か https:// で始まる URL を書く"]);
    expect(brewery({ website: "example.com" }).problems).toEqual(["website：http:// か https:// で始まる URL を書く"]);
    expect(brewery({ x: "https://twitter.com/mihon", instagram: "https://instagram.com/mihon", facebook: "https://facebook.com/mihon" }).problems).toEqual([]);
    expect(brewery({ x: "https://example.com/mihon" }).problems).toEqual(["x：x.com か twitter.com の URL を書く"]);
    expect(brewery({ instagram: "https://x.com/mihon" }).problems).toEqual(["instagram：instagram.com の URL を書く"]);
    expect(brewery({ facebook: "https://facebook.com.example.com/mihon" }).problems).toEqual(["facebook：facebook.com の URL を書く"]);
  });

  it("日付は、実際にある日で、今日まで", () => {
    expect(brewery({ verified: "2026-12-29" }).problems).toEqual(["verified：先の日付は書けない（今日は 2026-12-28）"]);
    expect(brewery({ verified: "2026-02-30" }).problems).toEqual(["verified：日付を YYYY-MM-DD で書く（例：2026-12-28）"]);
    expect(brewery({ verified: "2026/12/28" }).problems).toEqual(["verified：日付を YYYY-MM-DD で書く（例：2026-12-28）"]);
  });

  it("営業の状態と、提供の別は、決まった呼び名だけ", () => {
    expect(brewery({ status: "休業中" }).problems).toEqual(["status：営業中・閉業 のどれかを書く"]);
    expect(beer({ availability: "通年" }).problems).toEqual(["beers の 1 件目「ペールエール」の availability：定番・季節・限定・終売 のどれかを書く"]);
    for (const [label, value] of [
      ["定番", "regular"],
      ["季節", "seasonal"],
      ["限定", "limited"],
      ["終売", "discontinued"],
    ] as const) {
      expect(beer({ availability: label }).entry?.beers[0]?.availability).toBe(value);
    }
  });
});

describe("出典", () => {
  it("URL と取得した日が要る。覚え書きは任意", () => {
    expect(brewery({ sources: [{ url: "https://example.com/" }] }).problems).toEqual(["sources の 1 件目の fetched：書いていない（必ず要る）"]);
    expect(brewery({ sources: [{ fetched: "2026-12-27" }] }).problems).toEqual(["sources の 1 件目の url：書いていない（必ず要る）"]);
    expect(brewery({ sources: [{ ...SOURCE, fetched: "2026-12-29" }] }).problems).toEqual([
      "sources の 1 件目の fetched：先の日付は書けない（今日は 2026-12-28）",
    ]);
    expect(brewery({ sources: [{ ...SOURCE, memo: "x" }] }).problems).toEqual(["sources の 1 件目の memo：知らない項目（書けるのは url・fetched・note）"]);
  });

  it("空の並び、並びでないもの、同じ URL の 2 回目", () => {
    expect(brewery({ sources: [] }).problems).toEqual(["sources：書いていない（どのページで確かめたかを、1 つ以上書く）"]);
    expect(brewery({ sources: "https://example.com/" }).problems).toEqual(["sources：「- 項目: 値」の並びで書く"]);
    expect(brewery({ sources: [SOURCE, SOURCE] }).problems).toEqual(["sources の 2 件目の url：同じ URL を 2 回書いている"]);
  });

  it("ビールにも、1 つずつ要る", () => {
    expect(beer({ sources: undefined }).problems).toEqual([
      "beers の 1 件目「ペールエール」の sources：書いていない（どのページで確かめたかを、1 つ以上書く）",
    ]);
  });
});

describe("ビール", () => {
  it("key と名前が要る", () => {
    expect(beer({ key: undefined }).problems).toEqual(["beers の 1 件目「ペールエール」の key：書いていない（必ず要る）"]);
    expect(beer({ name: undefined }).problems).toEqual(["beers の 1 件目の name：書いていない（必ず要る）"]);
    expect(beer({ key: "Pale Ale" }).problems).toEqual(["beers の 1 件目「ペールエール」の key：英小文字・数字・ハイフンだけで書く（例：koji-weizen）"]);
  });

  it("スタイルの決まっていないビール（「その他」と、書いていないもの）を選び出す", () => {
    const undecided = (fields: Record<string, string>) => undecidedStyles([beer(fields).entry!]).map((row) => row.customStyleText);
    expect(undecided({ custom_style: "麹のヴァイツェン" })).toEqual(["麹のヴァイツェン"]);
    expect(undecided({})).toEqual([null]);
    expect(undecided({ style: "ヴァイツェン" })).toEqual([]);
  });

  it("登録にないスタイルは、「その他」にして、名前を custom_style に書く", () => {
    expect(beer({ custom_style: "麹のヴァイツェン" }).entry?.beers[0]).toMatchObject({ style: "その他", customStyleText: "麹のヴァイツェン" });
    expect(beer({ style: "その他", custom_style: "麹のヴァイツェン" }).entry?.beers[0]).toMatchObject({ style: "その他", customStyleText: "麹のヴァイツェン" });
    expect(beer({ style: "ヴァイツェン", custom_style: "麹のヴァイツェン" }).problems).toEqual([
      "beers の 1 件目「ペールエール」の custom_style：登録にないスタイルのときだけ書く（style は書かないか、「その他」にする）",
    ]);
  });

  it("度数は 0〜100（小数は 2 桁まで）、IBU は 0〜200 の整数", () => {
    expect(beer({ abv: 5.25, ibu: 0 }).problems).toEqual([]);
    expect(beer({ abv: 101 }).problems).toEqual(["beers の 1 件目「ペールエール」の abv：0〜100 の間で書く"]);
    expect(beer({ abv: 5.255 }).problems).toEqual(["beers の 1 件目「ペールエール」の abv：小数は 2 桁まで"]);
    expect(beer({ abv: "5%" }).problems).toEqual(["beers の 1 件目「ペールエール」の abv：数で書く（引用符で囲まない）"]);
    expect(beer({ ibu: 35.5 }).problems).toEqual(["beers の 1 件目「ペールエール」の ibu：整数で書く"]);
    expect(beer({ ibu: 201 }).problems).toEqual(["beers の 1 件目「ペールエール」の ibu：0〜200 の間で書く"]);
  });

  it("JAN コードは、最後の桁の検査まで見る", () => {
    expect(beer({ jan: "4901234567894" }).problems).toEqual([]);
    expect(beer({ jan: "49123456" }).problems).toEqual([]);
    expect(beer({ jan: "4901234567895" }).problems).toEqual([expect.stringMatching(/の jan：8 桁か 13 桁の JAN コードを書く/)]);
    expect(beer({ jan: "490123456789" }).problems).toEqual([expect.stringMatching(/の jan：8 桁か 13 桁の JAN コードを書く/)]);
  });

  it("同じ key、同じ名前、似た名前（かなの種類・大文字と小文字・記号の違いだけ）は、断る", () => {
    const beers = (second: Record<string, unknown>) => brewery({ beers: [BEER, { ...BEER, key: "second", name: "2 つ目", ...second }] });
    expect(beers({}).problems).toEqual([]);
    expect(beers({ key: "pale-ale" }).problems).toEqual(["beers：同じ key が 2 つある（pale-ale）"]);
    expect(beers({ name: "ペールエール" }).problems).toEqual(["beers：同じ名前のビールが 2 つある（ペールエール）"]);
    expect(beers({ name: "ぺーるえーる" }).problems).toEqual(["beers：似た名前のビールがある（ペールエール と ぺーるえーる）。同じものなら 1 つにまとめる"]);
    expect(brewery({ beers: "ペールエール" }).problems).toEqual(["beers：「- 項目: 値」の並びで書く"]);
  });
});

describe("ファイルをまたぐ確かめ", () => {
  const entry = (key: string, name: string) => parse(stringify({ ...BREWERY, name }), key).entry!;

  it("同じブルワリー、似た名前のブルワリーを、2 つのファイルに書いていたら出す", () => {
    expect(checkAcrossFiles([entry("a", "A 醸造"), entry("b", "B 醸造")])).toEqual([]);
    expect(checkAcrossFiles([entry("a", "A 醸造"), entry("b", "A 醸造")])).toEqual(["同じ名前のブルワリーが 2 つある（A 醸造）"]);
    expect(checkAcrossFiles([entry("a", "Brewlab.108"), entry("b", "BREWLAB 108")])).toEqual([
      "似た名前のブルワリーがある（Brewlab.108 と BREWLAB 108）。同じものなら 1 つにまとめる",
    ]);
  });

  it("書いてある URL を、重なりなく集める", () => {
    expect(urlsOf(parse(FULL).entry!)).toEqual([
      "https://example.com/",
      "https://x.com/mihon",
      "https://www.instagram.com/mihon/",
      "https://www.facebook.com/mihon",
      "https://shop.example.com/",
      "https://example.com/about",
      "https://example.com/beers/koji",
      "https://example.com/beers",
    ]);
  });
});

describe("小さな道具", () => {
  it("日付", () => {
    expect(isDate("2026-12-28")).toBe(true);
    expect(isDate("2024-02-29")).toBe(true);
    expect(isDate("2026-02-29")).toBe(false);
    expect(isDate("2026-13-01")).toBe(false);
    expect(isDate("2026-1-1")).toBe(false);
  });

  it("今日の日付は、日本の時間で切る", () => {
    expect(todayInJapan(new Date("2026-12-27T14:59:59Z"))).toBe("2026-12-27");
    expect(todayInJapan(new Date("2026-12-27T15:00:00Z"))).toBe("2026-12-28");
  });

  it("JAN コードの検査", () => {
    expect(isJanCode("4901234567894")).toBe(true);
    expect(isJanCode("49123456")).toBe(true);
    expect(isJanCode("4901234567890")).toBe(false);
    expect(isJanCode("49123457")).toBe(false);
    expect(isJanCode("490123456789")).toBe(false);
    expect(isJanCode("49012345678９4")).toBe(false);
  });
});

describe("repo に置いてあるファイル", () => {
  const dir = "data/breweries";
  const files = existsSync(dir) ? readdirSync(dir).sort() : [];

  it("どれも .yaml で、検査を通る（dip data check と同じ）", () => {
    const today = todayInJapan();
    const entries = files.map((file) => {
      expect(file, `${dir}/${file}`).toMatch(/\.yaml$/);
      const result = parseBreweryFile(file.replace(/\.yaml$/, ""), readFileSync(`${dir}/${file}`, "utf8"), { today });
      expect(result.problems, `${dir}/${file}`).toEqual([]);
      return result.entry!;
    });
    expect(checkAcrossFiles(entries)).toEqual([]);
  });
});
