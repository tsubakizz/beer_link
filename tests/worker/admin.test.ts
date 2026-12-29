// 管理画面の読み書き（src/lib/db/admin*.ts、contacts.ts）と、ページが受ける POST の中身（src/lib/admin-actions.ts）。
// 1 つのファイルの中では、前のテストが書いたものが残る。数を当てにするテストを、先に置く。

import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { ADMIN_NOTE_MAX } from "#/lib/admin.ts";
import { runContactAction, runRowAction, saveWithImage, willHaveImage } from "#/lib/admin-actions.ts";
import type { BeerFormInput, BreweryFormInput, StyleFormInput } from "#/lib/admin-forms.ts";
import { dashboardCounts } from "#/lib/db/admin.ts";
import {
  countAdminBeers,
  createAdminBeer,
  deleteAdminBeer,
  getAdminBeer,
  listAdminBeers,
  listBeerFormOptions,
  setBeerStatus,
  updateAdminBeer,
} from "#/lib/db/admin-beers.ts";
import {
  createAdminBrewery,
  deleteAdminBrewery,
  getAdminBrewery,
  listAdminBreweries,
  setBreweryStatus,
  updateAdminBrewery,
} from "#/lib/db/admin-breweries.ts";
import { createAdminStyle, deleteAdminStyle, getAdminStyle, listAdminStyles, setStyleStatus, updateAdminStyle } from "#/lib/db/admin-styles.ts";
import { createDb } from "#/lib/db/client.ts";
import { countContacts, listContacts } from "#/lib/db/contacts.ts";
import { isPublishedBeer } from "#/lib/db/reviews.ts";
import { beerStyleOtherNames, beerStyleRelations, beers, contacts } from "#/lib/db/schema/index.ts";
import { getStyleDetail } from "#/lib/db/styles.ts";

const db = createDb(env.DB);
const ALL = { status: null, q: null, page: 1 } as const;

const formOf = (values: Record<string, string | File>) => {
  const form = new FormData();
  for (const [name, value] of Object.entries(values)) {
    form.set(name, value);
  }
  return form;
};

const beerInput: BeerFormInput = {
  name: "あたらしいビール",
  nameKana: "あたらしいびーる",
  nameEn: "New Beer",
  breweryId: 1,
  styleId: 1,
  customStyleText: "使わない",
  abv: 5.5,
  ibu: 40,
  availability: "seasonal",
  janCode: "49123456",
  shortDescription: "短い説明",
  description: "くわしい説明",
  supplement: "原材料：麦芽、ホップ",
  officialUrl: "https://example.com/beer",
  amazonUrl: null,
  rakutenUrl: null,
  otherShopUrl: null,
  status: "approved",
};

const breweryInput: BreweryFormInput = {
  name: "あたらしい醸造所",
  nameKana: "あたらしいじょうぞうしょ",
  nameEn: "New Brewery",
  prefectureId: 1,
  address: "見本町1-2-3",
  latitude: 43.0621,
  longitude: 141.3544,
  foundedYear: 2018,
  operatingStatus: "open",
  websiteUrl: "https://example.com",
  xUrl: "https://x.com/new_brewery",
  instagramUrl: null,
  facebookUrl: null,
  shortDescription: null,
  description: null,
  imagePermission: "2026-12-28、メールで許可",
  officialShopUrl: "https://example.com/shop",
  amazonUrl: null,
  rakutenUrl: null,
  otherShopUrl: null,
  status: "approved",
};

const styleInput: StyleFormInput = {
  name: "あたらしいスタイル",
  origin: "見本の国",
  shortDescription: null,
  description: "説明",
  history: null,
  otherNames: ["ニュースタイル", "新スタイル"],
  bitterness: 0,
  sweetness: 1,
  body: 2,
  aroma: 3,
  sourness: null,
  abvMin: 4.5,
  abvMax: 6,
  ibuMin: 10,
  ibuMax: 20,
  srmMin: null,
  srmMax: null,
  servingTempMin: 4,
  servingTempMax: 8,
  status: "approved",
};

