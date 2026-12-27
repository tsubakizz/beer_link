// sitemap に載せるページ（src/lib/db/sitemap.ts）と、お問い合わせの保存（src/lib/db/contacts.ts）。

import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { createDb } from "#/lib/db/client.ts";
import { createContact } from "#/lib/db/contacts.ts";
import { listSitemapEntries, STATIC_PATHS } from "#/lib/db/sitemap.ts";

const db = createDb(env.DB);

beforeAll(async () => {
  await env.DB.batch(
    [
      "INSERT INTO breweries (id, name, prefecture_id, status) VALUES (1, 'うみ醸造', 13, 'approved'), (2, '申請中の醸造所', 27, 'pending'), (3, 'ビールのない醸造所', 1, 'approved')",
      "INSERT INTO beer_styles (id, name, status) VALUES (1, 'IPA', 'approved'), (2, 'その他', 'approved'), (3, '申請中のスタイル', 'pending'), (4, 'ビールのないスタイル', 'approved')",
      `INSERT INTO beers (id, name, brewery_id, style_id, abv, ibu, status, updated_at) VALUES
        (1, 'うみの IPA', 1, 1, 6.5, 55, 'approved', 1735787045),
        (2, 'うみのその他', 1, 2, NULL, NULL, 'approved', 1735787045),
        (3, '申請中のビール', 1, 1, 3, 10, 'pending', 1735787045),
        (4, '申請中の醸造所のビール', 2, 1, 9, 10, 'approved', 1735787045)`,
    ].map((statement) => env.DB.prepare(statement)),
  );
});

describe("sitemap に載せるページ", () => {
  it("データによらないページ、公開のもの、ビールのある専用の一覧だけを載せる", async () => {
    const entries = await listSitemapEntries(db);
    const paths = entries.map((entry) => entry.path);
    expect(paths).toEqual([
      ...STATIC_PATHS,
      "/styles/1",
      "/styles/4",
      "/breweries/1",
      "/breweries/3",
      "/beers/1",
      "/beers/2",
      "/breweries/prefecture/1",
      "/breweries/prefecture/13",
      "/beers/style/1",
      "/beers/brewery/1",
      "/beers/prefecture/13",
      "/beers/bitterness/strong",
      "/beers/abv/medium",
    ]);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it("詳細のページには、更新日が付く", async () => {
    const entries = await listSitemapEntries(db);
    expect(entries.find((entry) => entry.path === "/beers/1")?.lastModified).toEqual(new Date("2025-01-02T03:04:05Z"));
    expect(entries.find((entry) => entry.path === "/beers")?.lastModified).toBeUndefined();
  });
});

describe("お問い合わせの保存", () => {
  it("未読で保存する", async () => {
    const id = await createContact(db, { name: "山田", email: "a@example.com", subject: "件名", message: "本文" });
    const row = await env.DB.prepare("SELECT name, email, subject, message, status, submitted_by FROM contacts WHERE id = ?").bind(id).first();
    expect(row).toEqual({ name: "山田", email: "a@example.com", subject: "件名", message: "本文", status: "pending", submitted_by: null });
  });
});
