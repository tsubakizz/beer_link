// 集めたデータ（data/breweries/*.yaml と、スタイルの解説 data/styles/*.yaml）を確かめて、D1 に取り込む。ファイルの書き方は docs/data-guide.md。
//
//   node scripts/data.ts check [--links]                               ファイルを読んで確かめる（通信しない）。--links を付けると、書いてある URL が開くかも見る
//   node scripts/data.ts undecided                                     スタイルの決まっていないビール（「その他」と、書いていないもの）を並べる
//   node scripts/data.ts import [--dry-run] [--overwrite-specs] [--staging|--production]
//                                                                      確かめてから、D1 にあるものと突き合わせて、足りないものを入れる
//
// import は、ふだんは手元の D1。--staging・--production を付けると、Cloudflare 上の検証用・本番の D1 に行う。
// 新しいものは足し、すでにあるものは空の項目だけを埋める。値が食い違う項目は上書きせずに出す。消さない。何度流しても同じ結果になる。
// --dry-run は、何をするかを出すだけ（D1 は読むが、書かない）。
// --overwrite-specs を付けると、スタイルの数値（度数・IBU・色の幅）だけは、食い違う値もファイルに合わせて書き換える。

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { d1Query, d1Run, readStage, STAGE_NAMES } from "#/lib/d1-cli.ts";
import { type BreweryEntry, checkAcrossFiles, parseBreweryFile, todayInJapan, undecidedStyles, urlsOf } from "#/lib/data-files.ts";
import { loadState, planImport } from "#/lib/db/data-import.ts";
import { loadStyleState, planStyleImport } from "#/lib/db/style-import.ts";
import { checkAcrossStyleFiles, parseStyleFile, type StyleEntry, styleUrlsOf } from "#/lib/style-files.ts";

const DIR = "data/breweries";
const STYLE_DIR = "data/styles";
const EXTENSION = ".yaml";

/** 開くかを見ないサイト。機械からの読み出しを断るので、開かなくても、リンク切れとは限らない（人が見る） */
const UNCHECKED_HOSTS = ["x.com", "twitter.com", "instagram.com", "facebook.com"];
/** 同じサイトへ続けて読みにいくときに、あける間 */
const SAME_HOST_INTERVAL_MS = 1000;
const FETCH_TIMEOUT_MS = 15_000;
/** 読みにいくときの名乗り。誰のものかが分かる名前は入れない */
const USER_AGENT = "Mozilla/5.0 (compatible; link-check)";

const {
  stage,
  rest: [command, ...options],
} = readStage(process.argv.slice(2));
const stageName = STAGE_NAMES[stage];

/** ファイルを全部読んで確かめる。不備は、その場で出す。failed は、不備のあったファイルの数（ファイルをまたぐ不備は 1 と数える） */
function readEntries(): { entries: Array<BreweryEntry>; failed: number } {
  const today = todayInJapan();
  const files = existsSync(DIR) ? readdirSync(DIR).sort() : [];
  const entries: Array<BreweryEntry> = [];
  let failed = 0;
  for (const file of files) {
    const path = `${DIR}/${file}`;
    if (!file.endsWith(EXTENSION)) {
      console.error(`${path}\n  - 拡張子は ${EXTENSION} にする`);
      failed += 1;
      continue;
    }
    const { entry, problems } = parseBreweryFile(file.slice(0, -EXTENSION.length), readFileSync(path, "utf8"), { today });
    if (entry) {
      entries.push(entry);
    } else {
      console.error(`${path}\n${problems.map((problem) => `  - ${problem}`).join("\n")}`);
      failed += 1;
    }
  }
  const across = checkAcrossFiles(entries);
  if (across.length > 0) {
    console.error(`${DIR}/\n${across.map((problem) => `  - ${problem}`).join("\n")}`);
    failed += 1;
  }
  const beers = entries.reduce((total, entry) => total + entry.beers.length, 0);
  console.log(`${DIR}：${files.length} ファイル（読めたのは、ブルワリー ${entries.length}、ビール ${beers}）`);
  return { entries, failed };
}

/** スタイルの解説のファイルを全部読んで確かめる。読み方は、上の readEntries と同じ */
function readStyleEntries(): { entries: Array<StyleEntry>; failed: number } {
  const today = todayInJapan();
  const files = existsSync(STYLE_DIR) ? readdirSync(STYLE_DIR).sort() : [];
  const entries: Array<StyleEntry> = [];
  let failed = 0;
  for (const file of files) {
    const path = `${STYLE_DIR}/${file}`;
    if (!file.endsWith(EXTENSION)) {
      console.error(`${path}\n  - 拡張子は ${EXTENSION} にする`);
      failed += 1;
      continue;
    }
    const { entry, problems } = parseStyleFile(file.slice(0, -EXTENSION.length), readFileSync(path, "utf8"), { today });
    if (entry) {
      entries.push(entry);
    } else {
      console.error(`${path}\n${problems.map((problem) => `  - ${problem}`).join("\n")}`);
      failed += 1;
    }
  }
  const across = checkAcrossStyleFiles(entries);
  if (across.length > 0) {
    console.error(`${STYLE_DIR}/\n${across.map((problem) => `  - ${problem}`).join("\n")}`);
    failed += 1;
  }
  console.log(`${STYLE_DIR}：${files.length} ファイル（読めたのは、スタイル ${entries.length}）`);
  return { entries, failed };
}

/** URL が開くか。開けば null、開かなければ、その理由 */
async function linkProblem(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { "user-agent": USER_AGENT, accept: "text/html,*/*" },
    });
    await response.body?.cancel();
    return response.ok ? null : `HTTP ${response.status}`;
  } catch (error) {
    const cause = error instanceof Error && error.cause instanceof Error ? `（${error.cause.message}）` : "";
    return `${error instanceof Error ? error.message : String(error)}${cause}`;
  }
}

