// 集めたデータ（data/breweries/*.yaml を読んだもの。src/lib/data-files.ts）を、DB に入れる文を作る。
// ここは、通信もしないし、DB にもつながない。いま DB にあるものは、loadState に「SELECT を 1 つ流す関数」を渡して読む
// （scripts/data.ts は cf d1 raw で、テストは D1 で流す）。
//
// 決まり（プランの §5.3）
// - 新しいものは足す。確認済み（approved）で入れる（出典と突き合わせて確かめたものだけを、ファイルに置く）
// - すでにあるものは、空の項目だけを埋める。値が食い違う項目は上書きせず、一覧に出す（人が決める）
// - スタイルが「その他」のビールは、スタイルがまだ決まっていないものとして扱う。ファイルにスタイルが書いてあれば、それに付け替える
// - 一緒に登録するスタイル（data/styles/ の register）の名前も、ビールのスタイルに書ける
// - 消さない。何度流しても、同じ結果になる
// - 行とファイルは、取り込み用の名前（import_key）で結ぶ。まだ付いていない行は、名前がぴったり同じならつなぐ。
//   似ているだけ（かなの種類や記号の違い）なら、入れずに出す
// - スタイルの名前が登録にない、といった不備が 1 つでもあれば、何も入れない

import { eq, getTableColumns, sql, type SQL } from "drizzle-orm";
import type { BeerEntry, BreweryEntry } from "#/lib/data-files.ts";
import type { Availability, DataSource, OperatingStatus, ReviewStatus } from "#/lib/db/schema/columns.ts";
import { OTHER_STYLE_NAME } from "#/lib/db/beers.ts";
import { beers, breweries } from "#/lib/db/schema/index.ts";
import { sqlBuilder, toStatement } from "#/lib/db/statements.ts";
import { externalUrl } from "#/lib/external-url.ts";
import { AVAILABILITY_LABELS, OPERATING_STATUS_LABELS } from "#/lib/labels.ts";
import { similarityKey } from "#/lib/name-order.ts";
import type { Statement } from "#/lib/sql.ts";
import type { StyleEntry } from "#/lib/style-files.ts";

type Value = string | number | null;

type BreweryRow = {
  id: number;
  name: string;
  importKey: string | null;
  status: ReviewStatus;
  nameKana: string | null;
  nameEn: string | null;
  prefectureId: number | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  foundedYear: number | null;
  operatingStatus: OperatingStatus;
  websiteUrl: string | null;
  xUrl: string | null;
  instagramUrl: string | null;
  facebookUrl: string | null;
  officialShopUrl: string | null;
  shortDescription: string | null;
  description: string | null;
  sources: Array<DataSource>;
  verifiedOn: string | null;
};

type BeerRow = {
  id: number;
  breweryId: number;
  name: string;
  importKey: string | null;
  status: ReviewStatus;
  nameKana: string | null;
  nameEn: string | null;
  styleId: number | null;
  customStyleText: string | null;
  abv: number | null;
  ibu: number | null;
  availability: Availability | null;
  janCode: string | null;
  officialUrl: string | null;
  shortDescription: string | null;
  description: string | null;
  supplement: string | null;
  sources: Array<DataSource>;
  verifiedOn: string | null;
};

/** いま DB にあるもの（突き合わせに使う分だけ） */
export type ImportState = {
  prefectures: Array<{ id: number; name: string }>;
  styles: Array<{ id: number; name: string; status: ReviewStatus }>;
  styleOtherNames: Array<{ styleId: number; name: string }>;
  breweries: Array<BreweryRow>;
  beers: Array<BeerRow>;
};

/** いま DB にあるものを読む文。列の名前は、上の型の項目の名前に合わせてある */
const STATE_QUERIES = {
  prefectures: "SELECT id, name FROM prefectures",
  styles: "SELECT id, name, status FROM beer_styles",
  styleOtherNames: 'SELECT style_id AS "styleId", name FROM beer_style_other_names',
  breweries: `SELECT id, name, import_key AS "importKey", status, name_kana AS "nameKana", name_en AS "nameEn",
    prefecture_id AS "prefectureId", address, latitude, longitude, founded_year AS "foundedYear",
    operating_status AS "operatingStatus", website_url AS "websiteUrl", x_url AS "xUrl", instagram_url AS "instagramUrl",
    facebook_url AS "facebookUrl", official_shop_url AS "officialShopUrl", short_description AS "shortDescription",
    description, sources, verified_on AS "verifiedOn" FROM breweries`,
  beers: `SELECT id, brewery_id AS "breweryId", name, import_key AS "importKey", status, name_kana AS "nameKana", name_en AS "nameEn",
    style_id AS "styleId", custom_style_text AS "customStyleText", abv, ibu, availability, jan_code AS "janCode",
    official_url AS "officialUrl", short_description AS "shortDescription", description, supplement, sources,
    verified_on AS "verifiedOn" FROM beers`,
} as const;