beforeAll(async () => {
  await env.DB.batch(
    [
      "INSERT INTO users (id, email, display_name) VALUES ('u1', 'u1@example.com', 'ひとりめ'), ('u2', 'u2@example.com', NULL)",
      `INSERT INTO breweries (id, name, status, prefecture_id, submitted_by, created_at) VALUES
        (1, 'うみ醸造', 'approved', 13, NULL, 1000), (2, 'やま醸造', 'approved', NULL, NULL, 2000),
        (3, '申請中の醸造所', 'pending', NULL, 'u1', 3000), (4, '却下の醸造所', 'rejected', NULL, 'u2', 4000)`,
      `INSERT INTO beer_styles (id, name, status, description, submitted_by, created_at) VALUES
        (1, 'IPA', 'approved', 'ホップの効いたスタイル', NULL, 1000), (2, 'その他', 'approved', NULL, NULL, 2000),
        (3, '申請中のスタイル', 'pending', NULL, 'u1', 3000), (4, 'ラガー', 'approved', NULL, NULL, 4000)`,
      "INSERT INTO beer_style_other_names (style_id, name) VALUES (1, 'インディア・ペールエール'), (1, 'アイピーエー'), (4, '下面発酵')",
      `INSERT INTO beers (id, name, brewery_id, style_id, status, submitted_by, abv, image_key, created_at) VALUES
        (1, 'うみの IPA', 1, 1, 'approved', NULL, 6.5, NULL, 1000), (2, 'うみのラガー', 1, 4, 'approved', NULL, NULL, NULL, 2000),
        (3, '申請中のビール', 1, 3, 'pending', 'u1', NULL, NULL, 3000), (4, '申請中の醸造所のビール', 3, NULL, 'pending', 'u1', NULL, NULL, 4000),
        (5, '却下のビール', 2, 2, 'rejected', 'u2', NULL, 'beers/old.webp', 5000)`,
      "INSERT INTO reviews (user_id, beer_id, rating) VALUES ('u1', 1, 5)",
      "INSERT INTO beer_favorites (user_id, beer_id) VALUES ('u2', 2)",
      `INSERT INTO contacts (id, name, email, subject, message, status, submitted_by, created_at) VALUES
        (1, 'ひとりめ', 'a@example.com', '件名 1', '本文 1', 'pending', NULL, 1000),
        (2, 'ふたりめ', 'b@example.com', '件名 2', '本文 2', 'pending', 'u1', 2000),
        (3, 'さんにんめ', 'c@example.com', '件名 3', '本文 3', 'closed', NULL, 3000)`,
    ].map((statement) => env.DB.prepare(statement)),
  );
});

describe("件数", () => {
  it("状態ごとに数える。ダッシュボードには、レビューの総数と、未対応のお問い合わせも出す", async () => {
    expect(await countAdminBeers(db)).toEqual({ pending: 2, approved: 2, rejected: 1, total: 5 });
    expect(await dashboardCounts(db)).toEqual({
      beers: { pending: 2, approved: 2, rejected: 1, total: 5 },
      styles: { pending: 1, approved: 3, rejected: 0, total: 4 },
      breweries: { pending: 1, approved: 2, rejected: 1, total: 4 },
      reviews: 1,
      pendingContacts: 2,
    });
  });
});

describe("ビールの一覧", () => {
  it("公開でないものも、新しい順に出す。ブルワリーとスタイルの状態も付く", async () => {
    const { beers: rows, totalCount } = await listAdminBeers(db, ALL);
    expect(totalCount).toBe(5);
    expect(rows.map((beer) => beer.name)).toEqual(["却下のビール", "申請中の醸造所のビール", "申請中のビール", "うみのラガー", "うみの IPA"]);
    expect(rows[1]).toMatchObject({ status: "pending", brewery: { name: "申請中の醸造所", status: "pending" }, style: null });
    expect(rows[2]).toMatchObject({ style: { name: "申請中のスタイル", status: "pending" } });
    expect(rows[4]).toMatchObject({ abv: 6.5, createdAt: new Date(1000 * 1000) });
  });

  it("状態と、ビール名・ブルワリー名で絞り込める", async () => {
    const names = async (query: Parameters<typeof listAdminBeers>[1]) => (await listAdminBeers(db, query)).beers.map((beer) => beer.name);
    expect(await names({ ...ALL, status: "pending" })).toEqual(["申請中の醸造所のビール", "申請中のビール"]);
    expect(await names({ ...ALL, status: "rejected" })).toEqual(["却下のビール"]);
    expect(await names({ ...ALL, q: "やま" })).toEqual(["却下のビール"]);
    expect(await names({ ...ALL, status: "approved", q: "ラガー" })).toEqual(["うみのラガー"]);
    expect(await names({ ...ALL, q: "%" })).toEqual([]);
    expect(await listAdminBeers(db, { ...ALL, page: 2 })).toEqual({ beers: [], totalCount: 5 });
  });

  it("フォームの選択肢は、状態にかかわらず、すべて。「その他」のスタイルは最後", async () => {
    const options = await listBeerFormOptions(db);
    expect(options.breweries).toEqual([
      { id: 1, name: "うみ醸造", status: "approved" },
      { id: 2, name: "やま醸造", status: "approved" },
      { id: 4, name: "却下の醸造所", status: "rejected" },
      { id: 3, name: "申請中の醸造所", status: "pending" },
    ]);
    expect(options.styles.map((style) => style.name)).toEqual(["IPA", "ラガー", "申請中のスタイル", "その他"]);
  });
});

