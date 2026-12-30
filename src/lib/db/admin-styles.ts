// 管理画面の、ビアスタイルの読み書き。公開でないもの（申請中・却下）も扱う。
// スタイルどうしの関係（親・子・兄弟）は、旧版と同じく、管理画面からは直せない。

import { and, asc, count, desc, eq, exists, inArray, ne, or, sql } from "drizzle-orm";
import type { AdminListQuery } from "#/lib/admin.ts";
import type { StyleFormInput } from "#/lib/admin-forms.ts";
import { type DeleteResult, isForeignKeyError, isUniqueError, type SaveResult, statusCounts, type StatusCounts, type Submitter } from "#/lib/db/admin.ts";
import { OTHER_STYLE_NAME } from "#/lib/db/beers.ts";
import type { Db } from "#/lib/db/client.ts";
import { beerStyleOtherNames, beerStyles, users, type BeerStyle, type ReviewStatus } from "#/lib/db/schema/index.ts";
import { containsInAnyKana } from "#/lib/db/search.ts";
import { ITEMS_PER_PAGE } from "#/lib/pagination.ts";

const DUPLICATE = "同じ名前のスタイルが既に登録されています";

/** 「その他」は、スタイルが一覧にないビールのための入れ物。名前で探しているので、名前と状態を変えさせない・消させない */
const OTHER_STYLE_FIXED = `「${OTHER_STYLE_NAME}」は、スタイルが一覧にないビールのための入れ物なので、`;

export type AdminStyleRow = {
  id: number;
  name: string;
  status: ReviewStatus;
  description: string | null;
  createdAt: Date;
  otherNames: Array<string>;
};

export function countAdminStyles(db: Db): Promise<StatusCounts> {
  return statusCounts(db, beerStyles);
}

/** スタイルの一覧。新しい順で、1 ページ分。キーワードは、名前か別名に含むもの */
export async function listAdminStyles(db: Db, query: AdminListQuery): Promise<{ styles: Array<AdminStyleRow>; totalCount: number }> {
  const where = and(
    query.status ? eq(beerStyles.status, query.status) : undefined,
    query.q
      ? or(
          containsInAnyKana(beerStyles.name, query.q),
          exists(
            db
              .select({ one: sql`1` })
              .from(beerStyleOtherNames)
              .where(and(eq(beerStyleOtherNames.styleId, beerStyles.id), containsInAnyKana(beerStyleOtherNames.name, query.q))),
          ),
        )
      : undefined,
  );
  const [total] = await db.select({ value: count() }).from(beerStyles).where(where);
  const rows = await db
    .select({
      id: beerStyles.id,
      name: beerStyles.name,
      status: beerStyles.status,
      description: beerStyles.description,
      createdAt: beerStyles.createdAt,
    })
    .from(beerStyles)
    .where(where)
    .orderBy(desc(beerStyles.createdAt), desc(beerStyles.id))
    .limit(ITEMS_PER_PAGE)
    .offset((query.page - 1) * ITEMS_PER_PAGE);
  // 1 ページ分（ITEMS_PER_PAGE 件まで）の番号なので、並べて渡せる（D1 は、1 つの文に渡せる値が 100 個まで）
  const names =
    rows.length > 0
      ? await db
          .select({ styleId: beerStyleOtherNames.styleId, name: beerStyleOtherNames.name })
          .from(beerStyleOtherNames)
          .where(
            inArray(
              beerStyleOtherNames.styleId,
              rows.map((row) => row.id),
            ),
          )
          .orderBy(asc(beerStyleOtherNames.id))
      : [];
  const styles = rows.map((row) => ({ ...row, otherNames: names.filter((name) => name.styleId === row.id).map((name) => name.name) }));
  return { styles, totalCount: total?.value ?? 0 };
}

export type AdminStyle = { style: BeerStyle; otherNames: Array<string>; submitter: Submitter | null };

/** 編集するスタイル。別名と、申請した会員も付ける。なければ null */
export async function getAdminStyle(db: Db, id: number): Promise<AdminStyle | null> {
  const [row] = await db
    .select({ style: beerStyles, submitter: { displayName: users.displayName, email: users.email } })
    .from(beerStyles)
    .leftJoin(users, eq(beerStyles.submittedBy, users.id))
    .where(eq(beerStyles.id, id))
    .limit(1);
  if (!row) {
    return null;
  }
  const names = await db
    .select({ name: beerStyleOtherNames.name })
    .from(beerStyleOtherNames)
    .where(eq(beerStyleOtherNames.styleId, id))
    .orderBy(asc(beerStyleOtherNames.id));
  return { ...row, otherNames: names.map((name) => name.name) };
}

/**
 * 名前と別名が、ほかのスタイルの名前・別名と重ならないかを確かめる。重なれば、その理由（文言は旧版と同じ）。
 * selfId は、いま直しているスタイル（新しく作るときは null）。スタイル名どうしの重なりは、表の制約が断る
 */
