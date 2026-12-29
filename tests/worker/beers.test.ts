// ビールの読み出し（src/lib/db/beers.ts）。

import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { parseBeerFilters } from "#/lib/beer-filters.ts";
import {
  getBeerDetail,
  getPublishedBreweryName,
  getPublishedStyleName,
  getRelatedBeers,
  listBeerFilterOptions,
  listBeers,
  RELATED_BEERS_LIMIT,
} from "#/lib/db/beers.ts";
import { createDb } from "#/lib/db/client.ts";

const db = createDb(env.DB);
const list = (query = "") => listBeers(db, parseBeerFilters(new URLSearchParams(query)));
const names = async (query = "") => (await list(query)).beers.map((beer) => beer.name);

beforeAll(async () => {
  await env.DB.batch(
    [
      `INSERT INTO breweries (id, name, prefecture_id, status) VALUES
        (1, 'うみ醸造', 13, 'approved'),
        (2, 'やま醸造', 1, 'approved'),
        (3, '申請中の醸造所', 27, 'pending')`,
      `INSERT INTO beer_styles (id, name, bitterness, sweetness, body, aroma, sourness, status) VALUES
        (1, 'IPA', 5, 2, 3, 5, 1, 'approved'),
        (2, 'その他', NULL, NULL, NULL, NULL, NULL, 'approved'),
        (3, '申請中のスタイル', 3, 3, 3, 3, 3, 'pending'),
        (4, 'ビールのないスタイル', 3, 3, 3, 3, 3, 'approved')`,
      `INSERT INTO beers (id, name, description, brewery_id, style_id, custom_style_text, abv, ibu, status) VALUES
        (1, 'うみの IPA', 'ホップ 100%_の香り', 1, 1, NULL, 6.5, 55, 'approved'),
        (2, 'あさのラガー', NULL, 1, 3, NULL, 4.5, 20, 'approved'),
        (3, 'やまのエール', NULL, 2, 2, '果実のエール', 4.55, NULL, 'approved'),
        (4, 'やまの強いやつ', NULL, 2, NULL, NULL, 7.05, 21, 'approved'),
        (5, '申請中のビール', NULL, 1, 1, NULL, 12, 100, 'pending'),
        (6, '申請中の醸造所のビール', NULL, 3, 1, NULL, 12, 100, 'approved')`,
      "INSERT INTO users (id, email, display_name) VALUES ('u1', 'u1@example.com', 'ひとりめ'), ('u2', 'u2@example.com', NULL)",
      `INSERT INTO reviews (id, user_id, beer_id, rating, bitterness, sweetness, comment, created_at) VALUES
        (1, 'u1', 1, 5, 5, 2, 'うまい', 1000),
        (2, 'u2', 1, 4, 4, NULL, NULL, 2000),
        (3, 'u1', 1, 4, NULL, NULL, NULL, 3000)`,
    ].map((statement) => env.DB.prepare(statement)),
  );
});

