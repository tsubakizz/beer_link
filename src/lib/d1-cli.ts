// scripts/ から、Cloudflare の CLI（cf）で D1 を読み書きする道具。Worker には入らない（scripts/db.ts と scripts/data.ts が使う）。
// ふだんは手元（cf dev が使う .cloudflare/state）。--staging・--production を付けると、Cloudflare 上の検証用・本番の D1 を指す。

import { spawnSync } from "node:child_process";
import { D1_IDS, type Stage } from "#/lib/cloudflare-resources.ts";
import { inlineSql, sqlBatches, type Statement } from "#/lib/sql.ts";

/** cf d1 raw --batch に 1 回で渡す JSON の上限（コマンドの引数 1 つは 128KB まで） */
const MAX_BATCH_BYTES = 90_000;

export const STAGE_NAMES = { local: "手元", staging: "検証用", production: "本番" } as const satisfies Record<Stage, string>;

/** コマンドの引数から、どの D1 を指すか（--staging・--production）を読む。rest は、それを除いた残り */
export function readStage(args: ReadonlyArray<string>): { stage: Stage; rest: Array<string> } {
  if (args.includes("--production") && args.includes("--staging")) {
    throw new Error("--staging と --production は、どちらか 1 つだけ付ける");
  }
  return {
    stage: args.includes("--production") ? "production" : args.includes("--staging") ? "staging" : "local",
    rest: args.filter((arg) => arg !== "--staging" && arg !== "--production"),
  };
}

export function databaseId(stage: Stage): string {
  const id = D1_IDS[stage];
  if (!id) {
    throw new Error(`${STAGE_NAMES[stage]}の D1 の id がない（src/lib/cloudflare-resources.ts の D1_IDS に書く）`);
  }
  return id;
}

/** 手元なら --local を付ける（付けないと Cloudflare 上の D1 を指す） */
const target = (stage: Stage): Array<string> => (stage === "local" ? ["--local"] : []);

/** npx でコマンドを動かす。showOutput が false なら、出力は画面に出さずに返す（失敗したときだけ出す） */
export function npx(npxArgs: Array<string>, { showOutput = true } = {}): string {
  const result = spawnSync("npx", npxArgs, {
    stdio: ["inherit", showOutput ? "inherit" : "pipe", "inherit"],
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.status !== 0) {
    if (!showOutput && result.stdout) {
      process.stderr.write(result.stdout);
    }
    throw new Error(`${npxArgs.slice(0, 4).join(" ")} … が失敗した（終了コード ${result.status}）`);
  }
  return showOutput ? "" : result.stdout;
}

/** migrations/ の、まだ当てていない分を当てる */
export function d1Migrate(stage: Stage): void {
  npx(["cf", "d1", "migrations", "apply", databaseId(stage), ...target(stage), "--dir", "migrations"]);
}

/** 文を、順番のまま D1 に流す */
export function d1Run(stage: Stage, statements: ReadonlyArray<Statement>): void {
  for (const batch of sqlBatches(statements.map(inlineSql), MAX_BATCH_BYTES)) {
    npx(["cf", "d1", "raw", databaseId(stage), ...target(stage), "--batch", batch], { showOutput: false });
  }
}

/** cf d1 raw の結果（JSON）から、行を取り出す。行は、列の名前 → 値。書き込みはしない文（SELECT）に使う */
export function rowsOfRawResult(output: string): Array<Record<string, unknown>> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(output);
  } catch {
    throw new Error(`cf d1 raw の結果を読めない：${output.slice(0, 300)}`);
  }
  const results: unknown = (Array.isArray(parsed) ? parsed[0] : parsed)?.results;
  // 行が、列の名前 → 値の形で返ってくる場合
  if (Array.isArray(results)) {
    return results as Array<Record<string, unknown>>;
  }
  // 列の名前の並びと、値の並びに分かれて返ってくる場合
  const { columns, rows } = (results ?? {}) as { columns?: unknown; rows?: unknown };
  if (!Array.isArray(columns) || !Array.isArray(rows)) {
    throw new Error(`cf d1 raw の結果に、行がない：${output.slice(0, 300)}`);
  }
  return rows.map((row: Array<unknown>) => Object.fromEntries(columns.map((column: string, index) => [column, row[index]])));
}

/** D1 から読む（SELECT を 1 つ） */
export function d1Query(stage: Stage, sql: string): Array<Record<string, unknown>> {
  return rowsOfRawResult(npx(["cf", "d1", "raw", databaseId(stage), ...target(stage), "--sql", sql], { showOutput: false }));
}