type Rows = ReadonlyArray<Record<string, unknown>>;

function parseSources(value: unknown): Array<DataSource> {
  if (typeof value !== "string" || value === "") {
    return [];
  }
  const parsed: unknown = JSON.parse(value);
  return Array.isArray(parsed) ? (parsed as Array<DataSource>) : [];
}

/**
 * いま DB にあるものを読む。read は、SELECT を 1 つ流して、行（列の名前 → 値）を返すもの。
 * 出典は、JSON の文字から戻す
 */
export async function loadState(read: (sql: string) => Rows | Promise<Rows>): Promise<ImportState> {
  const withSources = <Row>(rows: Rows): Array<Row> => rows.map((row) => ({ ...row, sources: parseSources(row.sources) }) as Row);
  return {
    prefectures: (await read(STATE_QUERIES.prefectures)) as ImportState["prefectures"],
    styles: (await read(STATE_QUERIES.styles)) as ImportState["styles"],
    styleOtherNames: (await read(STATE_QUERIES.styleOtherNames)) as ImportState["styleOtherNames"],
    breweries: withSources<BreweryRow>(await read(STATE_QUERIES.breweries)),
    beers: withSources<BeerRow>(await read(STATE_QUERIES.beers)),
  };
}

export type ImportPlan = {
  /** 流す文。errors があれば、空 */
  statements: Array<Statement>;
  /** 取り込めない不備（スタイルの名前が登録にない、など）。1 つでもあれば、何も入れない */
  errors: Array<string>;
  /** 人が見て決めること（値の食い違い、似た名前）。その分は入れていない */
  conflicts: Array<string>;
  /** すること（新しく足す、空の項目を埋める） */
  changes: Array<string>;
  counts: { newBreweries: number; newBeers: number; updatedBreweries: number; updatedBeers: number; unchanged: number };
};

/** 1 つの項目の、いまの値（DB）と、入れたい値（ファイル） */
type Field = {
  /** 表の定義の、項目の名前（nameKana など） */
  key: string;
  /** 人に見せる名前。英字で始まるものは、頭に空白を入れておく（「… の IBU」と読めるように） */
  label: string;
  current: Value;
  wanted: Value;
  kind?: "url";
  /** 食い違いを出すときの、値の見せ方（番号を名前にする、など） */
  show?: (value: Value) => string;
  /** 空と同じに扱う値（スタイルの「その他」） */
  blank?: Value;
  /** 入れる値が、流すときに決まるもの（一緒に登録するスタイルの番号） */
  expression?: SQL;
};

const isEmpty = (value: Value): boolean => value === null || value === "";

const isBlank = ({ current, blank }: Field): boolean => blank !== undefined && current === blank;

function same({ current, wanted, kind }: Field): boolean {
  // URL は、書き方の違い（末尾の / など）を、違いに数えない
  return kind === "url" ? externalUrl(String(current)) === externalUrl(String(wanted)) : current === wanted;
}

function shown(value: Value): string {
  const text = String(value).replace(/\s+/g, " ");
  return text.length > 40 ? `${text.slice(0, 40)}…` : text;
}

/** ファイルに書いてある項目を、埋めるもの（DB が空）と、食い違っているものに分ける。同じ値のものは、どちらにも入らない */
function compare(fields: ReadonlyArray<Field>): { fills: Array<Field>; clashes: Array<Field> } {
  const written = fields.filter((field) => field.wanted !== null);
  return {
    fills: written.filter((field) => isEmpty(field.current) || (isBlank(field) && !same(field))),
    clashes: written.filter((field) => !isEmpty(field.current) && !isBlank(field) && !same(field)),
  };
}

function clashText(owner: string, { label, current, wanted, show = shown }: Field): string {
  return `${owner} の${label}：DB は「${show(current)}」、ファイルは「${show(wanted)}」（上書きしていない）`;
}

