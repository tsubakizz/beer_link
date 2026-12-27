// 都道府県の読み出し。

import { asc, eq } from "drizzle-orm";
import type { Db } from "#/lib/db/client.ts";
import { type Prefecture, prefectures } from "#/lib/db/schema/index.ts";

/** 都道府県を、都道府県コードの順に返す */
export async function listPrefectures(db: Db): Promise<Array<Prefecture>> {
  return db.select().from(prefectures).orderBy(asc(prefectures.id));
}

/** 都道府県を 1 つ。なければ null */
export async function getPrefecture(db: Db, id: number): Promise<Prefecture | null> {
  const [prefecture] = await db.select().from(prefectures).where(eq(prefectures.id, id)).limit(1);
  return prefecture ?? null;
}
