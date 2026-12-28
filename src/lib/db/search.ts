// キーワードの検索に使う条件。

import { or, sql, type SQL } from "drizzle-orm";
import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core";
import { kanaToHiragana, kanaToKatakana } from "#/lib/name-order.ts";

/**
 * 「〜を含む」の検索。英字の大文字と小文字は区別しない。% と _ は、その文字として探す。
 * LIKE は使わない：D1 は、LIKE の言葉を 50 バイトまでしか受け付けず（日本語で 16 文字）、
 * それより長いキーワードで「LIKE or GLOB pattern too complex」になって、一覧が落ちる。instr には、その制限がない
 */
export function contains(column: AnySQLiteColumn, text: string): SQL {
  return sql`instr(lower(${column}), lower(${text})) > 0`;
}

/**
 * かなの種類を問わない「〜を含む」。名前の列（スタイル・別名・ブルワリー・ビール）は、これで探す。
 * D1 は、ひらがなとカタカナを別の字として比べる。なので、探す言葉を、書かれたまま・ひらがな・カタカナの 3 通りにして当てる
 * （「ぺーるえーる」で「ペールエール」が見つかる）
 */
export function containsInAnyKana(column: AnySQLiteColumn, text: string): SQL {
  const variants = [...new Set([text, kanaToHiragana(text), kanaToKatakana(text)])];
  return sql`(${sql.join(
    variants.map((variant) => contains(column, variant)),
    sql` OR `,
  )})`;
}

/**
 * 名前で探す：名前・読み・英語での名前のどれかに含む。
 * 読みの列はひらがななので、ひらがなにしたものを当てる（「イセカド」で、読みが「いせかどやびーる」のものが見つかる）。
 * 漢字やかな交じりの名前を、かなだけで探せるのは、読みのあるものだけ
 */
export function nameContains(columns: { name: AnySQLiteColumn; nameKana: AnySQLiteColumn; nameEn: AnySQLiteColumn }, text: string): SQL | undefined {
  return or(containsInAnyKana(columns.name, text), contains(columns.nameKana, kanaToHiragana(text)), contains(columns.nameEn, text));
}
