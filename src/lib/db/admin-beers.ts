// 管理画面の、ビールの読み書き。公開でないもの（申請中・却下）も扱う。

import { and, asc, count, desc, eq, or } from "drizzle-orm";
import type { AdminListQuery } from "#/lib/admin.ts";
import type { BeerFormInput } from "#/lib/admin-forms.ts";
import { type DeleteResult, isForeignKeyError, isUniqueError, type SaveResult, statusCounts, type StatusCounts, type Submitter } from "#/lib/db/admin.ts";
import { OTHER_STYLE_NAME } from "#/lib/db/beers.ts";
import type { Db } from "#/lib/db/client.ts";
import { beers, beerStyles, breweries, users, type Beer, type ReviewStatus } from "#/lib/db/schema/index.ts";
import { nameContains } from "#/lib/db/search.ts";
import { sortByName } from "#/lib/name-order.ts";
import { ITEMS_PER_PAGE } from "#/lib/pagination.ts";

const DUPLICATE = "このブルワリーには、同じ名前のビールが既に登録されています";

/** 一覧の 1 行。ブルワリーとスタイルは、状態も持つ（公開でないと、ビールを確認済みにしても、そのままは出ない） */
export type AdminBeerRow = {
  id: number;
  name: string;
  status: ReviewStatus;
  abv: number | null;
  customStyleText: string | null;
  createdAt: Date;
  brewery: { name: string; status: ReviewStatus };
  style: { name: string; status: ReviewStatus } | null;
};

export function countAdminBeers(db: Db): Promise<StatusCounts> {
  return statusCounts(db, beers);
}

/** ビールの一覧。新しい順で、1 ページ分。キーワードは、ビールかブルワリーの、名前・読み・英語での名前に含むもの */
export async function listAdminBeers(db: Db, query: AdminListQuery): Promise<{ beers: Array<AdminBeerRow>; totalCount: number }> {
  const where = and(
    query.status ? eq(beers.status, query.status) : undefined,
    query.q ? or(nameContains(beers, query.q), nameContains(breweries, query.q)) : undefined,
  );
  const [total] = await db.select({ value: count() }).from(beers).innerJoin(breweries, eq(beers.breweryId, breweries.id)).where(where);
  const rows = await db
    .select({
      id: beers.id,
      name: beers.name,
      status: beers.status,
      abv: beers.abv,
      customStyleText: beers.customStyleText,
      createdAt: beers.createdAt,
      brewery: { name: breweries.name, status: breweries.status },
      style: { name: beerStyles.name, status: beerStyles.status },
    })
    .from(beers)
    .innerJoin(breweries, eq(beers.breweryId, breweries.id))
    .leftJoin(beerStyles, eq(beers.styleId, beerStyles.id))
    .where(where)
    .orderBy(desc(beers.createdAt), desc(beers.id))
    .limit(ITEMS_PER_PAGE)
    .offset((query.page - 1) * ITEMS_PER_PAGE);
  return { beers: rows, totalCount: total?.value ?? 0 };
}

export type AdminBeer = { beer: Beer; submitter: Submitter | null };

/** 編集するビール。申請した会員も付ける。なければ null */
export async function getAdminBeer(db: Db, id: number): Promise<AdminBeer | null> {
  const [row] = await db
    .select({ beer: beers, submitter: { displayName: users.displayName, email: users.email } })
    .from(beers)
    .leftJoin(users, eq(beers.submittedBy, users.id))
    .where(eq(beers.id, id))
    .limit(1);
  return row ?? null;
}

/** フォームの選択肢。状態も持つ（公開でないものには、印を付けて出す） */
export type FormOption = { id: number; name: string; status: ReviewStatus };

export type BeerFormOptions = { breweries: Array<FormOption>; styles: Array<FormOption> };