describe("ビールの保存", () => {
  it("作ると、公開のページに出る。「その他」のスタイルでなければ、自分で書いたスタイル名は持たない", async () => {
    const result = await createAdminBeer(db, beerInput, "beers/admin/new.jpg");
    if (!result.ok) {
      throw new Error(result.error);
    }
    const found = await getAdminBeer(db, result.id);
    expect(found?.beer).toMatchObject({
      name: "あたらしいビール",
      nameKana: "あたらしいびーる",
      nameEn: "New Beer",
      status: "approved",
      styleId: 1,
      customStyleText: null,
      abv: 5.5,
      ibu: 40,
      availability: "seasonal",
      janCode: "49123456",
      officialUrl: "https://example.com/beer",
      imageKey: "beers/admin/new.jpg",
      submittedBy: null,
    });
    expect(found?.submitter).toBeNull();
    expect(await isPublishedBeer(db, result.id)).toBe(true);

    const other = await createAdminBeer(db, { ...beerInput, name: "その他のビール", styleId: 2, customStyleText: "フルーツエール" }, null);
    if (!other.ok) {
      throw new Error(other.error);
    }
    expect((await getAdminBeer(db, other.id))?.beer).toMatchObject({ styleId: 2, customStyleText: "フルーツエール", imageKey: null });
  });

  it("同じブルワリーの同じ名前、ないブルワリー、ないスタイルは断る。別のブルワリーなら、同じ名前でも入る", async () => {
    expect(await createAdminBeer(db, { ...beerInput, name: "うみの IPA" }, null)).toEqual({
      ok: false,
      error: "このブルワリーには、同じ名前のビールが既に登録されています",
    });
    expect(await createAdminBeer(db, { ...beerInput, breweryId: 999 }, null)).toEqual({ ok: false, error: "ブルワリーを選択してください" });
    expect(await createAdminBeer(db, { ...beerInput, styleId: 999 }, null)).toEqual({ ok: false, error: "スタイルを選び直してください" });
    expect((await createAdminBeer(db, { ...beerInput, name: "うみの IPA", breweryId: 2 }, null)).ok).toBe(true);
  });

  it("直す。画像は、書かなければそのまま、null なら外す。申請した会員は、そのまま残る", async () => {
    expect((await getAdminBeer(db, 3))?.submitter).toEqual({ displayName: "ひとりめ", email: "u1@example.com" });
    const edited = { ...beerInput, name: "申請を直したビール", styleId: null, abv: null, availability: null, janCode: null, status: "pending" as const };
    expect(await updateAdminBeer(db, 3, edited)).toEqual({ ok: true, id: 3 });
    expect((await getAdminBeer(db, 3))?.beer).toMatchObject({
      name: "申請を直したビール",
      styleId: null,
      abv: null,
      availability: null,
      janCode: null,
      status: "pending",
      submittedBy: "u1",
      imageKey: null,
    });

    expect((await updateAdminBeer(db, 3, edited, "beers/admin/a.jpg")).ok).toBe(true);
    expect((await getAdminBeer(db, 3))?.beer.imageKey).toBe("beers/admin/a.jpg");
    expect((await updateAdminBeer(db, 3, edited)).ok).toBe(true);
    expect((await getAdminBeer(db, 3))?.beer.imageKey).toBe("beers/admin/a.jpg");
    expect((await updateAdminBeer(db, 3, edited, null)).ok).toBe(true);
    expect((await getAdminBeer(db, 3))?.beer.imageKey).toBeNull();
  });

  it("直した結果が、同じブルワリーのほかのビールと同じ名前になるなら、断る。ないビールも断る", async () => {
    expect(await updateAdminBeer(db, 3, { ...beerInput, name: "うみのラガー" })).toEqual({
      ok: false,
      error: "このブルワリーには、同じ名前のビールが既に登録されています",
    });
    expect((await getAdminBeer(db, 3))?.beer.name).toBe("申請を直したビール");
    // 自分と同じ名前のままなら、通る
    expect((await updateAdminBeer(db, 2, { ...beerInput, name: "うみのラガー", styleId: 4 })).ok).toBe(true);
    expect(await updateAdminBeer(db, 999, beerInput)).toEqual({ ok: false, error: "このビールは、もうありません" });
    expect(await getAdminBeer(db, 999)).toBeNull();
  });

  it("確認済みにすると、公開のページに出る", async () => {
    expect(await isPublishedBeer(db, 3)).toBe(false);
    await setBeerStatus(db, 3, "approved");
    expect(await isPublishedBeer(db, 3)).toBe(true);
    // ブルワリーが公開でなければ、ビールを確認済みにしても、出ない
    await setBeerStatus(db, 4, "approved");
    expect(await isPublishedBeer(db, 4)).toBe(false);
  });

  it("レビューかお気に入りの付いたビールは、消せない。付いていなければ消せて、画像のキーが返る", async () => {
    const refused = {
      ok: false,
      error: "このビールには、レビューかお気に入りが付いているので、削除できません。公開のページから外すには、編集の画面で状態を「却下」にしてください",
    };
    expect(await deleteAdminBeer(db, 1)).toEqual(refused);
    expect(await deleteAdminBeer(db, 2)).toEqual(refused);
    expect((await getAdminBeer(db, 1))?.beer.name).toBe("うみの IPA");

    expect(await deleteAdminBeer(db, 5)).toEqual({ ok: true, imageKey: "beers/old.webp" });
    expect(await getAdminBeer(db, 5)).toBeNull();
    // もうないものは、消せたことにする
    expect(await deleteAdminBeer(db, 5)).toEqual({ ok: true, imageKey: null });
  });
});

