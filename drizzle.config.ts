// drizzle-kit の設定。スキーマ（src/lib/db/schema/）から、マイグレーション（migrations/）を作るのにだけ使う（dip db generate）。
// 当てるのは cf（dip db migrate）。drizzle-kit は Cloudflare にはつながない。

import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "sqlite",
  schema: "./src/lib/db/schema/index.ts",
  // DRIZZLE_OUT は、スキーマとマイグレーションのずれを見つけるテスト（tests/unit/migrations.test.ts）が、写しに向けて作らせるときに使う
  out: process.env.DRIZZLE_OUT ?? "./migrations",
});
