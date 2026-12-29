// スタイルの解説（data/styles/*.yaml を読んだもの。src/lib/style-files.ts）を、DB に入れる文を作る。
// ここは、通信もしないし、DB にもつながない（いま DB にあるものは、loadStyleState に「SELECT を 1 つ流す関数」を渡して読む）。
//
// 決まり
// - スタイルは足さない。登録してあるスタイル（名前がぴったり同じもの）の、解説の列（guide）を入れる
// - 解説は、ファイルが正。DB と違えば、まるごと入れ替える（管理画面では直せない列なので、上書きして失うものがない）
// - 数値（度数・IBU・色の幅）は、空の項目だけを入れる。値が食い違うものは上書きせず、一覧に出す（管理画面で直せる列なので、ブルワリーと同じ扱い）。
//   overwriteSpecs を付けたときだけ、食い違う値をファイルに合わせる（ファイルにない数値は、そのまま残す）
// - 登録にないスタイルの名前（ファイルの name、differences の style）が 1 つでもあれば、何も入れない
// - 何度流しても、同じ結果になる

import { eq } from "drizzle-orm";
import { beerStyles } from "#/lib/db/schema/index.ts";
import { sqlBuilder, toStatement } from "#/lib/db/statements.ts";
import type { Statement } from "#/lib/sql.ts";
import type { StyleEntry, StyleSpecs } from "#/lib/style-files.ts";

type StyleRow = { id: number; name: string; guide: string | null } & StyleSpecs;

export type StyleImportState = { styles: Array<StyleRow> };

const STATE_QUERY = `SELECT id, name, guide, abv_min AS "abvMin", abv_max AS "abvMax", ibu_min AS "ibuMin", ibu_max AS "ibuMax",
  srm_min AS "srmMin", srm_max AS "srmMax" FROM beer_styles`;

type Rows = ReadonlyArray<Record<string, unknown>>;

export async function loadStyleState(read: (sql: string) => Rows | Promise<Rows>): Promise<StyleImportState> {
  return { styles: (await read(STATE_QUERY)) as Array<StyleRow> };
}

export type StyleImportPlan = {
  /** 流す文。errors があれば、空 */
  statements: Array<Statement>;
  /** 取り込めない不備。1 つでもあれば、何も入れない */
  errors: Array<string>;
  /** 人が見て決めること（数値の食い違い）。その分は入れていない */
  conflicts: Array<string>;
  /** すること */
  changes: Array<string>;
  counts: { updated: number; unchanged: number };
};

const SPEC_LABELS = {
  abvMin: "度数の下",
  abvMax: "度数の上",
  ibuMin: "IBU の下",
  ibuMax: "IBU の上",
  srmMin: "色（SRM）の下",
  srmMax: "色（SRM）の上",
} as const satisfies Record<keyof StyleSpecs, string>;

/** 項目の並びをそろえて、文字にする（DB にあるものと、同じかどうかを比べるため） */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) =>
    typeof item === "object" && item !== null && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : item,
  );
}

function sameGuide(current: string | null, wanted: unknown): boolean {
  if (current === null) {
    return false;
  }
  try {
    return canonical(JSON.parse(current)) === canonical(wanted);
  } catch {
    return false;
  }
}

/** 取り込みの計画を立てる（直した日時は、Drizzle が入れる） */
export function planStyleImport(
  entries: ReadonlyArray<StyleEntry>,
  state: StyleImportState,
  { overwriteSpecs = false }: { overwriteSpecs?: boolean } = {},
): StyleImportPlan {
  const byName = new Map(state.styles.map((style) => [style.name, style]));
  const errors: Array<string> = [];
  const conflicts: Array<string> = [];
  const changes: Array<string> = [];
  const statements: Array<Statement> = [];
  const counts = { updated: 0, unchanged: 0 };

  for (const entry of entries) {
    const row = byName.get(entry.name);
    if (!row) {
      errors.push(`${entry.key}.yaml：スタイル「${entry.name}」が、登録にない（name は、登録してある名前とぴったり同じに書く）`);
      continue;
    }
    for (const difference of entry.guide.differences) {
      if (!byName.has(difference.style)) {
        errors.push(`${entry.key}.yaml：differences のスタイル「${difference.style}」が、登録にない`);
      }
    }

    const set: Record<string, unknown> = {};
    const notes: Array<string> = [];
    if (!sameGuide(row.guide, entry.guide)) {
      set.guide = entry.guide;
      notes.push(row.guide === null ? "解説を入れる" : "解説を入れ替える");
    }
    for (const key of Object.keys(SPEC_LABELS) as Array<keyof StyleSpecs>) {
      const wanted = entry.specs[key];
      const current = row[key];
      if (wanted === null || wanted === current) {
        continue;
      }
      if (current === null) {
        set[key] = wanted;
        notes.push(`${SPEC_LABELS[key]}を入れる（${wanted}）`);
      } else if (overwriteSpecs) {
        set[key] = wanted;
        notes.push(`${SPEC_LABELS[key]}を直す（${current} → ${wanted}）`);
      } else {
        conflicts.push(`${entry.name}：${SPEC_LABELS[key]}が食い違う（DB は ${current}、ファイルは ${wanted}）`);
      }
    }

    if (notes.length === 0) {
      counts.unchanged += 1;
      continue;
    }
    counts.updated += 1;
    changes.push(`${entry.name}：${notes.join("、")}`);
    statements.push(toStatement(sqlBuilder.update(beerStyles).set(set).where(eq(beerStyles.id, row.id))));
  }

  if (errors.length > 0) {
    return { statements: [], errors, conflicts: [], changes: [], counts: { updated: 0, unchanged: 0 } };
  }
  return { statements, errors, conflicts, changes, counts };
}