describe("ブルワリー", () => {
  it("一覧：公開でないものも、新しい順に出す。状態と名前で絞り込める。都道府県の名前が付く", async () => {
    const { breweries: rows, totalCount } = await listAdminBreweries(db, ALL);
    expect(totalCount).toBe(4);
    expect(rows.map((brewery) => [brewery.name, brewery.status, brewery.prefectureName])).toEqual([
      ["却下の醸造所", "rejected", null],
      ["申請中の醸造所", "pending", null],
      ["やま醸造", "approved", null],
      ["うみ醸造", "approved", "東京都"],
    ]);
    expect((await listAdminBreweries(db, { ...ALL, status: "pending" })).breweries.map((brewery) => brewery.name)).toEqual(["申請中の醸造所"]);
    expect((await listAdminBreweries(db, { ...ALL, q: "やま" })).breweries.map((brewery) => brewery.name)).toEqual(["やま醸造"]);
    expect((await getAdminBrewery(db, 3))?.submitter).toEqual({ displayName: "ひとりめ", email: "u1@example.com" });
  });

  it("作る・直す。同じ名前と、ない都道府県は断る", async () => {
    const created = await createAdminBrewery(db, breweryInput, "breweries/admin/logo.png");
    if (!created.ok) {
      throw new Error(created.error);
    }
    expect((await getAdminBrewery(db, created.id))?.brewery).toMatchObject({
      name: "あたらしい醸造所",
      nameKana: "あたらしいじょうぞうしょ",
      nameEn: "New Brewery",
      prefectureId: 1,
      latitude: 43.0621,
      longitude: 141.3544,
      foundedYear: 2018,
      operatingStatus: "open",
      xUrl: "https://x.com/new_brewery",
      officialShopUrl: "https://example.com/shop",
      imageKey: "breweries/admin/logo.png",
      imagePermission: "2026-12-28、メールで許可",
      status: "approved",
      submittedBy: null,
    });
    expect(await createAdminBrewery(db, breweryInput, null)).toEqual({ ok: false, error: "同じ名前のブルワリーが既に登録されています" });
    expect(await createAdminBrewery(db, { ...breweryInput, name: "どこかの醸造所", prefectureId: 99 }, null)).toEqual({
      ok: false,
      error: "都道府県を選び直してください",
    });

    expect(await updateAdminBrewery(db, created.id, { ...breweryInput, name: "うみ醸造" })).toEqual({
      ok: false,
      error: "同じ名前のブルワリーが既に登録されています",
    });
    expect((await updateAdminBrewery(db, created.id, { ...breweryInput, prefectureId: null, address: null, operatingStatus: "closed", foundedYear: null }, null)).ok).toBe(true);
    expect((await getAdminBrewery(db, created.id))?.brewery).toMatchObject({
      name: "あたらしい醸造所",
      prefectureId: null,
      address: null,
      operatingStatus: "closed",
      foundedYear: null,
      imageKey: null,
    });
    expect(await updateAdminBrewery(db, 999, breweryInput)).toEqual({ ok: false, error: "このブルワリーは、もうありません" });

    expect(await deleteAdminBrewery(db, created.id)).toEqual({ ok: true, imageKey: null });
    expect(await getAdminBrewery(db, created.id)).toBeNull();
  });

  it("確認済みにすると、そのブルワリーのビールも、公開のページに出る。ビールのあるブルワリーは、消せない", async () => {
    await setBreweryStatus(db, 3, "approved");
    expect(await isPublishedBeer(db, 4)).toBe(true);
    expect(await deleteAdminBrewery(db, 3)).toEqual({
      ok: false,
      error: "このブルワリーには、ビールが登録されているので、削除できません。公開のページから外すには、編集の画面で状態を「却下」にしてください",
    });
    expect((await getAdminBrewery(db, 3))?.brewery.status).toBe("approved");
  });

  it("取り込みで付いた記録（取り込み用の名前・出典・確かめた日）は、管理画面で直しても残る", async () => {
    await env.DB.prepare(
      `UPDATE breweries SET import_key = 'yama-jozo', verified_on = '2026-12-28', sources = '[{"url":"https://example.com/about","fetched":"2026-12-28"}]' WHERE id = 2`,
    ).run();
    expect((await updateAdminBrewery(db, 2, { ...breweryInput, name: "やま醸造", nameKana: "やまじょうぞう", nameEn: "Yama Brewing" })).ok).toBe(true);
    expect((await getAdminBrewery(db, 2))?.brewery).toMatchObject({
      nameKana: "やまじょうぞう",
      foundedYear: 2018,
      importKey: "yama-jozo",
      verifiedOn: "2026-12-28",
      sources: [{ url: "https://example.com/about", fetched: "2026-12-28" }],
    });
  });

  it("一覧は、読みと英語名でも探せる。カタカナで書いても、読みに当たる", async () => {
    const names = async (q: string) => (await listAdminBreweries(db, { ...ALL, q })).breweries.map((brewery) => brewery.name);
    expect(await names("やまじょう")).toEqual(["やま醸造"]);
    expect(await names("ヤマジョウ")).toEqual(["やま醸造"]);
    expect(await names("yama brew")).toEqual(["やま醸造"]);
    expect(await names("うみじょう")).toEqual([]);
    // ビールの一覧は、ブルワリーの読みでも、ビールの読みでも当たる
    const beerNames = async (q: string) => (await listAdminBeers(db, { ...ALL, q })).beers.map((beer) => beer.name);
    expect(await beerNames("やまじょうぞう")).toEqual(["うみの IPA"]);
    expect(await beerNames("アタラシイビール")).toEqual(expect.arrayContaining(["あたらしいビール"]));
    expect(await beerNames("new beer")).toEqual(expect.arrayContaining(["あたらしいビール"]));
  });
});

