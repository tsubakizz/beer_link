// D1 を準備する。ふだんは手元（cf dev が使う .cloudflare/state）。--staging・--production を付けると、Cloudflare 上の検証用・本番の D1 に行う。
//
//   node scripts/db.ts generate [--name <名前>]            テーブルの定義（src/lib/db/schema/）と migrations/ の差から、新しいマイグレーションを作る
//   node scripts/db.ts migrate [--staging|--production]     migrations/ の未適用の分を当てる
//   node scripts/db.ts seed [--staging|--production]        当ててから、マスターデータ（src/lib/db/master.ts）を入れる
//   node scripts/db.ts sample                               当ててから、マスターデータと、画面のテスト用の見本データ（tests/fixtures/sample-data.ts）を入れる。手元だけ
//   node scripts/db.ts import-legacy <ファイル> [--dry-run] [--staging|--production]
//                                                           旧版（Supabase）から取り出したデータを入れる（取り出し方は scripts/legacy-export.sql）
//
// テーブルの形は、定義のファイルが正。マイグレーションは手で書かず、generate で作る（作ったファイルは、当てる前に読む）。
// seed は、何度流しても同じ結果になる（なければ足し、あれば合わせる）。ほかのデータには触れない。
// import-legacy も、何度流しても同じ結果になる。取り出したデータに無い行は消さない。--dry-run は、件数と、移すときに変わる所を出すだけ。

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { D1_IDS, type Stage } from "#/lib/cloudflare-resources.ts";
import { LEGACY_TABLES, legacyImportStatements } from "#/lib/db/legacy-import.ts";
import { masterStatements } from "#/lib/db/master.ts";
import { inlineSql, sqlBatches, type Statement } from "#/lib/sql.ts";
import { sampleStatements } from "#tests/fixtures/sample-data.ts";

/** cf d1 raw --batch に 1 回で渡す JSON の上限（コマンドの引数 1 つは 128KB まで） */
const MAX_BATCH_BYTES = 90_000;

const args = process.argv.slice(2);
if (args.includes("--production") && args.includes("--staging")) {
  throw new Error("--staging と --production は、どちらか 1 つだけ付ける");
}
const stage: Stage = args.includes("--production") ? "production" : args.includes("--staging") ? "staging" : "local";
const [command, ...rest] = args.filter((arg) => arg !== "--staging" && arg !== "--production");
const STAGE_NAMES = { local: "手元", staging: "検証用", production: "本番" } as const satisfies Record<Stage, string>;
const stageName = STAGE_NAMES[stage];

/** 手元なら --local を付ける（付けないと Cloudflare 上の D1 を指す） */
const target = stage === "local" ? ["--local"] : [];

function databaseId(): string {
  const id = D1_IDS[stage];
  if (!id) {
    throw new Error(`${stageName}の D1 の id がない（src/lib/cloudflare-resources.ts の D1_IDS に書く）`);
  }
  return id;
}

/** npx でコマンドを動かす。showOutput が false なら、結果は失敗したときだけ出す */
function npx(npxArgs: Array<string>, { showOutput = true } = {}): void {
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
}

function generate(options: Array<string>): void {
  if (stage !== "local") {
    throw new Error("generate は、マイグレーションのファイルを作るだけ。--staging・--production は付けない");
  }
  npx(["drizzle-kit", "generate", ...options]);
}

function migrate(): void {
  npx(["cf", "d1", "migrations", "apply", databaseId(), ...target, "--dir", "migrations"]);
}

/** 文を、順番のまま D1 に流す */
function run(statements: Array<Statement>): void {
  for (const batch of sqlBatches(statements.map(inlineSql), MAX_BATCH_BYTES)) {
    npx(["cf", "d1", "raw", databaseId(), ...target, "--batch", batch], { showOutput: false });
  }
}

function seed(): void {
  const statements = masterStatements();
  run(statements);
  console.log(`${stageName}の D1 に、マスターデータを入れた（${statements.length} 件の文）`);
}

function sample(): void {
  if (stage !== "local") {
    throw new Error("sample は、作りもののデータを入れる。手元だけ（--staging・--production は付けない）");
  }
  migrate();
  seed();
  const statements = sampleStatements();
  run(statements);
  console.log(`${stageName}の D1 に、見本データを入れた（${statements.length} 件の文）`);
}

function importLegacy(options: Array<string>): void {
  const dryRun = options.includes("--dry-run");
  const [file, ...extra] = options.filter((option) => option !== "--dry-run");
  if (!file || extra.length > 0) {
    throw new Error("使い方: node scripts/db.ts import-legacy <ファイル> [--dry-run] [--staging|--production]");
  }
  const { statements, counts, notes } = legacyImportStatements(JSON.parse(readFileSync(file, "utf8")));
  for (const table of LEGACY_TABLES) {
    console.log(`${table.padEnd(24)} ${String(counts[table]).padStart(5)} 件`);
  }
  for (const note of notes) {
    console.log(`- ${note}`);
  }
  if (dryRun) {
    console.log(`--dry-run なので、入れていない（${statements.length} 件の文）`);
    return;
  }
  migrate();
  seed();
  run(statements);
  console.log(`${stageName}の D1 に、旧版のデータを入れた（${statements.length} 件の文）`);
}

switch (command) {
  case "generate":
    generate(rest);
    break;
  case "migrate":
    migrate();
    break;
  case "seed":
    migrate();
    seed();
    break;
  case "sample":
    sample();
    break;
  case "import-legacy":
    importLegacy(rest);
    break;
  default:
    console.error(
      "使い方: node scripts/db.ts generate [--name <名前>] | migrate [--staging|--production] | seed [--staging|--production] | sample | import-legacy <ファイル> [--dry-run] [--staging|--production]",
    );
    process.exitCode = 1;
}
