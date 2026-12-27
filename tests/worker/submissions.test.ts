// 申請（src/lib/db/submissions.ts）。申請中として入り、公開のページには出ない。

import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { listBeers } from "#/lib/db/beers.ts";
import { listBreweries } from "#/lib/db/breweries.ts";
import { createDb } from "#/lib/db/client.ts";
import { beers, beerStyles, breweries } from "#/lib/db/schema/index.ts";
import { listMySubmissions, listSubmitOptions, MY_SUBMISSIONS_MAX, PENDING_SUBMISSIONS_MAX, submitBeer, submitBrewery, submitStyle } from "#/lib/db/submissions.ts";
import { NO_BEER_CONDITIONS } from "#/lib/beer-filters.ts";

const db = createDb(env.DB);

beforeAll(async () => {
  await env.DB.batch(
    [
      "INSERT INTO users (id, email) VALUES ('u1', 'u1@example.com'), ('u2', 'u2@example.com'), ('u3', 'u3@example.com')",
      `INSERT INTO breweries (id, name, status, submitted_by) VALUES
        (1, 'うみ醸造', 'approved', NULL), (2, 'やま醸造', 'approved', NULL),
        (3, 'u2 が申請中の醸造所', 'pending', 'u2'), (4, '却下された醸造所', 'rejected', 'u1')`,
      `INSERT INTO beer_styles (id, name, status, submitted_by) VALUES
        (1, 'IPA', 'approved', NULL), (2, 'その他', 'approved', NULL), (3, 'u2 が申請中のスタイル', 'pending', 'u2')`,
      "INSERT INTO beer_style_other_names (style_id, name) VALUES (1, 'インディア・ペールエール')",
      "INSERT INTO beers (id, name, brewery_id, status) VALUES (1, 'うみの IPA', 1, 'approved')",
    ].map((statement) => env.DB.prepare(statement)),
  );
});

describe("ビールの申請", () => {
  it("申請中として入る。申請した会員が残る。公開の一覧には出ない", async () => {
    const result = await submitBeer(db, "u1", { name: "うみのラガー", breweryId: 1, styleId: 1, customStyleText: "使わない" });
    expect(result.ok).toBe(true);
    const [row] = await db.select().from(beers).where(eq(beers.name, "うみのラガー"));
    expect(row).toMatchObject({ status: "pending", submittedBy: "u1", breweryId: 1, styleId: 1, customStyleText: null });
    const list = await listBeers(db, { ...NO_BEER_CONDITIONS, page: 1 });
    expect(list.beers.map((beer) => beer.name)).toEqual(["うみの IPA"]);
  });

  it("自分で書くスタイルの名前は、「その他」を選んだときだけ持つ", async () => {
    await submitBeer(db, "u1", { name: "うみのフルーツ", breweryId: 1, styleId: 2, customStyleText: "フルーツエール" });
    const [row] = await db.select().from(beers).where(eq(beers.name, "うみのフルーツ"));
    expect(row).toMatchObject({ styleId: 2, customStyleText: "フルーツエール" });
  });

  it("同じブルワリーに同じ名前があれば、断る。別のブルワリーなら、同じ名前でも入る", async () => {
    expect(await submitBeer(db, "u1", { name: "うみの IPA", breweryId: 1, styleId: null, customStyleText: null })).toEqual({
      ok: false,
      error: "このブルワリーには、同じ名前のビールが既に登録（または申請）されています",
    });
    // 申請中のものと同じ名前も、断る
    expect((await submitBeer(db, "u2", { name: "うみのラガー", breweryId: 1, styleId: null, customStyleText: null })).ok).toBe(false);
    expect((await submitBeer(db, "u1", { name: "うみの IPA", breweryId: 2, styleId: null, customStyleText: null })).ok).toBe(true);
  });

  it("選べるのは、公開のものと、自分が申請中のものだけ", async () => {
    const input = { name: "選べないもの", styleId: null, customStyleText: null };
    // 人が申請中のブルワリー、却下されたブルワリー、ないブルワリー
    for (const breweryId of [3, 4, 999]) {
      expect(await submitBeer(db, "u1", { ...input, breweryId }), String(breweryId)).toEqual({ ok: false, error: "ブルワリーを選択してください" });
    }
    expect(await submitBeer(db, "u1", { ...input, breweryId: 1, styleId: 3 })).toEqual({ ok: false, error: "ビアスタイルを選び直してください" });
    // 申請した本人は、選べる
    expect((await submitBeer(db, "u2", { name: "u2 のビール", breweryId: 3, styleId: 3, customStyleText: null })).ok).toBe(true);
  });
});