describe("スタイル", () => {
  it("一覧：別名が付く。名前と別名で探せる", async () => {
    const { styles, totalCount } = await listAdminStyles(db, ALL);
    expect(totalCount).toBe(4);
    expect(styles.map((style) => [style.name, style.status, style.otherNames])).toEqual([
      ["ラガー", "approved", ["下面発酵"]],
      ["申請中のスタイル", "pending", []],
      ["その他", "approved", []],
      ["IPA", "approved", ["インディア・ペールエール", "アイピーエー"]],
    ]);
    expect(styles[3]?.description).toBe("ホップの効いたスタイル");
    const names = async (query: Parameters<typeof listAdminStyles>[1]) => (await listAdminStyles(db, query)).styles.map((style) => style.name);
    expect(await names({ ...ALL, status: "pending" })).toEqual(["申請中のスタイル"]);
    expect(await names({ ...ALL, q: "ペールエール" })).toEqual(["IPA"]);
    expect(await names({ ...ALL, q: "ラガ" })).toEqual(["ラガー"]);
    expect(await names({ ...ALL, status: "pending", q: "ラガ" })).toEqual([]);
  });

  it("作ると、別名も入る。公開のページに、別名と一緒に出る", async () => {
    const created = await createAdminStyle(db, styleInput);
    if (!created.ok) {
      throw new Error(created.error);
    }
    const found = await getAdminStyle(db, created.id);
    expect(found?.style).toMatchObject({ name: "あたらしいスタイル", bitterness: 0, sourness: null, abvMin: 4.5, servingTempMax: 8, status: "approved" });
    expect(found?.otherNames).toEqual(["ニュースタイル", "新スタイル"]);
    expect(found?.submitter).toBeNull();
    expect((await getStyleDetail(db, created.id))?.otherNames).toEqual(["ニュースタイル", "新スタイル"]);
  });

  it("名前・別名が、ほかのスタイルの名前・別名と重なるなら、断る", async () => {
    const input = { ...styleInput, name: "べつのスタイル", otherNames: [] };
    expect(await createAdminStyle(db, { ...input, name: "IPA" })).toEqual({ ok: false, error: "同じ名前のスタイルが既に登録されています" });
    expect(await createAdminStyle(db, { ...input, name: "アイピーエー" })).toEqual({
      ok: false,
      error: "この名前は既に別のスタイルの別名として登録されています",
    });
    expect(await createAdminStyle(db, { ...input, otherNames: ["べつの別名", "ラガー"] })).toEqual({
      ok: false,
      error: "別名「ラガー」は既にスタイル名として登録されています",
    });
    expect(await createAdminStyle(db, { ...input, otherNames: ["下面発酵"] })).toEqual({
      ok: false,
      error: "別名「下面発酵」は既に別のスタイルの別名として登録されています",
    });
    expect((await listAdminStyles(db, { ...ALL, q: "べつの" })).totalCount).toBe(0);
  });

  it("直すと、別名が入れ替わる。自分の別名は、重なりに数えない。断られたときは、何も変わらない", async () => {
    const current = { ...styleInput, name: "ラガー", otherNames: ["下面発酵", "ラガービール"] };
    expect(await updateAdminStyle(db, 4, current)).toEqual({ ok: true, id: 4 });
    expect((await getAdminStyle(db, 4))?.otherNames).toEqual(["下面発酵", "ラガービール"]);

    expect(await updateAdminStyle(db, 4, { ...current, name: "IPA", otherNames: ["消えてはいけない"] })).toEqual({
      ok: false,
      error: "同じ名前のスタイルが既に登録されています",
    });
    expect(await updateAdminStyle(db, 4, { ...current, otherNames: ["アイピーエー"] })).toMatchObject({ ok: false });
    const kept = await getAdminStyle(db, 4);
    expect(kept?.style.name).toBe("ラガー");
    expect(kept?.otherNames).toEqual(["下面発酵", "ラガービール"]);

    expect((await updateAdminStyle(db, 4, { ...current, otherNames: [] })).ok).toBe(true);
    expect((await getAdminStyle(db, 4))?.otherNames).toEqual([]);
    expect(await updateAdminStyle(db, 999, current)).toEqual({ ok: false, error: "このスタイルは、もうありません" });
  });

  it("「その他」は、名前と状態を変えられず、消せない。ほかの欄は直せる", async () => {
    const other = { ...styleInput, name: "その他", otherNames: [], description: "入れ物" };
    expect(await updateAdminStyle(db, 2, { ...other, name: "そのほか" })).toEqual({
      ok: false,
      error: "「その他」は、スタイルが一覧にないビールのための入れ物なので、名前と状態を変えられません",
    });
    expect(await updateAdminStyle(db, 2, { ...other, status: "rejected" })).toMatchObject({ ok: false });
    expect((await updateAdminStyle(db, 2, other)).ok).toBe(true);
    expect((await getAdminStyle(db, 2))?.style).toMatchObject({ name: "その他", status: "approved", description: "入れ物" });
    expect(await deleteAdminStyle(db, 2)).toEqual({
      ok: false,
      error: "「その他」は、スタイルが一覧にないビールのための入れ物なので、削除できません",
    });
  });

  it("使っているビールがあるスタイルは、消せない。消すと、別名とスタイルどうしの関係も消える", async () => {
    expect(await deleteAdminStyle(db, 1)).toEqual({
      ok: false,
      error: "このスタイルを使っているビールがあるので、削除できません。公開のページから外すには、編集の画面で状態を「却下」にしてください",
    });
    expect((await getAdminStyle(db, 1))?.otherNames).toEqual(["インディア・ペールエール", "アイピーエー"]);

    const created = await createAdminStyle(db, { ...styleInput, name: "消すスタイル", otherNames: ["消す別名"] });
    if (!created.ok) {
      throw new Error(created.error);
    }
    await db.insert(beerStyleRelations).values([
      { styleId: created.id, relatedStyleId: 1, relationType: 1 },
      { styleId: 1, relatedStyleId: created.id, relationType: 1 },
    ]);
    expect(await deleteAdminStyle(db, created.id)).toEqual({ ok: true, imageKey: null });
    expect(await getAdminStyle(db, created.id)).toBeNull();
    expect(await db.select().from(beerStyleOtherNames).where(eq(beerStyleOtherNames.name, "消す別名"))).toEqual([]);
    expect(await db.select().from(beerStyleRelations)).toEqual([]);
  });

  it("確認済みにすると、公開のページに出る", async () => {
    expect(await getStyleDetail(db, 3)).toBeNull();
    await setStyleStatus(db, 3, "approved");
    expect((await getStyleDetail(db, 3))?.style.name).toBe("申請中のスタイル");
  });
});

