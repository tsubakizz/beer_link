// 管理画面の読み書きで共通のもの。管理画面は、公開でないもの（申請中・却下）も扱う。
// 表ごとの読み書きは admin-beers.ts・admin-breweries.ts・admin-styles.ts、お問い合わせは contacts.ts。

import { count, eq } from "drizzle-orm";
import type { Db } from "#/lib/db/client.ts";
import { beers, beerStyles, breweries, contacts, reviews, type ReviewStatus } from "#/lib/db/schema/index.ts";

/** 保存の結果。できなければ、フォームに出す理由 */
export type SaveResult = { ok: true; id: number } | { ok: false; error: string };

/** 削除の結果。imageKey は、消した行に付いていた画像（呼んだ側が R2 から消す） */
export type DeleteResult = { ok: true; imageKey: string | null } | { ok: false; error: string };

/** 申請した会員 */
export type Submitter = { displayName: string | null; email: string };

/** 状態ごとの件数 */
export type StatusCounts = Record<ReviewStatus, number> & { total: number };

/** 状態（申請中・公開・却下）を持つ表 */
type ReviewedTable = typeof beers | typeof breweries | typeof beerStyles;

export async function statusCounts(db: Db, table: ReviewedTable): Promise<StatusCounts> {
  const rows = await db.select({ status: table.status, value: count() }).from(table).groupBy(table.status);
  const counts: StatusCounts = { pending: 0, approved: 0, rejected: 0, total: 0 };
  for (const row of rows) {
    counts[row.status] = row.value;
    counts.total += row.value;
  }
  return counts;
}

/** D1 が、表の制約で断ったときの例外か。Drizzle は、元の例外を cause に入れて投げ直すので、たどって探す */
function constraintFailed(error: unknown, kind: "UNIQUE" | "FOREIGN KEY"): boolean {
  for (let current: unknown = error; current instanceof Error; current = current.cause) {
    if (current.message.includes(`${kind} constraint failed`)) {
      return true;
    }
  }
  return false;
}

/** 同じ値が先にあって、入らなかった */
export function isUniqueError(error: unknown): boolean {
  return constraintFailed(error, "UNIQUE");
}

/** ほかの表から指されていて、消せなかった（レビューの付いたビールなど。指している側に cascade はない） */
export function isForeignKeyError(error: unknown): boolean {
  return constraintFailed(error, "FOREIGN KEY");
}

/** ダッシュボードに出す件数 */
export type DashboardCounts = {
  beers: StatusCounts;
  styles: StatusCounts;
  breweries: StatusCounts;
  /** レビューの総数 */
  reviews: number;
  /** 未対応のお問い合わせ */
  pendingContacts: number;
};

export async function dashboardCounts(db: Db): Promise<DashboardCounts> {
  const [beerCounts, styleCounts, breweryCounts, [reviewRow], [contactRow]] = await Promise.all([
    statusCounts(db, beers),
    statusCounts(db, beerStyles),
    statusCounts(db, breweries),
    db.select({ value: count() }).from(reviews),
    db.select({ value: count() }).from(contacts).where(eq(contacts.status, "pending")),
  ]);
  return {
    beers: beerCounts,
    styles: styleCounts,
    breweries: breweryCounts,
    reviews: reviewRow?.value ?? 0,
    pendingContacts: contactRow?.value ?? 0,
  };
}