describe("ビールの一覧", () => {
  it("公開のビールで、公開のブルワリーのものだけを、名前の順に返す", async () => {
    const { beers, totalCount } = await list();
    expect(totalCount).toBe(4);
    expect(beers.map((beer) => beer.name)).toEqual(["あさのラガー", "うみの IPA", "やまのエール", "やまの強いやつ"]);
  });

  it("スタイルは、公開のものだけ付く。「その他」は、自分で書いた名前と一緒に返す", async () => {
    const { beers } = await list();
    expect(beers.map((beer) => [beer.style?.name ?? null, beer.customStyleText])).toEqual([
      [null, null],
      ["IPA", null],
      ["その他", "果実のエール"],
      [null, null],
    ]);
  });

  it("キーワード、スタイル、ブルワリー、都道府県で絞り込む", async () => {
    expect(await names("q=ipa")).toEqual(["うみの IPA"]);
    expect(await names("q=100%25_")).toEqual(["うみの IPA"]);
    expect(await names("style=1")).toEqual(["うみの IPA"]);
    expect(await names("brewery=2")).toEqual(["やまのエール", "やまの強いやつ"]);
    expect(await names("prefecture=13")).toEqual(["あさのラガー", "うみの IPA"]);
    expect(await names("prefecture=27")).toEqual([]);
    expect(await names("brewery=2&q=エール")).toEqual(["やまのエール"]);
  });

  it("苦味（IBU）と度数の段階で絞り込む。数字のないビールは、どの段階にも入らない", async () => {
    expect(await names("bitterness=light")).toEqual(["あさのラガー"]);
    expect(await names("bitterness=medium")).toEqual(["やまの強いやつ"]);
    expect(await names("bitterness=strong")).toEqual(["うみの IPA"]);
    expect(await names("abv=light")).toEqual(["あさのラガー"]);
    expect(await names("abv=medium")).toEqual(["うみの IPA", "やまのエール"]);
    expect(await names("abv=strong")).toEqual(["やまの強いやつ"]);
  });

  it("選択肢は、公開のビールがあるものだけ。「その他」と、公開でないスタイルは出さない", async () => {
    const options = await listBeerFilterOptions(db);
    expect(options.styles).toEqual([{ id: 1, name: "IPA" }]);
    expect(options.breweries).toEqual([
      { id: 1, name: "うみ醸造" },
      { id: 2, name: "やま醸造" },
    ]);
    expect(options.prefectures).toEqual([
      { id: 1, name: "北海道" },
      { id: 13, name: "東京都" },
    ]);
    expect(options.bitterness.map((level) => level.value)).toEqual(["light", "medium", "strong"]);
    expect(options.abv.map((level) => level.value)).toEqual(["light", "medium", "strong"]);
  });

  it("入るビールのない段階は、選択肢に出さない", async () => {
    await env.DB.prepare("UPDATE beers SET status = 'pending' WHERE id = 4").run();
    const options = await listBeerFilterOptions(db);
    expect(options.bitterness.map((level) => level.value)).toEqual(["light", "strong"]);
    expect(options.abv.map((level) => level.value)).toEqual(["light", "medium"]);
    await env.DB.prepare("UPDATE beers SET status = 'approved' WHERE id = 4").run();
  });
});

describe("ビールの詳細", () => {
  it("ブルワリー、都道府県、スタイル、レビューの集計と一覧（新しい順）を返す", async () => {
    const detail = await getBeerDetail(db, 1);
    expect(detail?.beer.name).toBe("うみの IPA");
    expect(detail?.brewery).toEqual({ id: 1, name: "うみ醸造", shortDescription: null, operatingStatus: "open" });
    expect(detail?.prefecture).toEqual({ id: 13, name: "東京都" });
    expect(detail?.style?.name).toBe("IPA");
    expect(detail?.reviewCount).toBe(3);
    expect(detail?.averageRating).toBe(4.3);
    // 味の平均は、書かれたものだけで数える
    expect(detail?.averageFlavors).toEqual({ bitterness: 4.5, sweetness: 2, body: null, aroma: null, sourness: null });
    expect(detail?.reviews.map((review) => [review.id, review.user.displayName])).toEqual([
      [3, "ひとりめ"],
      [2, null],
      [1, "ひとりめ"],
    ]);
  });

  it("レビューがなければ、平均は null。公開でないスタイルは付けない", async () => {
    const detail = await getBeerDetail(db, 2);
    expect(detail?.reviewCount).toBe(0);
    expect(detail?.averageRating).toBeNull();
    expect(detail?.reviews).toEqual([]);
    expect(detail?.style).toBeNull();
  });

  it("ない・公開でない・ブルワリーが公開でないは null", async () => {
    expect(await getBeerDetail(db, 999)).toBeNull();
    expect(await getBeerDetail(db, 5)).toBeNull();
    expect(await getBeerDetail(db, 6)).toBeNull();
  });
});

describe("専用の一覧ページの見出しに使う名前", () => {
  it("公開のものだけ。「その他」のスタイルは出さない", async () => {
    expect(await getPublishedStyleName(db, 1)).toBe("IPA");
    expect(await getPublishedStyleName(db, 2)).toBeNull();
    expect(await getPublishedStyleName(db, 3)).toBeNull();
    expect(await getPublishedBreweryName(db, 1)).toBe("うみ醸造");
    expect(await getPublishedBreweryName(db, 3)).toBeNull();
  });
});