describe("お問い合わせ", () => {
  it("その状態のものを、新しい順に出す。ログインして送った会員が付く", async () => {
    expect(await countContacts(db)).toEqual({ pending: 2, read: 0, replied: 0, closed: 1 });
    const { contacts: rows, totalCount } = await listContacts(db, { status: "pending", page: 1 });
    expect(totalCount).toBe(2);
    expect(rows.map((row) => [row.contact.subject, row.submitter])).toEqual([
      ["件名 2", { displayName: "ひとりめ", email: "u1@example.com" }],
      ["件名 1", null],
    ]);
    expect((await listContacts(db, { status: "read", page: 1 })).contacts).toEqual([]);
  });

  it("状態を変える。管理者メモを書く・空にする", async () => {
    expect(await runContactAction(formOf({ action: "status", id: "1", status: "replied" }), db)).toBeNull();
    expect(await runContactAction(formOf({ action: "note", id: "1", note: " 返信した\r\n2 行目 " }), db)).toBeNull();
    const [row] = await db.select().from(contacts).where(eq(contacts.id, 1));
    expect(row).toMatchObject({ status: "replied", adminNote: "返信した\n2 行目" });
    expect(await countContacts(db)).toEqual({ pending: 1, read: 0, replied: 1, closed: 1 });

    expect(await runContactAction(formOf({ action: "note", id: "1", note: "  " }), db)).toBeNull();
    expect((await db.select().from(contacts).where(eq(contacts.id, 1)))[0]?.adminNote).toBeNull();
    // 完了にしたものも、未対応に戻せる
    expect(await runContactAction(formOf({ action: "status", id: "3", status: "pending" }), db)).toBeNull();
    expect((await db.select().from(contacts).where(eq(contacts.id, 3)))[0]?.status).toBe("pending");
  });

  it("読めない操作と、長すぎるメモは断る", async () => {
    const unreadable = "操作を読み取れませんでした。もう一度お試しください";
    expect(await runContactAction(formOf({ action: "status", id: "1", status: "deleted" }), db)).toBe(unreadable);
    expect(await runContactAction(formOf({ action: "status", id: "abc", status: "read" }), db)).toBe(unreadable);
    expect(await runContactAction(formOf({ action: "remove", id: "1" }), db)).toBe(unreadable);
    expect(await runContactAction(formOf({ action: "note", id: "1", note: "あ".repeat(ADMIN_NOTE_MAX + 1) }), db)).toBe(
      `管理者メモは${ADMIN_NOTE_MAX}文字以内で入力してください`,
    );
    expect((await db.select().from(contacts).where(eq(contacts.id, 1)))[0]).toMatchObject({ status: "replied", adminNote: null });
  });
});

