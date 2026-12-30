// 名前の順（src/lib/name-order.ts）で、DB を読む関数が並べていること。
// D1 の ORDER BY（文字コードの順）のままだと、大文字が小文字より前、ひらがながカタカナより前、「ヴ」がカタカナの最後、になる。
// 並べ方そのものの確かめは tests/unit/name-order.test.ts。ここは workerd の中で動くので、本番と同じ実行環境で並ぶことの確かめにもなる。

import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { NO_BEER_CONDITIONS } from "#/lib/beer-filters.ts";
import { listBeerFormOptions } from "#/lib/db/admin-beers.ts";
import { listBeerFilterOptions, listBeers } from "#/lib/db/beers.ts";
import { getBreweryDetail, listBreweries } from "#/lib/db/breweries.ts";
import { createDb } from "#/lib/db/client.ts";
import { getStyleDetail, listStyles } from "#/lib/db/styles.ts";
import { listSubmitOptions } from "#/lib/db/submissions.ts";
import { parseStyleFilters } from "#/lib/style-filters.ts";

const db = createDb(env.DB);
const namesOf = (rows: Array<{ name: string }>): Array<string> => rows.map((row) => row.name);

const BREWERIES = ["VectorBrewing", "VOYAGER BREWING", "あわぢびーる", "ウッドミルブルワリー・京都", "くじゅう高原ビール", "クラフトバンク", "六甲ビール"];
const STYLES = ["IPA", "ヴァイツェン", "ウィンナーラガー", "オイスタースタウト", "オートミールスタウト", "ビエール・ド・ギャルド", "ピルスナー"];
/** 公開のビール 15 件の、名前の順。「ランビック」だけが VectorBrewing のもので、ほかは VOYAGER BREWING のもの */
const BEERS = [
  "ipa no.1",
  "IPA no.2",
  "あさのラガー",
  "アサヒカワ",
  "ヴァイツェン 春",
  "うみのエール",
  "ゴールデンエール",
  "コールドIPA",
  "ヘイジーIPA",
  "ペールエール",
  "ベストビター",
  "ポーター",
  "ボック",
  "ラガー",
  "ランビック",
];

beforeAll(async () => {
  await env.DB.batch(
    [
      "INSERT INTO users (id, email) VALUES ('u1', 'u1@example.com')",
      `INSERT INTO breweries (id, name, status, submitted_by) VALUES
        (1, 'VOYAGER BREWING', 'approved', NULL),
        (2, 'VectorBrewing', 'approved', NULL),
        (3, 'クラフトバンク', 'approved', NULL),
        (4, 'くじゅう高原ビール', 'approved', NULL),
        (5, 'あわぢびーる', 'approved', NULL),
        (6, 'ウッドミルブルワリー・京都', 'approved', NULL),
        (7, '六甲ビール', 'approved', NULL),
        (8, 'u1 が申請中の醸造所', 'pending', 'u1')`,
      `INSERT INTO beer_styles (id, name, status, submitted_by) VALUES
        (1, 'ヴァイツェン', 'approved', NULL),
        (2, 'ウィンナーラガー', 'approved', NULL),
        (3, 'IPA', 'approved', NULL),
        (4, 'ピルスナー', 'approved', NULL),
        (5, 'ビエール・ド・ギャルド', 'approved', NULL),
        (6, 'オートミールスタウト', 'approved', NULL),
        (7, 'オイスタースタウト', 'approved', NULL),
        (8, 'その他', 'approved', NULL),
        (9, 'u1 が申請中のスタイル', 'pending', 'u1')`,
      `INSERT INTO beers (id, name, brewery_id, style_id, abv, ibu, status) VALUES
        (1, 'ヴァイツェン 春', 1, 1, 5.0, 15, 'approved'),
        (2, 'うみのエール', 1, 2, 6.5, 55, 'approved'),
        (3, 'IPA no.2', 1, 3, 7.5, 70, 'approved'),
        (4, 'ipa no.1', 1, 3, 4.0, 40, 'approved'),
        (5, 'ゴールデンエール', 1, 4, 4.5, 20, 'approved'),
        (6, 'コールドIPA', 1, 3, 6.0, 45, 'approved'),
        (7, 'ペールエール', 1, 5, 5.5, 35, 'approved'),
        (8, 'ヘイジーIPA', 1, 3, 6.5, 30, 'approved'),
        (9, 'ベストビター', 1, 7, 4.2, 30, 'approved'),
        (10, 'ポーター', 1, 6, 5.8, 28, 'approved'),
        (11, 'ボック', 1, 8, 7.0, 25, 'approved'),
        (12, 'あさのラガー', 1, NULL, 5.0, 18, 'approved'),
        (13, 'アサヒカワ', 1, NULL, 5.0, NULL, 'approved'),
        (14, 'ラガー', 1, NULL, NULL, 12, 'approved'),
        (15, 'ランビック', 2, NULL, 5.0, 5, 'approved'),
        (16, 'あ 申請中のビール', 1, 3, 5.0, 30, 'pending')`,
    ].map((statement) => env.DB.prepare(statement)),
  );
});