describe("集めたデータの項目", () => {
  it("詳細に、読み・提供の別・JAN コード・出典と、ブルワリーの営業の状態が付く。一覧のカードには、提供の別が付く", async () => {
    await env.DB.batch(
      [
        "UPDATE breweries SET operating_status = 'closed' WHERE id = 1",
        `UPDATE beers SET name_kana = 'うみのあいぴーえー', availability = 'discontinued', jan_code = '4901234567894', verified_on = '2026-12-28',
           sources = '[{"url":"https://example.com/beers/ipa","fetched":"2026-12-28"}]'
         WHERE id = 1`,
      ].map((statement) => env.DB.prepare(statement)),
    );
    const detail = await getBeerDetail(db, 1);
    expect(detail?.brewery).toEqual({ id: 1, name: "うみ醸造", shortDescription: null, operatingStatus: "closed" });
    expect(detail?.beer).toMatchObject({
      nameKana: "うみのあいぴーえー",
      availability: "discontinued",
      janCode: "4901234567894",
      verifiedOn: "2026-12-28",
      sources: [{ url: "https://example.com/beers/ipa", fetched: "2026-12-28" }],
    });
    const { beers: listed } = await list();
    expect(listed.find((beer) => beer.id === 1)?.availability).toBe("discontinued");
    expect(listed.find((beer) => beer.id === 2)?.availability).toBeNull();
  });
});

describe("詳細の下に並べる、ほかのビール", () => {
  const related = async (id: number) => {
    const detail = await getBeerDetail(db, id);
    if (!detail) {
      throw new Error(`ビール ${id} が読めない`);
    }
    const { sameBrewery, sameStyle } = await getRelatedBeers(db, detail);
    return { sameBrewery: sameBrewery.map((beer) => beer.name), sameStyle: sameStyle.map((beer) => beer.name) };
  };

  beforeAll(async () => {
    await env.DB.batch(
      [
        "INSERT INTO breweries (id, name, prefecture_id, status) VALUES (11, 'かわ醸造', 13, 'approved'), (12, 'もり醸造', 13, 'approved')",
        "INSERT INTO beer_styles (id, name, status) VALUES (11, '見本エール', 'approved')",
        `INSERT INTO beers (id, name, brewery_id, style_id, custom_style_text, status) VALUES
          (21, 'かわ A', 11, 11, NULL, 'approved'),
          (22, 'かわ B', 11, 11, NULL, 'approved'),
          (23, 'かわ C', 11, 2, '果実のエール', 'approved'),
          (24, 'かわ D', 11, NULL, NULL, 'approved'),
          (25, 'かわ E', 11, NULL, NULL, 'approved'),
          (26, 'かわ F', 11, NULL, NULL, 'approved'),
          (27, 'かわ G（申請中）', 11, 11, NULL, 'pending'),
          (31, 'もり A', 12, 11, NULL, 'approved'),
          (32, 'もり Z', 12, 11, NULL, 'approved'),
          (33, 'もり Y（申請中）', 12, 11, NULL, 'pending'),
          (34, '申請中の醸造所のエール', 3, 11, NULL, 'approved')`,
      ].map((statement) => env.DB.prepare(statement)),
    );
  });

  it("同じブルワリーのものは、名前の順で、このビールの次から数件。終わりまで行ったら、頭に戻る", async () => {
    expect((await related(21)).sameBrewery).toEqual(["かわ B", "かわ C", "かわ D", "かわ E"]);
    expect((await related(25)).sameBrewery).toEqual(["かわ F", "かわ A", "かわ B", "かわ C"]);
    expect((await related(21)).sameBrewery).toHaveLength(RELATED_BEERS_LIMIT);
  });

  it("同じスタイルのものは、ほかのブルワリーの、公開のものだけ", async () => {
    expect((await related(21)).sameStyle).toEqual(["もり A", "もり Z"]);
    // もり A から見ると、次の もり Z は同じブルワリーなので飛ばして、頭に戻る
    expect((await related(31)).sameStyle).toEqual(["かわ A", "かわ B"]);
  });

  it("スタイルがない・「その他」なら、同じスタイルのものは空", async () => {
    expect((await related(23)).sameStyle).toEqual([]);
    expect((await related(24)).sameStyle).toEqual([]);
  });

  it("ほかになければ空", async () => {
    // うみの IPA：IPA のビールは、ほかに申請中のものしかない
    expect(await related(1)).toEqual({ sameBrewery: ["あさのラガー"], sameStyle: [] });
  });
});