describe("一覧の行のボタン", () => {
  const actions = {
    approve: (id: number) => setBeerStatus(db, id, "approved"),
    remove: (id: number) => deleteAdminBeer(db, id),
  };

  it("確認済みにする。消したら、付いていた画像も R2 から消える", async () => {
    await env.MEDIA.put("beers/admin/row.jpg", new Uint8Array([1]));
    const [row] = await db
      .insert(beers)
      .values({ name: "行のボタンのビール", breweryId: 1, status: "pending", imageKey: "beers/admin/row.jpg" })
      .returning({ id: beers.id });
    const id = String(row?.id);

    expect(await runRowAction(formOf({ action: "approve", id }), actions, env.MEDIA)).toBeNull();
    expect((await getAdminBeer(db, Number(id)))?.beer.status).toBe("approved");
    expect(await env.MEDIA.head("beers/admin/row.jpg")).not.toBeNull();

    expect(await runRowAction(formOf({ action: "delete", id }), actions, env.MEDIA)).toBeNull();
    expect(await getAdminBeer(db, Number(id))).toBeNull();
    expect(await env.MEDIA.head("beers/admin/row.jpg")).toBeNull();
  });

  it("消せないときは、その理由を返す。読めない操作は断る", async () => {
    expect(await runRowAction(formOf({ action: "delete", id: "1" }), actions, env.MEDIA)).toMatch(/^このビールには、レビューかお気に入りが付いているので/);
    const unreadable = "操作を読み取れませんでした。もう一度お試しください";
    expect(await runRowAction(formOf({ action: "delete", id: "0" }), actions, env.MEDIA)).toBe(unreadable);
    expect(await runRowAction(formOf({ action: "reject", id: "1" }), actions, env.MEDIA)).toBe(unreadable);
    expect(await runRowAction(formOf({ id: "1" }), actions, env.MEDIA)).toBe(unreadable);
  });
});