describe("一覧", () => {
  it("スタイル：「ヴ」は「ウ」の所。長音は母音として読む", async () => {
    const { styles, totalCount } = await listStyles(db, parseStyleFilters(new URLSearchParams()));
    expect(namesOf(styles)).toEqual(STYLES);
    expect(totalCount).toBe(7);
  });

  it("ブルワリー：大文字と小文字、ひらがなとカタカナを区別しない。ビールの数は、並べ直したあとの行に付く", async () => {
    const { breweries, totalCount } = await listBreweries(db, { q: null, prefectureId: null, page: 1 });
    expect(namesOf(breweries)).toEqual(BREWERIES);
    expect(breweries.map((brewery) => brewery.beerCount)).toEqual([1, 14, 0, 0, 0, 0, 0]);
    expect(totalCount).toBe(7);
  });

  it("ビール：英数字 → かな。濁点・半濁点のあるなしを区別しない", async () => {
    const { beers, totalCount } = await listBeers(db, { ...NO_BEER_CONDITIONS, page: 1 });
    expect(namesOf(beers)).toEqual(BEERS);
    expect(totalCount).toBe(15);
  });

  it("ビール：絞り込んでも、名前の順", async () => {
    const { beers } = await listBeers(db, { ...NO_BEER_CONDITIONS, abv: "medium", page: 1 });
    expect(namesOf(beers)).toEqual([
      "あさのラガー",
      "アサヒカワ",
      "ヴァイツェン 春",
      "うみのエール",
      "コールドIPA",
      "ヘイジーIPA",
      "ペールエール",
      "ポーター",
      "ボック",
      "ランビック",
    ]);
  });
});

describe("数字の小さい順（度数・苦味の段階のページ）", () => {
  it("度数の小さい順。同じ度数どうしは、名前の順", async () => {
    const { beers, totalCount } = await listBeers(db, { ...NO_BEER_CONDITIONS, abv: "medium", page: 1 }, "abv");
    expect(beers.map((beer) => [beer.abv, beer.name])).toEqual([
      [5, "あさのラガー"],
      [5, "アサヒカワ"],
      [5, "ヴァイツェン 春"],
      [5, "ランビック"],
      [5.5, "ペールエール"],
      [5.8, "ポーター"],
      [6, "コールドIPA"],
      [6.5, "うみのエール"],
      [6.5, "ヘイジーIPA"],
      [7, "ボック"],
    ]);
    expect(totalCount).toBe(10);
  });

  it("IBU の小さい順。同じ IBU どうしは、名前の順", async () => {
    const { beers } = await listBeers(db, { ...NO_BEER_CONDITIONS, bitterness: "medium", page: 1 }, "ibu");
    expect(beers.map((beer) => [beer.ibu, beer.name])).toEqual([
      [25, "ボック"],
      [28, "ポーター"],
      [30, "ヘイジーIPA"],
      [30, "ベストビター"],
      [35, "ペールエール"],
      [40, "ipa no.1"],
      [45, "コールドIPA"],
    ]);
  });

  it("数字のないビールは、最後", async () => {
    const byAbv = await listBeers(db, { ...NO_BEER_CONDITIONS, page: 1 }, "abv");
    expect(namesOf(byAbv.beers).at(0)).toBe("ipa no.1");
    expect(namesOf(byAbv.beers).at(-1)).toBe("ラガー");
    const byIbu = await listBeers(db, { ...NO_BEER_CONDITIONS, page: 1 }, "ibu");
    expect(namesOf(byIbu.beers).at(0)).toBe("ランビック");
    expect(namesOf(byIbu.beers).at(-1)).toBe("アサヒカワ");
  });
});