/** 書いてある URL が開くかを見る。開かなかった数を返す */
async function checkLinks(entries: ReadonlyArray<BreweryEntry>, styles: ReadonlyArray<StyleEntry>): Promise<number> {
  const urls = [...new Set([...entries.flatMap(urlsOf), ...styles.flatMap(styleUrlsOf)])];
  const lastFetched = new Map<string, number>();
  let failed = 0;
  let unchecked = 0;
  for (const url of urls) {
    const host = new URL(url).hostname.replace(/^www\./, "");
    if (UNCHECKED_HOSTS.includes(host)) {
      unchecked += 1;
      continue;
    }
    const wait = (lastFetched.get(host) ?? 0) + SAME_HOST_INTERVAL_MS - Date.now();
    if (wait > 0) {
      await sleep(wait);
    }
    const problem = await linkProblem(url);
    lastFetched.set(host, Date.now());
    if (problem !== null) {
      console.error(`  - 開かない：${url}（${problem}）`);
      failed += 1;
    }
  }
  console.log(`URL：${urls.length} 件のうち、開かなかったもの ${failed} 件、見ていないもの（SNS）${unchecked} 件`);
  return failed;
}

async function check(): Promise<void> {
  const links = options.includes("--links");
  if (stage !== "local" || options.some((option) => option !== "--links")) {
    throw new Error("使い方: node scripts/data.ts check [--links]");
  }
  const breweryFiles = readEntries();
  const styleFiles = readStyleEntries();
  const failed = breweryFiles.failed + styleFiles.failed;
  const broken = links ? await checkLinks(breweryFiles.entries, styleFiles.entries) : 0;
  if (failed > 0 || broken > 0) {
    console.error(`不備がある（ファイル ${failed} 件${links ? `、開かない URL ${broken} 件` : ""}）`);
    process.exitCode = 1;
    return;
  }
  console.log("不備なし");
}

function list(title: string, lines: ReadonlyArray<string>): void {
  if (lines.length > 0) {
    console.log(`\n${title}\n${lines.map((line) => `  - ${line}`).join("\n")}`);
  }
}

async function importData(): Promise<void> {
  const dryRun = options.includes("--dry-run");
  const overwriteSpecs = options.includes("--overwrite-specs");
  if (options.some((option) => option !== "--dry-run" && option !== "--overwrite-specs")) {
    throw new Error("使い方: node scripts/data.ts import [--dry-run] [--overwrite-specs] [--staging|--production]");
  }
  const { entries, failed } = readEntries();
  const styleFiles = readStyleEntries();
  if (failed + styleFiles.failed > 0) {
    console.error("ファイルに不備があるので、入れていない");
    process.exitCode = 1;
    return;
  }
  const state = await loadState((sql) => d1Query(stage, sql));
  const breweryPlan = planImport(entries, state, styleFiles.entries);
  const stylePlan = planStyleImport(styleFiles.entries, await loadStyleState((sql) => d1Query(stage, sql)), { overwriteSpecs });
  const errors = [...breweryPlan.errors, ...stylePlan.errors];
  if (errors.length > 0) {
    list("取り込めない不備（何も入れていない）", errors);
    process.exitCode = 1;
    return;
  }
  // スタイルが先。ビールが、一緒に登録するスタイルを、名前で引く
  const statements = [...stylePlan.statements, ...breweryPlan.statements];
  const { counts } = breweryPlan;
  list("すること", [...breweryPlan.changes, ...stylePlan.changes]);
  list("人が見て決めること（その分は、入れていない）", [...breweryPlan.conflicts, ...stylePlan.conflicts]);
  console.log(
    `\n新しいブルワリー ${counts.newBreweries}、新しいビール ${counts.newBeers}、項目を入れるブルワリー ${counts.updatedBreweries}、項目を入れるビール ${counts.updatedBeers}、変わらないもの ${counts.unchanged}`,
  );
  console.log(`新しいスタイル ${stylePlan.counts.registered}、解説を入れるスタイル ${stylePlan.counts.updated}、変わらないスタイル ${stylePlan.counts.unchanged}`);
  if (dryRun) {
    console.log(`--dry-run なので、${stageName}の D1 には入れていない（${statements.length} 件の文）`);
    return;
  }
  d1Run(stage, statements);
  console.log(`${stageName}の D1 に入れた（${statements.length} 件の文）`);
}

/** スタイルの決まっていないビールを、公式の呼び名ごとに並べる（足すスタイルを決めるため） */
function undecided(): void {
  if (stage !== "local" || options.length > 0) {
    throw new Error("使い方: node scripts/data.ts undecided");
  }
  const { entries, failed } = readEntries();
  if (failed > 0) {
    process.exitCode = 1;
  }
  const beers = undecidedStyles(entries);
  const named = beers.filter((beer) => beer.customStyleText !== null).sort((a, b) => ((a.customStyleText ?? "") < (b.customStyleText ?? "") ? -1 : 1));
  const unnamed = beers.filter((beer) => beer.customStyleText === null);
  list(`公式の呼び名が、登録にないもの（${named.length} 件）`, named.map((beer) => `${beer.customStyleText}：${beer.owner}`));
  list(`スタイルを書いていないもの（${unnamed.length} 件）`, unnamed.map((beer) => beer.owner));
}

switch (command) {
  case "check":
    await check();
    break;
  case "undecided":
    undecided();
    break;
  case "import":
    await importData();
    break;
  default:
    console.error("使い方: node scripts/data.ts check [--links] | undecided | import [--dry-run] [--overwrite-specs] [--staging|--production]");
    process.exitCode = 1;
}