/** ビールのフォームに出す、ブルワリーとスタイル。状態にかかわらず、すべて。名前の順で、「その他」のスタイルは最後 */
export async function listBeerFormOptions(db: Db): Promise<BeerFormOptions> {
  const [breweryRows, styleRows] = await Promise.all([
    db.select({ id: breweries.id, name: breweries.name, nameKana: breweries.nameKana, status: breweries.status }).from(breweries).orderBy(asc(breweries.id)),
    db.select({ id: beerStyles.id, name: beerStyles.name, status: beerStyles.status }).from(beerStyles).orderBy(asc(beerStyles.id)),
  ]);
  const styles = sortByName(styleRows);
  return {
    breweries: sortByName(breweryRows).map(({ id, name, status }) => ({ id, name, status })),
    styles: [...styles.filter((style) => style.name !== OTHER_STYLE_NAME), ...styles.filter((style) => style.name === OTHER_STYLE_NAME)],
  };
}

/**
 * 選んだブルワリーとスタイルがあるかを確かめる。なければ、その理由。
 * 自分で書くスタイルの名前は、「その他」を選んだときだけ持つ
 */
async function checked(db: Db, input: BeerFormInput): Promise<{ ok: true; values: BeerFormInput } | { ok: false; error: string }> {
  const [brewery] = await db.select({ id: breweries.id }).from(breweries).where(eq(breweries.id, input.breweryId)).limit(1);
  if (!brewery) {
    return { ok: false, error: "ブルワリーを選択してください" };
  }
  let customStyleText: string | null = null;
  if (input.styleId !== null) {
    const [style] = await db.select({ name: beerStyles.name }).from(beerStyles).where(eq(beerStyles.id, input.styleId)).limit(1);
    if (!style) {
      return { ok: false, error: "スタイルを選び直してください" };
    }
    customStyleText = style.name === OTHER_STYLE_NAME ? input.customStyleText : null;
  }
  return { ok: true, values: { ...input, customStyleText } };
}

/** ビールを作る。同じブルワリーに同じ名前があれば、断る */
export async function createAdminBeer(db: Db, input: BeerFormInput, imageKey: string | null): Promise<SaveResult> {
  const result = await checked(db, input);
  if (!result.ok) {
    return result;
  }
  // 同じ名前が先にあれば、入らない（表の制約。確かめてから入れる形にすると、同時に来たときにすり抜ける）
  const [row] = await db
    .insert(beers)
    .values({ ...result.values, imageKey })
    .onConflictDoNothing()
    .returning({ id: beers.id });
  return row ? { ok: true, id: row.id } : { ok: false, error: DUPLICATE };
}

/** ビールを直す。imageKey は、新しい画像のキー。null なら外す。書かなければ、そのまま */
export async function updateAdminBeer(db: Db, id: number, input: BeerFormInput, imageKey?: string | null): Promise<SaveResult> {
  const result = await checked(db, input);
  if (!result.ok) {
    return result;
  }
  try {
    const [row] = await db
      .update(beers)
      .set({ ...result.values, ...(imageKey === undefined ? {} : { imageKey }) })
      .where(eq(beers.id, id))
      .returning({ id: beers.id });
    return row ? { ok: true, id: row.id } : { ok: false, error: "このビールは、もうありません" };
  } catch (error) {
    if (isUniqueError(error)) {
      return { ok: false, error: DUPLICATE };
    }
    throw error;
  }
}

/** 状態だけを変える（一覧の「確認」） */
export async function setBeerStatus(db: Db, id: number, status: ReviewStatus): Promise<void> {
  await db.update(beers).set({ status }).where(eq(beers.id, id));
}

/** ビールを消す。レビューかお気に入りが付いていれば、断る（付いているものごと消すことはしない） */
export async function deleteAdminBeer(db: Db, id: number): Promise<DeleteResult> {
  try {
    const [row] = await db.delete(beers).where(eq(beers.id, id)).returning({ imageKey: beers.imageKey });
    return { ok: true, imageKey: row?.imageKey ?? null };
  } catch (error) {
    if (isForeignKeyError(error)) {
      return {
        ok: false,
        error: "このビールには、レビューかお気に入りが付いているので、削除できません。公開のページから外すには、編集の画面で状態を「却下」にしてください",
      };
    }
    throw error;
  }
}
