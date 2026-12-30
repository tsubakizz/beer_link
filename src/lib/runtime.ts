// Worker の binding を読む小さな関数。ページと部品から使う（Node のテストからは使わない）。

import { env } from "cloudflare:workers";
import { createDb, type Db } from "#/lib/db/client.ts";
import { mediaUrl } from "#/lib/media.ts";

/** D1 を Drizzle で読み書きする入り口 */
export function db(): Db {
  return createDb(env.DB);
}

/** どこで動いているか（local・staging・production） */
export function stage(): string {
  return env.STAGE;
}

/** 画像のキーから URL を作る */
export function imageUrl(key: string): string {
  return mediaUrl(env.MEDIA_BASE_URL, key);
}