/** 申請中・却下の行につながったとき。状態は変えない（公開するかどうかは、管理画面で決める） */
function notPublished(owner: string): string {
  return `${owner}：DB では確認済みになっていない（公開のページに出ない）。出すなら、管理画面で確認済みにする`;
}

/**
 * 空の項目を埋める SET。SQL の側でも「空のときだけ」に絞る（読んでから流すまでの間に、管理画面で入れられた値を消さない）
 */
function fillSet(table: typeof breweries | typeof beers, fills: ReadonlyArray<Field>): Record<string, SQL> {
  const columns: Record<string, unknown> = getTableColumns(table);
  return Object.fromEntries(
    fills.map((field) => {
      const column = sql`${columns[field.key]}`;
      const current = isBlank(field) ? sql`NULLIF(${column}, ${field.blank})` : sql`NULLIF(${column}, '')`;
      return [field.key, sql`COALESCE(${current}, ${field.expression ?? field.wanted})`];
    }),
  );
}

/** 出典を合わせる。いまあるものは残し、同じ URL はファイルのものにして、ないものを後ろに足す */
export function mergeSources(current: ReadonlyArray<DataSource>, wanted: ReadonlyArray<DataSource>): Array<DataSource> {
  const tidy = ({ url, fetched, note }: DataSource): DataSource => ({ url, fetched, ...(note ? { note } : {}) });
  const byUrl = new Map(wanted.map((source) => [source.url, source]));
  return [...current.map((source) => byUrl.get(source.url) ?? source), ...wanted.filter((source) => !current.some((other) => other.url === source.url))].map(tidy);
}

/** 出典と、確かめた日の SET（変わるときだけ）。何を変えるかを notes に足す */
function provenanceSet(row: { sources: Array<DataSource>; verifiedOn: string | null }, entry: { sources: Array<DataSource>; verifiedOn: string }, notes: Array<string>) {
  const set: { sources?: Array<DataSource>; verifiedOn?: string } = {};
  const merged = mergeSources(row.sources, entry.sources);
  if (JSON.stringify(merged) !== JSON.stringify(row.sources)) {
    set.sources = merged;
    notes.push("出典");
  }
  if (entry.verifiedOn > (row.verifiedOn ?? "")) {
    set.verifiedOn = entry.verifiedOn;
    notes.push("確かめた日");
  }
  return set;
}

/** 名前で行を探すための索引 */
function nameIndex<Row extends { name: string }>(rows: ReadonlyArray<Row>) {
  const exact = new Map(rows.map((row) => [row.name, row]));
  const similar = new Map<string, Row>();
  for (const row of rows) {
    similar.set(similarityKey(row.name), row);
  }
  return { exact, similar: (name: string) => similar.get(similarityKey(name)) };
}

type Match<Row> = { kind: "found"; row: Row; link: boolean } | { kind: "new" } | { kind: "skip"; reason: string };

/**
 * ファイルの 1 件に当たる行を探す。取り込み用の名前で見つかれば、それ。なければ、名前がぴったり同じで、まだ取り込み用の名前の
 * 付いていない行につなぐ（link）。似た名前の行があるときと、同じ名前の行が別の取り込み用の名前を持っているときは、入れない
 */
function match<Row extends { name: string; importKey: string | null }>(
  importKey: string,
  name: string,
  byKey: ReadonlyMap<string, Row>,
  byName: ReturnType<typeof nameIndex<Row>>,
  what: string,
): Match<Row> {
  const keyed = byKey.get(importKey);
  if (keyed) {
    return { kind: "found", row: keyed, link: false };
  }
  const named = byName.exact.get(name);
  if (named) {
    return named.importKey === null
      ? { kind: "found", row: named, link: true }
      : { kind: "skip", reason: `同じ名前の${what}が、別の取り込み用の名前（${named.importKey}）で DB に入っている。入れていない` };
  }
  const similar = byName.similar(name);
  if (similar) {
    return {
      kind: "skip",
      reason: `似た名前の${what}が DB にある（DB は「${similar.name}」）。同じものなら、ファイルの name を DB と同じに書く。入れていない`,
    };
  }
  return { kind: "new" };
}

/**
 * 取り込みの計画を立てる。entries は、確かめを通ったファイル（parseBreweryFile の entry）、state は、いま DB にあるもの。
 * styles は、一緒に取り込むスタイルの解説（登録にないもののうち、register のあるものを、ビールのスタイルに使える。
 * その文は planStyleImport が作るので、こちらの文より先に流す）
 */
