// 都道府県の読み出し。

import { asc } from "drizzle-orm";
import type { Db } from "#/lib/db/client.ts";
import { type Prefecture, prefectures } from "#/lib/db/schema/index.ts";

/** 都道府県を、都道府県コードの順に返す */
export async function listPrefectures(db: Db): Promise<Array<Prefecture>> {
  return db.select().from(prefectures).orderBy(asc(prefectures.id));
}
