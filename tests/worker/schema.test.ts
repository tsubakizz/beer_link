// 表の制約（src/lib/db/schema/ から作った migrations/）。書き込むときの、最後の守り。

import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

describe("都道府県", () => {
  it("同じ名前は 2 つ入らない", async () => {
    await expect(env.DB.prepare("INSERT INTO prefectures (id, name) VALUES (100, '東京都')").run()).rejects.toThrow();
  });

  it("名前のないものは入らない", async () => {
    await expect(env.DB.prepare("INSERT INTO prefectures (id, name) VALUES (101, NULL)").run()).rejects.toThrow();
  });

  it("同じ id は 2 つ入らない", async () => {
    await expect(env.DB.prepare("INSERT INTO prefectures (id, name) VALUES (1, '北海道2')").run()).rejects.toThrow();
  });
});