export function planImport(entries: ReadonlyArray<BreweryEntry>, state: ImportState, styles: ReadonlyArray<StyleEntry> = []): ImportPlan {
  const statements: Array<Statement> = [];
  const errors: Array<string> = [];
  const conflicts: Array<string> = [];
  const changes: Array<string> = [];
  const counts = { newBreweries: 0, newBeers: 0, updatedBreweries: 0, updatedBeers: 0, unchanged: 0 };

  const prefectureIds = new Map(state.prefectures.map((row) => [row.name, row.id]));
  const prefectureNames = new Map(state.prefectures.map((row) => [row.id, row.name]));
  // スタイルは、確認済みのものだけ。名前 → 別名の順に探す
  const approvedStyles = state.styles.filter((style) => style.status === "approved");
  const approvedStyleIds = new Set(approvedStyles.map((style) => style.id));
  const styleIds = new Map([
    ...state.styleOtherNames.filter((row) => approvedStyleIds.has(row.styleId)).map((row) => [row.name, row.styleId] as const),
    ...approvedStyles.map((style) => [style.name, style.id] as const),
  ]);
  const styleNames = new Map(state.styles.map((style) => [style.id, style.name]));
  const otherStyleId = state.styles.find((style) => style.name === OTHER_STYLE_NAME)?.id;
  /** 一緒に登録するスタイル。名前か別名 → 名前（番号は、まだ決まっていない） */
  const newStyles = new Map(
    styles
      .filter((style) => !state.styles.some((row) => row.name === style.name))
      .flatMap(({ name, registration }) => (registration ? [name, ...registration.otherNames].map((written) => [written, name] as const) : [])),
  );

  const breweryByKey = new Map(state.breweries.flatMap((row) => (row.importKey === null ? [] : [[row.importKey, row] as const])));
  const breweryByName = nameIndex(state.breweries);
  const beerByKey = new Map(state.beers.flatMap((row) => (row.importKey === null ? [] : [[row.importKey, row] as const])));

  function planBeer(entry: BreweryEntry, beer: BeerEntry, brewery: BreweryRow | null): void {
    const owner = `${entry.name} / ${beer.name}`;
    const importKey = `${entry.key}/${beer.key}`;
    let styleId: number | null = null;
    /** 一緒に登録するスタイルの名前（登録してあるスタイルなら null） */
    let newStyle: string | null = null;
    if (beer.style !== null) {
      styleId = styleIds.get(beer.style) ?? null;
      newStyle = styleId === null ? (newStyles.get(beer.style) ?? null) : null;
      if (styleId === null && newStyle === null) {
        errors.push(
          `${entry.key}.yaml の「${beer.name}」：スタイル「${beer.style}」が、登録（確認済みのスタイルと別名）にない。登録にある名前で書くか、スタイルを足す（data/styles/ の register）`,
        );
        return;
      }
    }
    const newStyleId = newStyle === null ? undefined : sql<number>`(SELECT id FROM beer_styles WHERE name = ${newStyle})`;
    const values = {
      name: beer.name,
      nameKana: beer.nameKana,
      nameEn: beer.nameEn,
      styleId,
      customStyleText: beer.customStyleText,
      abv: beer.abv,
      ibu: beer.ibu,
      availability: beer.availability,
      janCode: beer.janCode,
      officialUrl: beer.officialUrl,
      shortDescription: beer.shortDescription,
      description: beer.description,
      supplement: beer.supplement,
    };

    // 新しいブルワリーのビールは、突き合わせる相手がない
    const siblings = brewery === null ? [] : state.beers.filter((row) => row.breweryId === brewery.id);
    const found = match(importKey, beer.name, beerByKey, nameIndex(siblings), "ビール");
    if (found.kind === "skip") {
      conflicts.push(`${owner}：${found.reason}`);
      return;
    }
    if (found.kind === "new") {
      // 新しいブルワリーは、まだ番号が決まっていないので、取り込み用の名前で指す（同じまとまりの中で、先に入る）
      const breweryId = brewery === null ? sql<number>`(SELECT id FROM breweries WHERE import_key = ${entry.key})` : brewery.id;
      statements.push(
        toStatement(
          sqlBuilder.insert(beers).values({ ...values, styleId: newStyleId ?? styleId, breweryId, status: "approved", importKey, sources: beer.sources, verifiedOn: beer.verifiedOn }),
        ),
      );
      changes.push(`新しいビール：${owner}`);
      counts.newBeers += 1;
      return;
    }

    const { row, link } = found;
    if (brewery === null || row.breweryId !== brewery.id) {
      conflicts.push(`${owner}：取り込み用の名前（${importKey}）が、別のブルワリーのビール（${row.name}）に付いている。入れていない`);
      return;
    }
    const fields: Array<Field> = [
      { key: "nameKana", label: "読み", current: row.nameKana, wanted: values.nameKana },
      { key: "nameEn", label: "英語の名前", current: row.nameEn, wanted: values.nameEn },
      {
        key: "styleId",
        label: "スタイル",
        current: row.styleId,
        wanted: newStyle ?? styleId,
        show: (id) => styleNames.get(Number(id)) ?? String(id),
        blank: otherStyleId,
        expression: newStyleId,
      },
      { key: "customStyleText", label: "スタイル（登録にないもの）", current: row.customStyleText, wanted: values.customStyleText },
      { key: "abv", label: "度数", current: row.abv, wanted: values.abv },
      { key: "ibu", label: " IBU", current: row.ibu, wanted: values.ibu },
      {
        key: "availability",
        label: "提供の別",
        current: row.availability,
        wanted: values.availability,
        show: (value) => AVAILABILITY_LABELS[value as Availability],
      },
      { key: "janCode", label: " JAN コード", current: row.janCode, wanted: values.janCode },
      { key: "officialUrl", label: "公式のページ", current: row.officialUrl, wanted: values.officialUrl, kind: "url" },
      { key: "shortDescription", label: "短い紹介文", current: row.shortDescription, wanted: values.shortDescription },
      { key: "description", label: "紹介文", current: row.description, wanted: values.description },
      { key: "supplement", label: "補足情報", current: row.supplement, wanted: values.supplement },
    ];
    const { fills, clashes } = compare(fields);
    if (row.name !== beer.name) {
      conflicts.push(clashText(owner, { key: "name", label: "名前", current: row.name, wanted: beer.name }));
    }
    conflicts.push(...clashes.map((field) => clashText(owner, field)));
    if (row.status !== "approved") {
      conflicts.push(notPublished(owner));
    }

    const notes = fills.map((field) => field.label.trim());
    // 「その他」から付け替えるときは、「その他」のときの呼び名も外す（ページにも管理画面にも、「その他」のときしか出ない）
    const decided = row.styleId !== null && row.styleId === otherStyleId && fills.some((field) => field.key === "styleId");
    const clear = decided ? { customStyleText: sql`CASE WHEN ${beers.styleId} = ${otherStyleId} THEN NULL ELSE ${beers.customStyleText} END` } : {};
    const set = { ...fillSet(beers, fills), ...clear, ...(link ? { importKey } : {}), ...provenanceSet(row, beer, notes) };
    if (Object.keys(set).length === 0) {
      counts.unchanged += 1;
      return;
    }
    statements.push(toStatement(sqlBuilder.update(beers).set(set).where(eq(beers.id, row.id))));
    changes.push(`${owner}：${[...(link ? ["ファイルとつなぐ"] : []), ...(notes.length > 0 ? [`入れる（${notes.join("、")}）`] : [])].join("。")}`);
    counts.updatedBeers += 1;
  }

  for (const entry of [...entries].sort((a, b) => (a.key < b.key ? -1 : 1))) {
    let prefectureId: number | null = null;
    if (entry.prefecture !== null) {
      prefectureId = prefectureIds.get(entry.prefecture) ?? null;
      if (prefectureId === null) {
        errors.push(`${entry.key}.yaml：都道府県「${entry.prefecture}」が DB にない（マスターデータを入れる：dip db seed）`);
        continue;
      }
    }
    const values = {
      name: entry.name,
      nameKana: entry.nameKana,
      nameEn: entry.nameEn,
      prefectureId,
      address: entry.address,
      latitude: entry.latitude,
      longitude: entry.longitude,
      foundedYear: entry.foundedYear,
      websiteUrl: entry.websiteUrl,
      xUrl: entry.xUrl,
      instagramUrl: entry.instagramUrl,
      facebookUrl: entry.facebookUrl,
      officialShopUrl: entry.officialShopUrl,
      shortDescription: entry.shortDescription,
      description: entry.description,
    };

    const found = match(entry.key, entry.name, breweryByKey, breweryByName, "ブルワリー");
    if (found.kind === "skip") {
      conflicts.push(`${entry.name}（${entry.key}.yaml）：${found.reason}（ビール ${entry.beers.length} 件も）`);
      continue;
    }
    if (found.kind === "new") {
      statements.push(
        toStatement(
          sqlBuilder.insert(breweries).values({
            ...values,
            operatingStatus: entry.operatingStatus,
            status: "approved",
            importKey: entry.key,
            sources: entry.sources,
            verifiedOn: entry.verifiedOn,
          }),
        ),
      );
      changes.push(`新しいブルワリー：${entry.name}（${entry.key}.yaml）`);
      counts.newBreweries += 1;
      for (const beer of entry.beers) {
        planBeer(entry, beer, null);
      }
      continue;
    }

    const { row, link } = found;
    const fields: Array<Field> = [
      { key: "nameKana", label: "読み", current: row.nameKana, wanted: values.nameKana },
      { key: "nameEn", label: "英語の名前", current: row.nameEn, wanted: values.nameEn },
      {
        key: "prefectureId",
        label: "都道府県",
        current: row.prefectureId,
        wanted: values.prefectureId,
        show: (id) => prefectureNames.get(Number(id)) ?? String(id),
      },
      { key: "address", label: "住所", current: row.address, wanted: values.address },
      { key: "latitude", label: "緯度", current: row.latitude, wanted: values.latitude },
      { key: "longitude", label: "経度", current: row.longitude, wanted: values.longitude },
      { key: "foundedYear", label: "創業の年", current: row.foundedYear, wanted: values.foundedYear },
      { key: "websiteUrl", label: " Web サイト", current: row.websiteUrl, wanted: values.websiteUrl, kind: "url" },
      { key: "xUrl", label: " X", current: row.xUrl, wanted: values.xUrl, kind: "url" },
      { key: "instagramUrl", label: " Instagram", current: row.instagramUrl, wanted: values.instagramUrl, kind: "url" },
      { key: "facebookUrl", label: " Facebook", current: row.facebookUrl, wanted: values.facebookUrl, kind: "url" },
      { key: "officialShopUrl", label: "公式ショップ", current: row.officialShopUrl, wanted: values.officialShopUrl, kind: "url" },
      { key: "shortDescription", label: "短い紹介文", current: row.shortDescription, wanted: values.shortDescription },
      { key: "description", label: "紹介文", current: row.description, wanted: values.description },
    ];
    const { fills, clashes } = compare(fields);
    if (row.name !== entry.name) {
      conflicts.push(clashText(entry.name, { key: "name", label: "名前", current: row.name, wanted: entry.name }));
    }
    conflicts.push(...clashes.map((field) => clashText(entry.name, field)));
    if (row.status !== "approved") {
      conflicts.push(notPublished(entry.name));
    }

    const notes = fills.map((field) => field.label.trim());
    // 営業の状態は、「営業中」が、何も分かっていないときの値でもある。閉業にするのは通す。閉業を営業中に戻すのは、人が決める
    let close = {};
    if (entry.operatingStatus !== row.operatingStatus) {
      if (entry.operatingStatus === "closed") {
        close = { operatingStatus: "closed" as const };
        notes.push("営業の状態（閉業）");
      } else {
        conflicts.push(
          clashText(entry.name, {
            key: "operatingStatus",
            label: "営業の状態",
            current: OPERATING_STATUS_LABELS[row.operatingStatus],
            wanted: OPERATING_STATUS_LABELS[entry.operatingStatus],
          }),
        );
      }
    }
    const set = { ...fillSet(breweries, fills), ...close, ...(link ? { importKey: entry.key } : {}), ...provenanceSet(row, entry, notes) };
    if (Object.keys(set).length === 0) {
      counts.unchanged += 1;
    } else {
      statements.push(toStatement(sqlBuilder.update(breweries).set(set).where(eq(breweries.id, row.id))));
      changes.push(
        `${entry.name}：${[...(link ? [`ファイル（${entry.key}.yaml）とつなぐ`] : []), ...(notes.length > 0 ? [`入れる（${notes.join("、")}）`] : [])].join("。")}`,
      );
      counts.updatedBreweries += 1;
    }
    for (const beer of entry.beers) {
      planBeer(entry, beer, row);
    }
  }

  return errors.length > 0 ? { statements: [], errors, conflicts, changes: [], counts } : { statements, errors, conflicts, changes, counts };
}
