// 管理画面の、ブルワリーの読み書き。公開でないもの（申請中・却下）も扱う。

import { and, count, desc, eq } from "drizzle-orm";
import type { AdminListQuery } from "#/lib/admin.ts";
import type { BreweryFormInput } from "#/lib/admin-forms.ts";
import { type DeleteResult, isForeignKeyError, isUniqueError, type SaveResult, statusCounts, type StatusCounts, type Submitter } from "#/lib/db/admin.ts";
import type { Db } from "#/lib/db/client.ts";
import { getPrefecture } from "#/lib/db/prefectures.ts";
import { breweries, prefectures, users, type Brewery, type ReviewStatus } from "#/lib/db/schema/index.ts";
import { nameContains } from "#/lib/db/search.ts";
import { ITEMS_PER_PAGE } from "#/lib/pagination.ts";

const DUPLICATE = "同じ名前のブルワリーが既に登録されています";

export type AdminBreweryRow = {
  id: number;
  name: string;
  status: ReviewStatus;
  prefectureName: string | null;
  createdAt: Date;
};

export function countAdminBreweries(db: Db): Promise<StatusCounts> {
  return statusCounts(db, breweries);
}

/** ブルワリーの一覧。新しい順で、1 ページ分。キーワードは、名前・読み・英語での名前に含むもの */
export async function listAdminBreweries(db: Db, query: AdminListQuery): Promise<{ breweries: Array<AdminBreweryRow>; totalCount: number }> {
  const where = and(query.status ? eq(breweries.status, query.status) : undefined, query.q ? nameContains(breweries, query.q) : undefined);
  const [total] = await db.select({ value: count() }).from(breweries).where(where);
  const rows = await db
    .select({
      id: breweries.id,
      name: breweries.name,
      status: breweries.status,
      prefectureName: prefectures.name,
      createdAt: breweries.createdAt,
    })
    .from(breweries)
    .leftJoin(prefectures, eq(breweries.prefectureId, prefectures.id))
    .where(where)
    .orderBy(desc(breweries.createdAt), desc(breweries.id))
    .limit(ITEMS_PER_PAGE)
    .offset((query.page - 1) * ITEMS_PER_PAGE);
  return { breweries: rows, totalCount: total?.value ?? 0 };
}

export type AdminBrewery = { brewery: Brewery; submitter: Submitter | null };

/** 編集するブルワリー。申請した会員も付ける。なければ null */
export async function getAdminBrewery(db: Db, id: number): Promise<AdminBrewery | null> {
  const [row] = await db
    .select({ brewery: breweries, submitter: { displayName: users.displayName, email: users.email } })
    .from(breweries)
    .leftJoin(users, eq(breweries.submittedBy, users.id))
    .where(eq(breweries.id, id))
    .limit(1);
  return row ?? null;
}

/** 選んだ都道府県がなければ、その理由 */
async function prefectureError(db: Db, input: BreweryFormInput): Promise<string | null> {
  if (input.prefectureId === null || (await getPrefecture(db, input.prefectureId))) {
    return null;
  }
  return "都道府県を選び直してください";
}

/** ブルワリーを作る。同じ名前があれば、断る */
export async function createAdminBrewery(db: Db, input: BreweryFormInput, imageKey: string | null): Promise<SaveResult> {
  const error = await prefectureError(db, input);
  if (error) {
    return { ok: false, error };
  }
  const [row] = await db
    .insert(breweries)
    .values({ ...input, imageKey })
    .onConflictDoNothing()
    .returning({ id: breweries.id });
  return row ? { ok: true, id: row.id } : { ok: false, error: DUPLICATE };
}

/** ブルワリーを直す。imageKey は、新しい画像のキー。null なら外す。書かなければ、そのまま */
export async function updateAdminBrewery(db: Db, id: number, input: BreweryFormInput, imageKey?: string | null): Promise<SaveResult> {
  const error = await prefectureError(db, input);
  if (error) {
    return { ok: false, error };
  }
  try {
    const [row] = await db
      .update(breweries)
      .set({ ...input, ...(imageKey === undefined ? {} : { imageKey }) })
      .where(eq(breweries.id, id))
      .returning({ id: breweries.id });
    return row ? { ok: true, id: row.id } : { ok: false, error: "このブルワリーは、もうありません" };
  } catch (caught) {
    if (isUniqueError(caught)) {
      return { ok: false, error: DUPLICATE };
    }
    throw caught;
  }
}

/** 状態だけを変える（一覧の「確認」） */
export async function setBreweryStatus(db: Db, id: number, status: ReviewStatus): Promise<void> {
  await db.update(breweries).set({ status }).where(eq(breweries.id, id));
}

/** ブルワリーを消す。ビールが登録されていれば、断る */
export async function deleteAdminBrewery(db: Db, id: number): Promise<DeleteResult> {
  try {
    const [row] = await db.delete(breweries).where(eq(breweries.id, id)).returning({ imageKey: breweries.imageKey });
    return { ok: true, imageKey: row?.imageKey ?? null };
  } catch (caught) {
    if (isForeignKeyError(caught)) {
      return {
        ok: false,
        error: "このブルワリーには、ビールが登録されているので、削除できません。公開のページから外すには、編集の画面で状態を「却下」にしてください",
      };
    }
    throw caught;
  }
}