describe("フォームの選択肢", () => {
  it("公開のものと、自分が申請中のもの。「その他」のスタイルは最後", async () => {
    const mine = await listSubmitOptions(db, "u2");
    expect(mine.breweries).toEqual([
      { id: 3, name: "u2 が申請中の醸造所", pending: true },
      { id: 1, name: "うみ醸造", pending: false },
      { id: 2, name: "やま醸造", pending: false },
    ]);
    expect(mine.styles.map((style) => style.name)).toEqual(["IPA", "u2 が申請中のスタイル", "その他"]);

    const others = await listSubmitOptions(db, "u1");
    expect(others.breweries.map((brewery) => brewery.name)).toEqual(["うみ醸造", "やま醸造"]);
    expect(others.styles.map((style) => style.name)).toEqual(["IPA", "その他"]);
  });
});

describe("ブルワリーとスタイルの申請", () => {
  it("名前だけで、申請中として入る。公開の一覧には出ない", async () => {
    expect((await submitBrewery(db, "u1", "あたらしい醸造所")).ok).toBe(true);
    const [brewery] = await db.select().from(breweries).where(eq(breweries.name, "あたらしい醸造所"));
    expect(brewery).toMatchObject({ status: "pending", submittedBy: "u1", prefectureId: null });
    const list = await listBreweries(db, { q: null, prefectureId: null, page: 1 });
    expect(list.breweries.map((item) => item.name)).not.toContain("あたらしい醸造所");

    expect((await submitStyle(db, "u1", "あたらしいスタイル")).ok).toBe(true);
    const [style] = await db.select().from(beerStyles).where(eq(beerStyles.name, "あたらしいスタイル"));
    expect(style).toMatchObject({ status: "pending", submittedBy: "u1" });
  });

  it("同じ名前（申請中・却下のものも）は断る。スタイルは、別名とも比べる", async () => {
    expect(await submitBrewery(db, "u2", "うみ醸造")).toEqual({ ok: false, error: "同じ名前のブルワリーが既に登録（または申請）されています" });
    expect((await submitBrewery(db, "u2", "却下された醸造所")).ok).toBe(false);
    expect(await submitStyle(db, "u2", "IPA")).toEqual({ ok: false, error: "同じ名前のスタイルが既に登録（または申請）されています" });
    expect(await submitStyle(db, "u2", "インディア・ペールエール")).toEqual({
      ok: false,
      error: "この名前は既に別のスタイルの別名として登録されています",
    });
  });
});

describe("申請の数", () => {
  it("確認待ちが多くなると、次の申請を断る。確認が済めば、また申請できる", async () => {
    for (let index = 0; index < PENDING_SUBMISSIONS_MAX; index++) {
      const result = await submitBrewery(db, "u3", `たくさんの醸造所 ${index}`);
      expect(result.ok, String(index)).toBe(true);
    }
    const refused = { ok: false, error: "確認待ちの申請が多くなっています。確認が済むまで、しばらくお待ちください" };
    expect(await submitBrewery(db, "u3", "もう 1 つ")).toEqual(refused);
    expect(await submitStyle(db, "u3", "もう 1 つ")).toEqual(refused);
    expect(await submitBeer(db, "u3", { name: "もう 1 つ", breweryId: 1, styleId: null, customStyleText: null })).toEqual(refused);
    // ほかの会員は、申請できる
    expect((await submitBrewery(db, "u2", "u2 の 2 つ目")).ok).toBe(true);

    await db.update(breweries).set({ status: "approved" }).where(eq(breweries.name, "たくさんの醸造所 0"));
    expect((await submitBrewery(db, "u3", "もう 1 つ")).ok).toBe(true);
  });
});