async function nameConflict(db: Db, input: Pick<StyleFormInput, "name" | "otherNames">, selfId: number | null): Promise<string | null> {
  const otherStyles = selfId === null ? undefined : ne(beerStyles.id, selfId);
  const otherStylesNames = selfId === null ? undefined : ne(beerStyleOtherNames.styleId, selfId);

  const [usedAsOtherName] = await db
    .select({ id: beerStyleOtherNames.id })
    .from(beerStyleOtherNames)
    .where(and(eq(beerStyleOtherNames.name, input.name), otherStylesNames))
    .limit(1);
  if (usedAsOtherName) {
    return "この名前は既に別のスタイルの別名として登録されています";
  }
  if (input.otherNames.length === 0) {
    return null;
  }
  // 別名は OTHER_NAMES_MAX 個までなので、並べて渡せる（D1 は、1 つの文に渡せる値が 100 個まで）
  const [usedAsName] = await db
    .select({ name: beerStyles.name })
    .from(beerStyles)
    .where(and(inArray(beerStyles.name, input.otherNames), otherStyles))
    .limit(1);
  if (usedAsName) {
    return `別名「${usedAsName.name}」は既にスタイル名として登録されています`;
  }
  const [usedByOther] = await db
    .select({ name: beerStyleOtherNames.name })
    .from(beerStyleOtherNames)
    .where(and(inArray(beerStyleOtherNames.name, input.otherNames), otherStylesNames))
    .limit(1);
  if (usedByOther) {
    return `別名「${usedByOther.name}」は既に別のスタイルの別名として登録されています`;
  }
  return null;
}

/** スタイルを作る。別名も入れる */
export async function createAdminStyle(db: Db, input: StyleFormInput): Promise<SaveResult> {
  const conflict = await nameConflict(db, input, null);
  if (conflict) {
    return { ok: false, error: conflict };
  }
  const { otherNames, ...values } = input;
  const [row] = await db.insert(beerStyles).values(values).onConflictDoNothing().returning({ id: beerStyles.id });
  if (!row) {
    return { ok: false, error: DUPLICATE };
  }
  if (otherNames.length > 0) {
    await db.insert(beerStyleOtherNames).values(otherNames.map((name) => ({ styleId: row.id, name })));
  }
  return { ok: true, id: row.id };
}

/** スタイルを直す。別名は、フォームに書いたものに入れ替える */
export async function updateAdminStyle(db: Db, id: number, input: StyleFormInput): Promise<SaveResult> {
  const [current] = await db.select({ name: beerStyles.name }).from(beerStyles).where(eq(beerStyles.id, id)).limit(1);
  if (!current) {
    return { ok: false, error: "このスタイルは、もうありません" };
  }
  if (current.name === OTHER_STYLE_NAME && (input.name !== OTHER_STYLE_NAME || input.status !== "approved")) {
    return { ok: false, error: `${OTHER_STYLE_FIXED}名前と状態を変えられません` };
  }
  const conflict = await nameConflict(db, input, id);
  if (conflict) {
    return { ok: false, error: conflict };
  }
  const { otherNames, ...values } = input;
  const update = db.update(beerStyles).set(values).where(eq(beerStyles.id, id));
  const clear = db.delete(beerStyleOtherNames).where(eq(beerStyleOtherNames.styleId, id));
  try {
    // まとめて当てる（どれかが断られたら、どれも当たらない。名前だけ変わって別名が消える、ということがない）
    if (otherNames.length > 0) {
      await db.batch([update, clear, db.insert(beerStyleOtherNames).values(otherNames.map((name) => ({ styleId: id, name })))]);
    } else {
      await db.batch([update, clear]);
    }
  } catch (error) {
    if (isUniqueError(error)) {
      return { ok: false, error: DUPLICATE };
    }
    throw error;
  }
  return { ok: true, id };
}

/** 状態だけを変える（一覧の「確認」） */
export async function setStyleStatus(db: Db, id: number, status: ReviewStatus): Promise<void> {
  await db.update(beerStyles).set({ status }).where(eq(beerStyles.id, id));
}

/** スタイルを消す。別名と、スタイルどうしの関係も消える。使っているビールがあれば、断る */
export async function deleteAdminStyle(db: Db, id: number): Promise<DeleteResult> {
  const [current] = await db.select({ name: beerStyles.name }).from(beerStyles).where(eq(beerStyles.id, id)).limit(1);
  if (current?.name === OTHER_STYLE_NAME) {
    return { ok: false, error: `${OTHER_STYLE_FIXED}削除できません` };
  }
  try {
    await db.delete(beerStyles).where(eq(beerStyles.id, id));
    return { ok: true, imageKey: null };
  } catch (error) {
    if (isForeignKeyError(error)) {
      return {
        ok: false,
        error: "このスタイルを使っているビールがあるので、削除できません。公開のページから外すには、編集の画面で状態を「却下」にしてください",
      };
    }
    throw error;
  }
}
