// レビュー・お気に入り・会員の読み書き（src/lib/db/reviews.ts、users.ts）。

import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { createDb } from "#/lib/db/client.ts";
import {
  createReview,
  deleteOwnReview,
  getOwnReview,
  isFavorite,
  isPublishedBeer,
  listFavoriteBeers,
  listUserReviews,
  toggleFavorite,
  updateOwnReview,
} from "#/lib/db/reviews.ts";
import { getUser, updateProfile } from "#/lib/db/users.ts";

const db = createDb(env.DB);
const input = { rating: 4, bitterness: 2, sweetness: null, body: null, aroma: null, sourness: null, comment: "うまい" };

beforeAll(async () => {
  await env.DB.batch(
    [
      "INSERT INTO breweries (id, name, status) VALUES (1, 'うみ醸造', 'approved'), (2, '申請中の醸造所', 'pending')",
      `INSERT INTO beers (id, name, brewery_id, status) VALUES
        (1, 'うみの IPA', 1, 'approved'), (2, 'うみのラガー', 1, 'approved'), (3, '申請中のビール', 1, 'pending'), (4, '申請中の醸造所のビール', 2, 'approved')`,
      "INSERT INTO users (id, email, display_name) VALUES ('u1', 'u1@example.com', 'ひとりめ'), ('u2', 'u2@example.com', NULL)",
    ].map((statement) => env.DB.prepare(statement)),
  );
});

describe("レビュー", () => {
  it("書いたレビューは、書いた本人だけが読み出せて、直せて、消せる", async () => {
    const id = await createReview(db, "u1", 1, input, "reviews/u1/a.jpg");
    expect((await getOwnReview(db, "u1", 1, id))?.comment).toBe("うまい");
    expect(await getOwnReview(db, "u2", 1, id)).toBeNull();
    expect(await getOwnReview(db, "u1", 2, id)).toBeNull();

    await updateOwnReview(db, "u2", id, { ...input, rating: 1, comment: "書き換え" });
    expect((await getOwnReview(db, "u1", 1, id))?.rating).toBe(4);

    await updateOwnReview(db, "u1", id, { ...input, rating: 5 });
    const updated = await getOwnReview(db, "u1", 1, id);
    expect(updated?.rating).toBe(5);
    expect(updated?.imageKey).toBe("reviews/u1/a.jpg");
    await updateOwnReview(db, "u1", id, input, null);
    expect((await getOwnReview(db, "u1", 1, id))?.imageKey).toBeNull();

    expect(await deleteOwnReview(db, "u2", id)).toBeNull();
    expect(await deleteOwnReview(db, "u1", id)).toEqual({ imageKey: null });
    expect(await getOwnReview(db, "u1", 1, id)).toBeNull();
  });

  it("自分のレビューを、新しい順に、ビールの名前と一緒に返す", async () => {
    await env.DB.prepare(
      "INSERT INTO reviews (user_id, beer_id, rating, created_at) VALUES ('u1', 1, 3, 1000), ('u1', 2, 5, 2000), ('u2', 1, 1, 3000)",
    ).run();
    const list = await listUserReviews(db, "u1");
    expect(list.map((review) => [review.beer.name, review.rating, review.breweryName])).toEqual([
      ["うみのラガー", 5, "うみ醸造"],
      ["うみの IPA", 3, "うみ醸造"],
    ]);
  });

  it("制約：評価は 1〜5", async () => {
    await expect(createReview(db, "u1", 1, { ...input, rating: 6 }, null)).rejects.toThrow();
  });
});

describe("お気に入り", () => {
  it("公開のビールかを確かめられる", async () => {
    expect(await isPublishedBeer(db, 1)).toBe(true);
    expect(await isPublishedBeer(db, 3)).toBe(false);
    expect(await isPublishedBeer(db, 4)).toBe(false);
    expect(await isPublishedBeer(db, 999)).toBe(false);
  });

  it("付ける・外すを切り替える。一覧は、新しく付けた順", async () => {
    expect(await toggleFavorite(db, "u1", 1)).toBe(true);
    expect(await toggleFavorite(db, "u1", 2)).toBe(true);
    expect(await isFavorite(db, "u1", 1)).toBe(true);
    expect(await isFavorite(db, "u2", 1)).toBe(false);
    expect((await listFavoriteBeers(db, "u1")).map((beer) => beer.name).sort()).toEqual(["うみの IPA", "うみのラガー"]);
    expect(await toggleFavorite(db, "u1", 1)).toBe(false);
    expect((await listFavoriteBeers(db, "u1")).map((beer) => beer.name)).toEqual(["うみのラガー"]);
    expect(await listFavoriteBeers(db, "u2")).toEqual([]);
  });

  it("お気に入りが 100 件を超えても、一覧を出せる（D1 は、1 つの文に渡せる値が 100 個まで）", async () => {
    const numbers = Array.from({ length: 120 }, (_, index) => 1001 + index);
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO users (id, email) VALUES ('u3', 'u3@example.com')`),
      env.DB.prepare(`INSERT INTO beers (id, name, brewery_id, status) VALUES ${numbers.map((id) => `(${id}, 'たくさん ${id}', 1, 'approved')`).join(", ")}`),
      env.DB.prepare(`INSERT INTO beer_favorites (user_id, beer_id, created_at) VALUES ${numbers.map((id) => `('u3', ${id}, ${id})`).join(", ")}`),
    ]);
    const list = await listFavoriteBeers(db, "u3");
    expect(list).toHaveLength(120);
    // 新しく付けた順
    expect(list.slice(0, 2).map((beer) => beer.id)).toEqual([1120, 1119]);
    // お気に入りは、ビールを消しても一緒には消えない（先に消す）
    await env.DB.batch([env.DB.prepare("DELETE FROM beer_favorites WHERE user_id = 'u3'"), env.DB.prepare("DELETE FROM beers WHERE id > 1000")]);
  });

  it("公開でなくなったビールは、お気に入りの一覧に出さない", async () => {
    await env.DB.prepare("INSERT INTO beer_favorites (user_id, beer_id) VALUES ('u2', 3)").run();
    expect(await listFavoriteBeers(db, "u2")).toEqual([]);
  });
});

describe("会員", () => {
  it("プロフィールを直せる", async () => {
    await updateProfile(db, "u2", { displayName: "ふたりめ", bio: "IPA が好き" });
    const user = await getUser(db, "u2");
    expect(user?.displayName).toBe("ふたりめ");
    expect(user?.bio).toBe("IPA が好き");
    expect(user?.emailVerified).toBe(false);
    expect(await getUser(db, "nobody")).toBeNull();
  });
});
