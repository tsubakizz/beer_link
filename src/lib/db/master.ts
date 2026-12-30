// マスターデータ：どの環境（手元・検証用・本番・テスト）にも同じものが要るデータ。いまは都道府県だけ。
// dip db seed で入れる。何度入れても同じ結果になる（なければ足し、あれば名前を合わせる）。

import { sql } from "drizzle-orm";
import { prefectures } from "#/lib/db/schema/index.ts";
import { sqlBuilder, toStatement } from "#/lib/db/statements.ts";
import type { Statement } from "#/lib/sql.ts";

/**
 * 都道府県の名前。並びは都道府県コードの順で、id は 1 から振る。
 * 旧版も同じ並びで入れている（legacy/src/lib/db/seed.ts）。旧版のデータを移すときは、id を当てにせず、名前で突き合わせて確かめる
 */
export const PREFECTURE_NAMES = [
  "北海道", "青森県", "岩手県", "宮城県", "秋田県", "山形県", "福島県",
  "茨城県", "栃木県", "群馬県", "埼玉県", "千葉県", "東京都", "神奈川県",
  "新潟県", "富山県", "石川県", "福井県", "山梨県", "長野県", "岐阜県",
  "静岡県", "愛知県", "三重県", "滋賀県", "京都府", "大阪府", "兵庫県",
  "奈良県", "和歌山県", "鳥取県", "島根県", "岡山県", "広島県", "山口県",
  "徳島県", "香川県", "愛媛県", "高知県", "福岡県", "佐賀県", "長崎県",
  "熊本県", "大分県", "宮崎県", "鹿児島県", "沖縄県",
] as const;

/** マスターデータを入れる文。1 行ずつの文にする（D1 は、1 つの文に渡せる値が 100 個まで） */
export function masterStatements(): Array<Statement> {
  return PREFECTURE_NAMES.map((name, index) =>
    toStatement(
      sqlBuilder
        .insert(prefectures)
        .values({ id: index + 1, name })
        .onConflictDoUpdate({ target: prefectures.id, set: { name: sql`excluded.name` } }),
    ),
  );
}
