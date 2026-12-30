// SQL の文を、コマンド（cf d1 raw）に渡せる形にする。scripts/db.ts が、手元・検証用・本番の D1 にデータを入れるときに使う。

export type SqlValue = string | number | null;

/** ? の場所に params を入れて実行する文 */
export type Statement = {
  sql: string;
  params: Array<SqlValue>;
};

function sqlLiteral(value: SqlValue): string {
  if (value === null) {
    return "NULL";
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new Error(`SQL に入れられない数: ${value}`);
    }
    return String(value);
  }
  return `'${value.replace(/'/g, "''")}'`;
}

/**
 * 値を埋め込んだ SQL にする（cf d1 raw に渡すため。--batch の params は文字列しか渡せず、NULL や数を入れられない）。
 * 文字列は ' を重ねて逃がす。? の数と値の数が合わなければ止める。
 * 文の中に、値の場所ではない ? があってはいけない（Drizzle が組み立てた文には出てこない）
 */
export function inlineSql({ sql, params }: Statement): string {
  let index = 0;
  const result = sql.replace(/\?/g, () => {
    if (index >= params.length) {
      throw new Error(`値が足りない: ${sql}`);
    }
    return sqlLiteral(params[index++] ?? null);
  });
  if (index !== params.length) {
    throw new Error(`値が多すぎる: ${sql}`);
  }
  return result;
}

const encoder = new TextEncoder();

/**
 * 値を埋め込んだ SQL を、cf d1 raw --batch に渡す JSON（[{"sql": …}, …]）にする。
 * 1 つの JSON が maxBytes を超えないように分ける（コマンドの引数 1 つは 128KB まで）。順番は変えない。
 * --sql で ; でつなぐと、値の中の ; で切られるおそれがあるので、文ごとに分けて渡す
 */
export function sqlBatches(statements: Array<string>, maxBytes: number): Array<string> {
  const batches: Array<string> = [];
  let current: Array<string> = [];
  let size = 2;
  for (const statement of statements) {
    const item = JSON.stringify({ sql: statement });
    const bytes = encoder.encode(item).length + 1;
    if (bytes + 2 > maxBytes) {
      throw new Error(`1 つの文が大きすぎる（${bytes} バイト）: ${statement.slice(0, 80)}…`);
    }
    if (current.length > 0 && size + bytes > maxBytes) {
      batches.push(`[${current.join(",")}]`);
      current = [];
      size = 2;
    }
    current.push(item);
    size += bytes;
  }
  if (current.length > 0) {
    batches.push(`[${current.join(",")}]`);
  }
  return batches;
}