describe("ブルワリーの詳細のビール", () => {
  it("名前の順の、頭の 12 件（このブルワリーのビールの一覧の頭と同じ）。数は、全部の数", async () => {
    const detail = await getBreweryDetail(db, 1);
    const ofBrewery = BEERS.filter((name) => name !== "ランビック");
    expect(namesOf(detail?.beers ?? [])).toEqual(ofBrewery.slice(0, 12));
    expect(detail?.beerCount).toBe(14);

    const { beers } = await listBeers(db, { ...NO_BEER_CONDITIONS, breweryId: 1, page: 1 });
    expect(namesOf(beers)).toEqual(ofBrewery);
  });
});

describe("スタイルの詳細のビール", () => {
  it("名前の順（このスタイルのビールの一覧の頭と同じ）。番号の順ではない", async () => {
    const detail = await getStyleDetail(db, 3);
    // 番号の順なら「IPA no.2」（3 番）が先になる
    expect(namesOf(detail?.beers ?? [])).toEqual(["ipa no.1", "IPA no.2", "コールドIPA", "ヘイジーIPA"]);

    const { beers } = await listBeers(db, { ...NO_BEER_CONDITIONS, styleId: 3, page: 1 });
    expect(namesOf(beers)).toEqual(namesOf(detail?.beers ?? []));
  });
});

describe("選択肢", () => {
  it("ビールの絞り込み：スタイルとブルワリーは、名前の順", async () => {
    const options = await listBeerFilterOptions(db);
    expect(namesOf(options.styles)).toEqual(STYLES);
    expect(namesOf(options.breweries)).toEqual(["VectorBrewing", "VOYAGER BREWING"]);
  });

  it("申請のフォーム：名前の順。「その他」は最後", async () => {
    const options = await listSubmitOptions(db, "u1");
    expect(namesOf(options.breweries)).toEqual(["u1 が申請中の醸造所", ...BREWERIES]);
    expect(namesOf(options.styles)).toEqual(["IPA", "u1 が申請中のスタイル", ...STYLES.slice(1), "その他"]);
  });

  it("管理画面のフォーム：名前の順。「その他」は最後", async () => {
    const options = await listBeerFormOptions(db);
    expect(namesOf(options.breweries)).toEqual(["u1 が申請中の醸造所", ...BREWERIES]);
    expect(namesOf(options.styles)).toEqual(["IPA", "u1 が申請中のスタイル", ...STYLES.slice(1), "その他"]);
  });
});

describe("ページ送り", () => {
  it("ページの切れ目も、名前の順で決まる（かなの種類が違っても、続きの番号は次のページ）", async () => {
    const number = (index: number): string => String(index).padStart(2, "0");
    const katakana = Array.from({ length: 20 }, (_, index) => `ブルワリー ${number(index + 1)}`);
    const hiragana = Array.from({ length: 20 }, (_, index) => `ぶるわりー ${number(index + 21)}`);
    // ひらがなのものを先に入れる（番号の順でも、文字コードの順でも、ひらがなが先になる）
    const values = [...hiragana, ...katakana].map((name) => `('${name}')`).join(", ");
    await env.DB.prepare(`INSERT INTO breweries (name) VALUES ${values}`).run();

    const first = await listBreweries(db, { q: null, prefectureId: null, page: 1 });
    const second = await listBreweries(db, { q: null, prefectureId: null, page: 2 });
    expect(first.totalCount).toBe(47);
    expect(second.totalCount).toBe(47);
    expect(namesOf(first.breweries)).toEqual([...BREWERIES.slice(0, 6), ...katakana, ...hiragana.slice(0, 4)]);
    expect(namesOf(second.breweries)).toEqual([...hiragana.slice(4), "六甲ビール"]);
    expect((await listBreweries(db, { q: null, prefectureId: null, page: 3 })).breweries).toEqual([]);
  });
});