describe("画像つきの保存", () => {
  const jpeg = () => new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])], "写真.jpg", { type: "image/jpeg" });

  it("新しい画像を置いてから保存し、前の画像を消す。キーに、人が付けたファイル名を使わない", async () => {
    await env.MEDIA.put("beers/before.jpg", new Uint8Array([1]));
    let passed: string | null | undefined;
    const result = await saveWithImage(formOf({ image: jpeg() }), env.MEDIA, "beers", "beers/before.jpg", async (imageKey) => {
      passed = imageKey;
      return { ok: true, id: 1 };
    });
    expect(result).toEqual({ ok: true, id: 1 });
    expect(passed).toMatch(/^beers\/admin\/[0-9a-f-]{36}\.jpg$/);
    expect((await env.MEDIA.head(passed ?? ""))?.httpMetadata?.contentType).toBe("image/jpeg");
    expect(await env.MEDIA.head("beers/before.jpg")).toBeNull();
  });

  it("保存できなければ、置いたばかりの画像を消し、前の画像は残す", async () => {
    await env.MEDIA.put("beers/keep.jpg", new Uint8Array([1]));
    let passed: string | null | undefined;
    const refused = await saveWithImage(formOf({ image: jpeg() }), env.MEDIA, "beers", "beers/keep.jpg", async (imageKey) => {
      passed = imageKey;
      return { ok: false, error: "同じ名前がある" };
    });
    expect(refused).toEqual({ ok: false, error: "同じ名前がある" });
    expect(await env.MEDIA.head(passed ?? "")).toBeNull();
    expect(await env.MEDIA.head("beers/keep.jpg")).not.toBeNull();

    await expect(
      saveWithImage(formOf({ image: jpeg() }), env.MEDIA, "beers", "beers/keep.jpg", async (imageKey) => {
        passed = imageKey;
        throw new Error("DB が落ちた");
      }),
    ).rejects.toThrow("DB が落ちた");
    expect(await env.MEDIA.head(passed ?? "")).toBeNull();
    expect(await env.MEDIA.head("beers/keep.jpg")).not.toBeNull();
  });

  it("画像を選ばなければ、そのまま。「この画像を外す」なら、前の画像を消す", async () => {
    await env.MEDIA.put("breweries/logo.png", new Uint8Array([1]));
    const calls: Array<string | null | undefined> = [];
    const save = async (imageKey: string | null | undefined) => {
      calls.push(imageKey);
      return { ok: true as const, id: 2 };
    };
    await saveWithImage(formOf({}), env.MEDIA, "breweries", "breweries/logo.png", save);
    expect(await env.MEDIA.head("breweries/logo.png")).not.toBeNull();
    await saveWithImage(formOf({ remove_image: "1" }), env.MEDIA, "breweries", "breweries/logo.png", save);
    expect(await env.MEDIA.head("breweries/logo.png")).toBeNull();
    expect(calls).toEqual([undefined, null]);
  });

  it("保存のあとに、画像が付いているか（ロゴの許可の記録が要るかを決める）", () => {
    expect(willHaveImage(formOf({ image: jpeg() }), null)).toBe(true);
    expect(willHaveImage(formOf({}), null)).toBe(false);
    // 画像を選ばずに送ると、空のファイルが届く
    expect(willHaveImage(formOf({ image: new File([], "") }), null)).toBe(false);
    expect(willHaveImage(formOf({}), "breweries/old.png")).toBe(true);
    expect(willHaveImage(formOf({ remove_image: "1" }), "breweries/old.png")).toBe(false);
    expect(willHaveImage(formOf({ remove_image: "1", image: jpeg() }), "breweries/old.png")).toBe(true);
  });

  it("画像でないファイルは、保存を呼ばずに断る", async () => {
    let called = false;
    const result = await saveWithImage(formOf({ image: new File(["<svg></svg>"], "a.jpg", { type: "image/jpeg" }) }), env.MEDIA, "beers", null, async () => {
      called = true;
      return { ok: true, id: 3 };
    });
    expect(result).toEqual({ ok: false, error: "画像は JPEG・PNG・WebP のどれかにしてください" });
    expect(called).toBe(false);
  });
});
