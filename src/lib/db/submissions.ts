// 申請（会員が足す、ビール・ブルワリー・スタイル）。申請中（pending）で入れる。公開のページに出るのは、管理画面で公開にしたあと。

import { and, asc, count, eq, or, type SQL } from "drizzle-orm";
import { OTHER_STYLE_NAME } from "#/lib/db/beers.ts";
import type { Db } from "#/lib/db/client.ts";
import { beers, beerStyleOtherNames, beerStyles, breweries } from "#/lib/db/schema/index.ts";
import type { BeerSubmitInput } from "#/lib/submit-form.ts";

/** 1 人の会員が、確認待ちにしておける申請の数（ビール・ブルワリー・スタイルの合計）。確認が済めば、また申請できる */
export const PENDING_SUBMISSIONS_MAX = 30;

export type SubmitResult = { ok: true; id: number } | { ok: false; error: string };

/** 申請のフォームの選択肢。pending は、その会員が申請中のもの */
export type SubmitOption = { id: number; name: string; pending: boolean };

export type SubmitOptions = { breweries: Array<SubmitOption>; styles: Array<SubmitOption> };

const TOO_MANY_PENDING = "確認待ちの申請が多くなっています。確認が済むまで、しばらくお待ちください";

/** 選べるもの：公開のものと、その会員が申請中のもの（人が申請中のもの、却下されたものは選べない） */
function selectable(table: typeof breweries | typeof beerStyles, userId: string): SQL | undefined {
  return or(eq(table.status, "approved"), and(eq(table.status, "pending"), eq(table.submittedBy, userId)));
}

/** ビールの申請のフォームに出す、ブルワリーとスタイル。名前の順。「その他」のスタイルは最後 */
export async function listSubmitOptions(db: Db, userId: string): Promise<SubmitOptions> {
  const [breweryRows, styleRows] = await Promise.all([
    db.select({ id: breweries.id, name: breweries.name, status: breweries.status }).from(breweries).where(selectable(breweries, userId)).orderBy(asc(breweries.name)),
    db.select({ id: beerStyles.id, name: beerStyles.name, status: beerStyles.status }).from(beerStyles).where(selectable(beerStyles, userId)).orderBy(asc(beerStyles.name)),
  ]);
  const option = (row: { id: number; name: string; status: string }): SubmitOption => ({ id: row.id, name: row.name, pending: row.status === "pending" });
  return {
    breweries: breweryRows.map(option),
    styles: [...styleRows.filter((row) => row.name !== OTHER_STYLE_NAME), ...styleRows.filter((row) => row.name === OTHER_STYLE_NAME)].map(option),
  };
}

/** その会員の、確認待ちの申請が多すぎるか */
async function tooManyPending(db: Db, userId: string): Promise<boolean> {
  const pendingOf = (table: typeof beers | typeof breweries | typeof beerStyles) =>
    db
      .select({ value: count() })
      .from(table)
      .where(and(eq(table.status, "pending"), eq(table.submittedBy, userId)));
  const counts = await Promise.all([pendingOf(beers), pendingOf(breweries), pendingOf(beerStyles)]);
  const total = counts.reduce((sum, [row]) => sum + (row?.value ?? 0), 0);
  return total >= PENDING_SUBMISSIONS_MAX;
}

/** ビールを申請する。同じブルワリーに同じ名前があれば（申請中・却下のものでも）、断る */
export async function submitBeer(db: Db, userId: string, input: BeerSubmitInput): Promise<SubmitResult> {
  if (await tooManyPending(db, userId)) {
    return { ok: false, error: TOO_MANY_PENDING };
  }
  const [brewery] = await db
    .select({ id: breweries.id })
    .from(breweries)
    .where(and(eq(breweries.id, input.breweryId), selectable(breweries, userId)))
    .limit(1);
  if (!brewery) {
    return { ok: false, error: "ブルワリーを選択してください" };
  }
  let customStyleText: string | null = null;
  if (input.styleId !== null) {
    const [style] = await db
      .select({ name: beerStyles.name })
      .from(beerStyles)
      .where(and(eq(beerStyles.id, input.styleId), selectable(beerStyles, userId)))
      .limit(1);
    if (!style) {
      return { ok: false, error: "ビアスタイルを選び直してください" };
    }
    // 自分で書くスタイルの名前は、「その他」を選んだときだけ持つ
    customStyleText = style.name === OTHER_STYLE_NAME ? input.customStyleText : null;
  }
  // 同じ名前が先にあれば、入らない（表の制約。確かめてから入れる形にすると、同時に来たときにすり抜ける）
  const [row] = await db
    .insert(beers)
    .values({ name: input.name, breweryId: input.breweryId, styleId: input.styleId, customStyleText, status: "pending", submittedBy: userId })
    .onConflictDoNothing()
    .returning({ id: beers.id });
  return row ? { ok: true, id: row.id } : { ok: false, error: "このブルワリーには、同じ名前のビールが既に登録（または申請）されています" };
}

/** ブルワリーを申請する。名前だけ。ほかの欄は、確認のときに管理画面で足す */
export async function submitBrewery(db: Db, userId: string, name: string): Promise<SubmitResult> {
  if (await tooManyPending(db, userId)) {
    return { ok: false, error: TOO_MANY_PENDING };
  }
  const [row] = await db.insert(breweries).values({ name, status: "pending", submittedBy: userId }).onConflictDoNothing().returning({ id: breweries.id });
  return row ? { ok: true, id: row.id } : { ok: false, error: "同じ名前のブルワリーが既に登録（または申請）されています" };
}

/** スタイルを申請する。名前だけ。ほかのスタイルの別名になっている名前は、断る */
export async function submitStyle(db: Db, userId: string, name: string): Promise<SubmitResult> {
  if (await tooManyPending(db, userId)) {
    return { ok: false, error: TOO_MANY_PENDING };
  }
  const [otherName] = await db.select({ id: beerStyleOtherNames.id }).from(beerStyleOtherNames).where(eq(beerStyleOtherNames.name, name)).limit(1);
  if (otherName) {
    return { ok: false, error: "この名前は既に別のスタイルの別名として登録されています" };
  }
  const [row] = await db.insert(beerStyles).values({ name, status: "pending", submittedBy: userId }).onConflictDoNothing().returning({ id: beerStyles.id });
  return row ? { ok: true, id: row.id } : { ok: false, error: "同じ名前のスタイルが既に登録（または申請）されています" };
}
