// テストのファイルごとに、空の D1 にマイグレーションを当て、マスターデータ（src/lib/db/master.ts）を入れる。

import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { masterStatements } from "#/lib/db/master.ts";

await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
await env.DB.batch(masterStatements().map(({ sql, params }) => env.DB.prepare(sql).bind(...params)));
