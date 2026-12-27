// D1 を Drizzle で読み書きするための入り口。
// DB を読む関数（src/lib/db/*.ts）は、ここで作った Db を引数で受け取る（ページからも、テストからも同じように呼べる）。

import { drizzle } from "drizzle-orm/d1";
import * as schema from "#/lib/db/schema/index.ts";

export function createDb(d1: D1Database) {
  return drizzle(d1, { schema });
}

export type Db = ReturnType<typeof createDb>;
