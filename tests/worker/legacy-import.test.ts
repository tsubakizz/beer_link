// 旧版のデータを入れる文（src/lib/db/legacy-import.ts）を、D1 に流した結果。

import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { createDb } from "#/lib/db/client.ts";
import { legacyImportStatements } from "#/lib/db/legacy-import.ts";
import { beers, beerStyles, breweries, reviews, users } from "#/lib/db/schema/index.ts";
import { inlineSql } from "#/lib/sql.ts";
import { AT_SECONDS, LEGACY_USER_ID, legacyExport } from "#tests/fixtures/legacy-export.ts";

const db = createDb(env.DB);

/** scripts/db.ts と同じく、値を埋め込んだ SQL にして流す */
async function importLegacy(data: unknown): Promise<void> {
  const { statements } = legacyImportStatements(data);
  await env.DB.batch(statements.map((statement) => env.DB.prepare(inlineSql(statement))));
}

async function count(table: string): Promise<number> {
  const row = await env.DB.prepare(`SELECT count(*) AS n FROM ${table}`).first<{ n: number }>();
  return row?.n ?? 0;
}

describe("旧版のデータを入れる", () => {
  beforeAll(async () => {
    await importLegacy(legacyExport());
  });

  it("番号を変えずに入る", async () => {
    const [beer] = await db.select().from(beers);
    expect(beer).toMatchObject({ id: 7, name: "見本のIPA", breweryId: 3, styleId: 1, abv: 6.5, submittedBy: LEGACY_USER_ID });
    expect(await count("beer_style_other_names")).toBe(1);
    expect(await count("beer_style_relations")).toBe(1);
    expect(await count("beer_favorites")).toBe(1);
    expect(await count("contacts")).toBe(0);
  });

  it("「'」や「;」を含む文も、そのまま入る", async () => {
    const [beer] = await db.select({ description: beers.description }).from(beers);
    expect(beer?.description).toBe("It's hoppy; 香りが強い");
  });

  it("日時は、UTC として読んで、秒で持つ", async () => {
    const row = await env.DB.prepare("SELECT created_at, updated_at FROM reviews WHERE id = 2").first<{ created_at: number; updated_at: number }>();
    expect(row?.created_at).toBe(AT_SECONDS);
    expect(row?.updated_at).toBe(Date.UTC(2025, 1, 3, 4, 5, 6) / 1000);
    const [review] = await db.select().from(reviews);
    expect(review?.createdAt.toISOString()).toBe("2025-01-02T03:04:05.000Z");
  });

  it("画像は R2 のキーになる。ブルワリーのロゴは外れる", async () => {
    const [beer] = await db.select({ imageKey: beers.imageKey }).from(beers);
    const [user] = await db.select({ profileImageKey: users.profileImageKey }).from(users);
    const [brewery] = await db.select({ imageKey: breweries.imageKey }).from(breweries);
    expect(beer?.imageKey).toBe("beers/7 photo.webp");
    expect(user?.profileImageKey).toBe("users/avatar.webp");
    expect(brewery?.imageKey).toBeNull();
  });

  it("会員のメールアドレスは、確かめてあるものとして入る（同じメールアドレスの Google で、同じ会員につながるように）", async () => {
    const [user] = await db.select().from(users);
    expect(user).toMatchObject({ id: LEGACY_USER_ID, emailVerified: true });
  });

  it("文字列で来た数（numeric）は、数で入る", async () => {
    const [style] = await db.select({ abvMax: beerStyles.abvMax }).from(beerStyles).where(eq(beerStyles.id, 1));
    expect(style?.abvMax).toBe(7.5);
  });

  it("もう一度流すと、増えずに、取り出したデータに合う", async () => {
    await env.DB.prepare("UPDATE beers SET name = '書き換えた名前' WHERE id = 7").run();
    await importLegacy(legacyExport());
    expect(await count("beers")).toBe(1);
    expect(await count("users")).toBe(1);
    const [beer] = await db.select({ name: beers.name }).from(beers);
    expect(beer?.name).toBe("見本のIPA");
  });

  it("入れたあとに足した行は、いちばん大きい番号の次になる", async () => {
    const [created] = await db.insert(beers).values({ name: "新しいビール", breweryId: 3 }).returning({ id: beers.id });
    expect(created?.id).toBe(8);
  });
});