// ここから下は、沖縄県（47）のブルワリーを足して確かめる（上のテストの数を変えないように、都道府県で分ける）
describe("読み（name_kana）のある名前", () => {
  beforeAll(async () => {
    await env.DB.batch(
      [
        `INSERT INTO breweries (id, name, name_kana, name_en, prefecture_id, status) VALUES
          (101, '伊勢角屋麦酒', 'いせかどやびーる', 'ISEKADO', 47, 'approved'),
          (102, '麦雑穀工房', NULL, NULL, 47, 'approved'),
          (103, 'うみ醸造', NULL, NULL, 47, 'approved'),
          (104, 'Brewlab.108', 'ぶるーらぼいちまるはち', NULL, 47, 'approved'),
          (105, '箕面ビール', 'みのおびーる', 'Minoh Beer', 47, 'approved'),
          (106, 'やま醸造', NULL, NULL, 47, 'approved')`,
        `INSERT INTO beers (id, name, name_kana, name_en, brewery_id, status) VALUES
          (101, '神都麥酒', 'しんとびーる', 'Shinto Beer', 101, 'approved'),
          (102, 'ねこにひき', NULL, NULL, 101, 'approved'),
          (103, '#006 KOJI', 'こうじ', NULL, 101, 'approved'),
          (104, '麦の音', NULL, NULL, 101, 'approved'),
          (105, 'あかエール', NULL, NULL, 101, 'approved')`,
      ].map((statement) => env.DB.prepare(statement)),
    );
  });

  it("ブルワリー：読みがあれば、読みの所に来る。英数字で始まる名前は、名前のまま。読みのない漢字の名前は、最後", async () => {
    const { breweries, totalCount } = await listBreweries(db, { q: null, prefectureId: 47, page: 1 });
    expect(namesOf(breweries)).toEqual(["Brewlab.108", "伊勢角屋麦酒", "うみ醸造", "箕面ビール", "やま醸造", "麦雑穀工房"]);
    expect(totalCount).toBe(6);
  });

  it("ビール：一覧も、ブルワリーの詳細も、読みの順", async () => {
    const expected = ["#006 KOJI", "あかエール", "神都麥酒", "ねこにひき", "麦の音"];
    const { beers } = await listBeers(db, { ...NO_BEER_CONDITIONS, breweryId: 101, page: 1 });
    expect(namesOf(beers)).toEqual(expected);
    expect(namesOf((await getBreweryDetail(db, 101))?.beers ?? [])).toEqual(expected);
  });

  it("選択肢：ブルワリーは、読みの順。読みは、選択肢には付けない", async () => {
    const options = await listBeerFilterOptions(db);
    expect(options.breweries).toEqual([
      { id: 2, name: "VectorBrewing" },
      { id: 1, name: "VOYAGER BREWING" },
      { id: 101, name: "伊勢角屋麦酒" },
    ]);
    const kanji = (rows: Array<{ id: number; name: string }>) => namesOf(rows.filter((row) => row.id > 100));
    const inOrder = ["Brewlab.108", "伊勢角屋麦酒", "うみ醸造", "箕面ビール", "やま醸造", "麦雑穀工房"];
    expect(kanji((await listSubmitOptions(db, "u1")).breweries)).toEqual(inOrder);
    const formOptions = await listBeerFormOptions(db);
    expect(kanji(formOptions.breweries)).toEqual(inOrder);
    expect(formOptions.breweries.find((brewery) => brewery.id === 101)).toEqual({ id: 101, name: "伊勢角屋麦酒", status: "approved" });
  });

  it("探す：読みと英語名でも当たる。ひらがなで書いても、カタカナで書いても、同じ", async () => {
    const find = async (q: string) => namesOf((await listBreweries(db, { q, prefectureId: null, page: 1 })).breweries);
    expect(await find("いせかど")).toEqual(["伊勢角屋麦酒"]);
    expect(await find("イセカド")).toEqual(["伊勢角屋麦酒"]);
    expect(await find("isekado")).toEqual(["伊勢角屋麦酒"]);
    expect(await find("minoh")).toEqual(["箕面ビール"]);
    expect(await find("ぶるーらぼ")).toEqual(["Brewlab.108"]);
    // 名前がかなだけのものは、読みがなくても、かなの種類を問わずに当たる
    expect(await find("あわじ")).toEqual([]);
    expect(await find("アワヂビール")).toEqual(["あわぢびーる"]);
    expect(await find("くらふとばんく")).toEqual(["クラフトバンク"]);

    const findBeers = async (q: string) => namesOf((await listBeers(db, { ...NO_BEER_CONDITIONS, q, page: 1 })).beers);
    expect(await findBeers("しんと")).toEqual(["神都麥酒"]);
    expect(await findBeers("シントビール")).toEqual(["神都麥酒"]);
    expect(await findBeers("shinto")).toEqual(["神都麥酒"]);
    expect(await findBeers("ぺーるえーる")).toEqual(["ペールエール"]);
    expect(await findBeers("ネコニヒキ")).toEqual(["ねこにひき"]);
  });
});