describe("自分の申請の一覧（マイページ）", () => {
  beforeAll(async () => {
    await env.DB.batch(
      [
        "INSERT INTO users (id, email) VALUES ('u4', 'u4@example.com'), ('u5', 'u5@example.com'), ('u6', 'u6@example.com')",
        `INSERT INTO breweries (id, name, status, submitted_by, created_at) VALUES
          (101, 'u4 の確認待ちの醸造所', 'pending', 'u4', 1000),
          (102, 'u4 の公開の醸造所', 'approved', 'u4', 2000),
          (103, 'u4 の見送りの醸造所', 'rejected', 'u4', 3000),
          (104, 'u5 の醸造所', 'pending', 'u5', 4000)`,
        "INSERT INTO beer_styles (id, name, status, submitted_by, created_at) VALUES (101, 'u4 のスタイル', 'approved', 'u4', 5000)",
        `INSERT INTO beers (id, name, brewery_id, status, submitted_by, created_at) VALUES
          (101, '公開のビール', 102, 'approved', 'u4', 6000),
          (102, 'ブルワリーが確認待ちのビール', 101, 'approved', 'u4', 7000),
          (103, 'ブルワリーが見送りのビール', 103, 'approved', 'u4', 8000),
          (104, '確認待ちのビール', 102, 'pending', 'u4', 9000),
          (105, 'u5 のビール', 102, 'pending', 'u5', 9500)`,
      ].map((statement) => env.DB.prepare(statement)),
    );
  });

  it("自分が申請したものだけが、新しい順に出る。公開のページへ行けるのは、公開のものだけ", async () => {
    const { submissions, truncated } = await listMySubmissions(db, "u4");
    expect(truncated).toBe(false);
    expect(submissions.map(({ kind, name, breweryName, status, href }) => ({ kind, name, breweryName, status, href }))).toEqual([
      { kind: "beer", name: "確認待ちのビール", breweryName: "u4 の公開の醸造所", status: "pending", href: null },
      // ビールは確認済みでも、ブルワリーが公開でなければ、公開のページには出ない。ブルワリーの状態を見せる
      { kind: "beer", name: "ブルワリーが見送りのビール", breweryName: "u4 の見送りの醸造所", status: "rejected", href: null },
      { kind: "beer", name: "ブルワリーが確認待ちのビール", breweryName: "u4 の確認待ちの醸造所", status: "pending", href: null },
      { kind: "beer", name: "公開のビール", breweryName: "u4 の公開の醸造所", status: "approved", href: "/beers/101" },
      { kind: "style", name: "u4 のスタイル", breweryName: null, status: "approved", href: "/styles/101" },
      { kind: "brewery", name: "u4 の見送りの醸造所", breweryName: null, status: "rejected", href: null },
      { kind: "brewery", name: "u4 の公開の醸造所", breweryName: null, status: "approved", href: "/breweries/102" },
      { kind: "brewery", name: "u4 の確認待ちの醸造所", breweryName: null, status: "pending", href: null },
    ]);
    expect(submissions[0]?.createdAt.getTime()).toBe(9000 * 1000);
  });

  it("申請していなければ、空", async () => {
    expect(await listMySubmissions(db, "u6")).toEqual({ submissions: [], truncated: false });
  });

  it("新しいものから上限まで。もっと古いものがあれば、truncated", async () => {
    const values = Array.from({ length: MY_SUBMISSIONS_MAX + 1 }, (_, index) => `('u6 のスタイル ${index}', 'pending', 'u6', ${10_000 + index})`).join(", ");
    await env.DB.prepare(`INSERT INTO beer_styles (name, status, submitted_by, created_at) VALUES ${values}`).run();
    const { submissions, truncated } = await listMySubmissions(db, "u6");
    expect(submissions).toHaveLength(MY_SUBMISSIONS_MAX);
    expect(truncated).toBe(true);
    expect(submissions[0]?.name).toBe(`u6 のスタイル ${MY_SUBMISSIONS_MAX}`);
    expect(submissions.at(-1)?.name).toBe("u6 のスタイル 1");
  });
});
