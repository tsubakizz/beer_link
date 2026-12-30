// 旧版（Supabase）から取り出したデータを、新しい表（src/lib/db/schema/）に入れる文にする。
// 取り出し方は scripts/legacy-export.sql、流し方は scripts/db.ts の import-legacy。
//
// - 番号（id）は変えない（URL に出ているため）。会員の id（UUID）もそのまま
// - 何度流しても同じ結果になる（なければ足し、あれば取り出したデータに合わせる）。取り出しに無い行は消さない
// - 日時は、秒（UNIX 時間）にする。旧版の日時は UTC で入っている
// - 画像は、URL から R2 のキーにする。ブルワリーのロゴは外す（プランの §7）
// - ブルワリーの公式サイトのうち、移転したと確かめたものは、いまの URL にする（MOVED_WEBSITES）
// - ブルワリーの住所のうち、公式サイトと違うと確かめたものは、公式のものにする（CORRECTED_ADDRESSES）
// - スタイルのうち、資料と逆だった文・空欄・別名の付け先を直す（STYLE_TEXT_FIXES・STYLE_FILLS・MOVED_STYLE_NAMES）
// - 都道府県は入れない（マスターデータ）。番号と名前が同じであることだけ確かめる
// - remember_tokens（旧版のログインの記憶）は移さない
// - beer_style_requests（スタイルの申請）も移さない。新しい側に表がない（スタイルの申請は、beer_styles に未確認で入れる）。
//   旧版でも 0 件だった。行が入っていたら、黙って捨てずに止まる

import { PREFECTURE_NAMES } from "#/lib/db/master.ts";
import {
  beerFavorites,
  beers,
  beerStyleOtherNames,
  beerStyleRelations,
  beerStyles,
  breweries,
  CONTACT_STATUSES,
  contacts,
  REVIEW_STATUSES,
  reviews,
  STYLE_SCALE_MIN,
  USER_ROLES,
  users,
} from "#/lib/db/schema/index.ts";
import { excludedColumns, sqlBuilder, toStatement } from "#/lib/db/statements.ts";
import type { Statement } from "#/lib/sql.ts";

/**
 * 取り出したデータに入っている表の名前（旧版の表の名前）。入れる順でもある（参照される側が先）。
 * prefectures は番号と名前を確かめるだけ、beer_style_requests は空であることを確かめるだけで、どちらも入れない
 */
export const LEGACY_TABLES = [
  "prefectures",
  "users",
  "beer_styles",
  "beer_style_other_names",
  "beer_style_relations",
  "breweries",
  "beers",
  "reviews",
  "beer_favorites",
  "contacts",
  "beer_style_requests",
] as const;
export type LegacyTable = (typeof LEGACY_TABLES)[number];

/** 旧版が画像を置いていた R2 の公開用のドメイン。ここから始まる URL は、キーに直す */
const LEGACY_MEDIA_HOSTS = ["r2.beer-link.com", "r2-staging.beer-link.com"];

/**
 * 移転した公式サイト（旧版に入っている URL → いまの URL）。運営者の表記で、本人のサイトだと確かめたものだけを書く。
 * 旧版の側で URL が直されていたら（ここの左と違っていたら）、旧版の値をそのまま使う
 */
export const MOVED_WEBSITES: ReadonlyMap<string, string> = new Map([
  // ヘリオス酒造沢内醸造所。2026-12-30 に、新しいサイトの販売業者の表記で確かめた
  ["https://yukichika-beer.shop-pro.jp/", "https://helios-sawauchi.jp/"],
  // 北海道乙部ブリューイング。2026-12-30 に、もとのサイトは、トップページも 404。公式の通販だけが残っている
  ["https://www.otobe-oiwake-brewing.jp/index.html", "https://otobebeer.official.ec/"],
]);

/**
 * 公式サイトと違っていた住所（旧版に入っている住所 → 公式の住所）。醸造所の住所だと確かめたものだけを書く。
 * 旧版の側で直されていたら（ここの左と違っていたら）、旧版の値をそのまま使う
 */
export const CORRECTED_ADDRESSES: ReadonlyMap<string, string> = new Map([
  // 六甲ビール。2026-12-29 に、公式サイトの会社概要（六甲ビール醸造所の住所）で確かめた
  ["神戸市北区有野町有野字堀越351-1", "兵庫県神戸市北区有野町有野164-1"],
]);

/**
 * スタイルの文のうち、資料（BJCP）と逆だった所（スタイルの名前 → 列 → 直す前と後）。文の一部だけを替える。
 * 旧版の側で直されていたら（直す前の文がなければ）、旧版の値をそのまま使う
 */
export const STYLE_TEXT_FIXES: Readonly<Record<string, Partial<Record<"short_description" | "description" | "history", ReadonlyArray<readonly [string, string]>>>>> = {
  // BJCP 2021 の 27（Kentucky Common）では、酸味はない。2026-12-30 に確かめた
  ケンタッキーコモン: {
    short_description: [["やや色が濃く酸味があったとされる。", "やや色が濃く、穏やかな味わい。"]],
    description: [["やや色が濃く、酸味があったとされる。", "やや色が濃い。"]],
    history: [
      ["上面発酵で急速醸造・消費され、しばしば乳酸菌等による軽い酸味（サワーマッシュ製法の可能性も）を持っていたと考えられている。", "上面発酵で急速醸造・消費された。"],
      ["色が濃く酸味があった点が異なる。", "色が濃い点が異なる。"],
    ],
  },
};

/** 旧版で空だったスタイルの項目に入れる値。旧版の側で埋まっていたら、旧版の値をそのまま使う。数値の幅は、使える出典がないので入れない */
export const STYLE_FILLS: Readonly<Record<string, { shortDescription: string; bitterness: number; sweetness: number; body: number; aroma: number; sourness: number }>> = {
  ウエストコーストIPA: {
    shortDescription: "ドライな後味と鋭い苦味、澄んだ見た目が持ち味のIPA。柑橘や松を思わせるホップの香りが立ち、麦芽は脇役。",
    bitterness: 4,
    sweetness: 1,
    body: 2,
    aroma: 4,
    sourness: 1,
  },
};

/** 付け先の違っていた別名（別名 → いまのスタイル・正しいスタイル）。旧版の側で移してあったら、そのまま使う */
export const MOVED_STYLE_NAMES: ReadonlyMap<string, { from: string; to: string }> = new Map([
  ["アメリカンIPA", { from: "ウエストコーストIPA", to: "IPA" }],
  ["American IPA", { from: "ウエストコーストIPA", to: "IPA" }],
]);

export type LegacyImport = {
  statements: Array<Statement>;
  /** 表ごとの行の数 */
  counts: Record<LegacyTable, number>;
  /** 移すときに変えたこと・気づいたこと（人が読む） */
  notes: Array<string>;
};

type Row = Record<string, unknown>;

class RowReader {
  private readonly table: string;
  private readonly row: Row;

  // 引数に private を付ける書き方は使わない（scripts/db.ts から、Node でそのまま読むため）
  constructor(table: string, row: Row) {
    this.table = table;
    this.row = row;
  }

  private fail(key: string, expected: string): never {
    throw new Error(`${this.table} の ${key} が ${expected} ではない: ${JSON.stringify(this.row[key])}（id=${JSON.stringify(this.row.id)}）`);
  }

  text(key: string): string | null {
    const value = this.row[key];
    if (value === null || value === undefined) {
      return null;
    }
    return typeof value === "string" ? value : this.fail(key, "文字列");
  }

  requiredText(key: string): string {
    return this.text(key) ?? this.fail(key, "空でない文字列");
  }

  /** 数。Postgres の numeric は、取り出し方によって文字列で来る */
  number(key: string): number | null {
    const value = this.row[key];
    if (value === null || value === undefined) {
      return null;
    }
    const parsed = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
    return typeof parsed === "number" && Number.isFinite(parsed) ? parsed : this.fail(key, "数");
  }

  integer(key: string): number | null {
    const value = this.number(key);
    return value === null || Number.isInteger(value) ? value : this.fail(key, "整数");
  }

  requiredInteger(key: string): number {
    return this.integer(key) ?? this.fail(key, "整数");
  }

  oneOf<const T extends string>(key: string, allowed: ReadonlyArray<T>): T {
    const value = this.requiredText(key);
    const found = allowed.find((item) => item === value);
    return found ?? this.fail(key, allowed.join("・"));
  }

  /** 日時。時差の書いていないものは UTC として読む（旧版は timestamp without time zone に UTC で入れている） */
  date(key: string): Date {
    const value = this.requiredText(key);
    const match = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2})(?:\.\d+)?(Z|[+-]\d{2}(?::?\d{2})?)?$/.exec(value);
    if (!match) {
      return this.fail(key, "日時");
    }
    const offset = match[3] === undefined || match[3] === "Z" ? "Z" : match[3].length === 3 ? `${match[3]}:00` : match[3];
    const date = new Date(`${match[1]}T${match[2]}${offset}`);
    return Number.isNaN(date.getTime()) ? this.fail(key, "日時") : date;
  }
}

function rowsOf(data: Record<string, unknown>, table: LegacyTable): Array<Row> {
  const rows = data[table];
  if (rows === null) {
    // json_agg は、行がないと null を返す
    return [];
  }
  if (!Array.isArray(rows)) {
    throw new Error(`取り出したデータに ${table} がない（scripts/legacy-export.sql で取り出したものを渡す）`);
  }
  return rows.map((row, index) => {
    if (typeof row !== "object" || row === null || Array.isArray(row)) {
      throw new Error(`${table} の ${index + 1} 行目が、行の形をしていない`);
    }
    return row as Row;
  });
}

/** 画像の URL を、R2 のキーにする。旧版の R2 のドメインでない URL は、そのまま持つ（表示のときに、そのまま使われる） */
export function legacyImageKey(url: string | null): string | null {
  if (url === null || url.trim() === "") {
    return null;
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }
  if (!LEGACY_MEDIA_HOSTS.includes(parsed.hostname)) {
    return url;
  }
  return decodeURIComponent(parsed.pathname.replace(/^\/+/, ""));
}

function checkPrefectures(rows: Array<Row>): void {
  if (rows.length !== PREFECTURE_NAMES.length) {
    throw new Error(`旧版の都道府県が ${rows.length} 件ある（${PREFECTURE_NAMES.length} 件のはず）`);
  }
  for (const row of rows) {
    const reader = new RowReader("prefectures", row);
    const id = reader.requiredInteger("id");
    const name = reader.requiredText("name");
    if (PREFECTURE_NAMES[id - 1] !== name) {
      throw new Error(`旧版の都道府県の番号が、新しい側と合わない: id=${id} は「${name}」（新しい側は「${PREFECTURE_NAMES[id - 1]}」）`);
    }
  }
}

/** scripts/legacy-export.sql の結果の列の名前 */
const EXPORT_COLUMN = "legacy_export";

/**
 * 包みを外して、表の名前 → 行の配列、の形にする。
 * Supabase の画面で結果を JSON で保存すると、[{"legacy_export": {…}}] の形になる。セルの中身だけを写すと、{…} だけになる。どちらも受ける
 */
function unwrap(data: unknown): Record<string, unknown> {
  let current = data;
  if (Array.isArray(current) && current.length === 1) {
    current = current[0];
  }
  if (typeof current === "object" && current !== null && !Array.isArray(current) && EXPORT_COLUMN in current) {
    current = (current as Record<string, unknown>)[EXPORT_COLUMN];
  }
  if (typeof current === "string") {
    // セルの中身が、JSON を文字列にしたもので保存されていることがある
    current = JSON.parse(current);
  }
  if (typeof current !== "object" || current === null || Array.isArray(current)) {
    throw new Error("取り出したデータは、表の名前 → 行の配列、の形にする（scripts/legacy-export.sql の結果）");
  }
  return current as Record<string, unknown>;
}

/** 取り出したデータ（表の名前 → 行の配列）を、新しい表に入れる文にする */
export function legacyImportStatements(data: unknown): LegacyImport {
  const source = unwrap(data);
  const rows = Object.fromEntries(LEGACY_TABLES.map((table) => [table, rowsOf(source, table)])) as Record<LegacyTable, Array<Row>>;
  const counts = Object.fromEntries(LEGACY_TABLES.map((table) => [table, rows[table].length])) as Record<LegacyTable, number>;
  const notes: Array<string> = [];
  const statements: Array<Statement> = [];

  checkPrefectures(rows.prefectures);

  const externalImages: Array<string> = [];
  const imageKey = (table: string, id: unknown, url: string | null): string | null => {
    const key = legacyImageKey(url);
    if (key !== null && /^https?:\/\//.test(key)) {
      externalImages.push(`${table} id=${String(id)}: ${key}`);
    }
    return key;
  };

  for (const row of rows.users) {
    const r = new RowReader("users", row);
    const id = r.requiredText("id");
    statements.push(
      toStatement(
        sqlBuilder
          .insert(users)
          .values({
            id,
            email: r.requiredText("email"),
            // 旧版は、会員登録のときに、メールアドレスを確かめている。false のままだと、同じメールアドレスの Google で入っても、この会員につながらない
            emailVerified: true,
            displayName: r.text("display_name"),
            bio: r.text("bio"),
            profileImageKey: imageKey("users", id, r.text("profile_image_url")),
            role: r.oneOf("role", USER_ROLES),
            createdAt: r.date("created_at"),
            updatedAt: r.date("updated_at"),
          })
          .onConflictDoUpdate({ target: users.id, set: excludedColumns(users) }),
      ),
    );
  }

  // スタイルの味は 0〜5。旧版には、制約がなくて入った負の数がある。0（ない）にして、知らせる
  const clampedFlavors: Array<string> = [];
  const styleFlavor = (r: RowReader, name: string, key: string): number | null => {
    const value = r.integer(key);
    if (value !== null && value < STYLE_SCALE_MIN) {
      clampedFlavors.push(`${name} の ${key}（${value} → ${STYLE_SCALE_MIN}）`);
      return STYLE_SCALE_MIN;
    }
    return value;
  };

  const fixedStyles = new Set<string>();
  const styleText = (r: RowReader, name: string, key: "short_description" | "description" | "history"): string | null => {
    let text = r.text(key);
    for (const [before, after] of STYLE_TEXT_FIXES[name]?.[key] ?? []) {
      if (text?.includes(before)) {
        text = text.replace(before, after);
        fixedStyles.add(name);
      }
    }
    return text;
  };
  /** 旧版の値。空なら、STYLE_FILLS の値 */
  const filled = <T>(name: string, value: T | null, fill: T | undefined): T | null => {
    if (value !== null || fill === undefined) {
      return value;
    }
    fixedStyles.add(name);
    return fill;
  };

  const styleIds = new Map<string, number>();
  for (const row of rows.beer_styles) {
    const r = new RowReader("beer_styles", row);
    const styleName = r.requiredText("name");
    const fills = STYLE_FILLS[styleName];
    styleIds.set(styleName, r.requiredInteger("id"));
    statements.push(
      toStatement(
        sqlBuilder
          .insert(beerStyles)
          .values({
            id: r.requiredInteger("id"),
            name: styleName,
            shortDescription: filled(styleName, styleText(r, styleName, "short_description"), fills?.shortDescription),
            description: styleText(r, styleName, "description"),
            bitterness: filled(styleName, styleFlavor(r, styleName, "bitterness"), fills?.bitterness),
            sweetness: filled(styleName, styleFlavor(r, styleName, "sweetness"), fills?.sweetness),
            body: filled(styleName, styleFlavor(r, styleName, "body"), fills?.body),
            aroma: filled(styleName, styleFlavor(r, styleName, "aroma"), fills?.aroma),
            sourness: filled(styleName, styleFlavor(r, styleName, "sourness"), fills?.sourness),
            history: styleText(r, styleName, "history"),
            origin: r.text("origin"),
            abvMin: r.number("abv_min"),
            abvMax: r.number("abv_max"),
            ibuMin: r.integer("ibu_min"),
            ibuMax: r.integer("ibu_max"),
            srmMin: r.integer("srm_min"),
            srmMax: r.integer("srm_max"),
            servingTempMin: r.integer("serving_temp_min"),
            servingTempMax: r.integer("serving_temp_max"),
            status: r.oneOf("status", REVIEW_STATUSES),
            createdAt: r.date("created_at"),
            updatedAt: r.date("updated_at"),
          })
          .onConflictDoUpdate({ target: beerStyles.id, set: excludedColumns(beerStyles) }),
      ),
    );
  }

  const movedStyleNames: Array<string> = [];
  for (const row of rows.beer_style_other_names) {
    const r = new RowReader("beer_style_other_names", row);
    const otherName = r.requiredText("name");
    let styleId = r.requiredInteger("style_id");
    const move = MOVED_STYLE_NAMES.get(otherName);
    const movedTo = move && styleIds.get(move.from) === styleId ? styleIds.get(move.to) : undefined;
    if (move && movedTo !== undefined) {
      styleId = movedTo;
      movedStyleNames.push(`${otherName}（${move.from} → ${move.to}）`);
    }
    statements.push(
      toStatement(
        sqlBuilder
          .insert(beerStyleOtherNames)
          .values({
            id: r.requiredInteger("id"),
            styleId,
            name: otherName,
            createdAt: r.date("created_at"),
          })
          .onConflictDoUpdate({ target: beerStyleOtherNames.id, set: excludedColumns(beerStyleOtherNames) }),
      ),
    );
  }

  for (const row of rows.beer_style_relations) {
    const r = new RowReader("beer_style_relations", row);
    statements.push(
      toStatement(
        sqlBuilder
          .insert(beerStyleRelations)
          .values({
            id: r.requiredInteger("id"),
            styleId: r.requiredInteger("style_id"),
            relatedStyleId: r.requiredInteger("related_style_id"),
            relationType: r.requiredInteger("relation_type"),
            createdAt: r.date("created_at"),
          })
          .onConflictDoUpdate({ target: beerStyleRelations.id, set: excludedColumns(beerStyleRelations) }),
      ),
    );
  }

  const removedLogos: Array<string> = [];
  const movedWebsites: Array<string> = [];
  const correctedAddresses: Array<string> = [];
  for (const row of rows.breweries) {
    const r = new RowReader("breweries", row);
    const name = r.requiredText("name");
    if (r.text("image_url")) {
      removedLogos.push(name);
    }
    const website = r.text("website_url");
    const movedTo = website === null ? undefined : MOVED_WEBSITES.get(website);
    if (movedTo !== undefined) {
      movedWebsites.push(`${name}（${website} → ${movedTo}）`);
    }
    const address = r.text("address");
    const correctedAddress = address === null ? undefined : CORRECTED_ADDRESSES.get(address);
    if (correctedAddress !== undefined) {
      correctedAddresses.push(`${name}（${address} → ${correctedAddress}）`);
    }
    statements.push(
      toStatement(
        sqlBuilder
          .insert(breweries)
          .values({
            id: r.requiredInteger("id"),
            name,
            shortDescription: r.text("short_description"),
            description: r.text("description"),
            prefectureId: r.integer("prefecture_id"),
            address: correctedAddress ?? address,
            websiteUrl: movedTo ?? website,
            imageKey: null,
            officialShopUrl: null,
            amazonUrl: r.text("amazon_url"),
            rakutenUrl: r.text("rakuten_url"),
            otherShopUrl: r.text("other_shop_url"),
            status: r.oneOf("status", REVIEW_STATUSES),
            createdAt: r.date("created_at"),
            updatedAt: r.date("updated_at"),
          })
          .onConflictDoUpdate({ target: breweries.id, set: excludedColumns(breweries) }),
      ),
    );
  }

  for (const row of rows.beers) {
    const r = new RowReader("beers", row);
    const id = r.requiredInteger("id");
    statements.push(
      toStatement(
        sqlBuilder
          .insert(beers)
          .values({
            id,
            name: r.requiredText("name"),
            shortDescription: r.text("short_description"),
            description: r.text("description"),
            breweryId: r.requiredInteger("brewery_id"),
            styleId: r.integer("style_id"),
            customStyleText: r.text("custom_style_text"),
            abv: r.number("abv"),
            ibu: r.integer("ibu"),
            imageKey: imageKey("beers", id, r.text("image_url")),
            amazonUrl: r.text("amazon_url"),
            rakutenUrl: r.text("rakuten_url"),
            officialUrl: r.text("official_url"),
            otherShopUrl: r.text("other_shop_url"),
            status: r.oneOf("status", REVIEW_STATUSES),
            submittedBy: r.text("submitted_by"),
            createdAt: r.date("created_at"),
            updatedAt: r.date("updated_at"),
          })
          .onConflictDoUpdate({ target: beers.id, set: excludedColumns(beers) }),
      ),
    );
  }

  for (const row of rows.reviews) {
    const r = new RowReader("reviews", row);
    const id = r.requiredInteger("id");
    statements.push(
      toStatement(
        sqlBuilder
          .insert(reviews)
          .values({
            id,
            userId: r.requiredText("user_id"),
            beerId: r.requiredInteger("beer_id"),
            rating: r.requiredInteger("rating"),
            bitterness: r.integer("bitterness"),
            sweetness: r.integer("sweetness"),
            body: r.integer("body"),
            aroma: r.integer("aroma"),
            sourness: r.integer("sourness"),
            comment: r.text("comment"),
            imageKey: imageKey("reviews", id, r.text("image_url")),
            createdAt: r.date("created_at"),
            updatedAt: r.date("updated_at"),
          })
          .onConflictDoUpdate({ target: reviews.id, set: excludedColumns(reviews) }),
      ),
    );
  }

  for (const row of rows.beer_favorites) {
    const r = new RowReader("beer_favorites", row);
    statements.push(
      toStatement(
        sqlBuilder
          .insert(beerFavorites)
          .values({
            id: r.requiredInteger("id"),
            userId: r.requiredText("user_id"),
            beerId: r.requiredInteger("beer_id"),
            createdAt: r.date("created_at"),
          })
          .onConflictDoUpdate({ target: beerFavorites.id, set: excludedColumns(beerFavorites) }),
      ),
    );
  }

  for (const row of rows.contacts) {
    const r = new RowReader("contacts", row);
    statements.push(
      toStatement(
        sqlBuilder
          .insert(contacts)
          .values({
            id: r.requiredInteger("id"),
            name: r.requiredText("name"),
            email: r.requiredText("email"),
            subject: r.requiredText("subject"),
            message: r.requiredText("message"),
            status: r.oneOf("status", CONTACT_STATUSES),
            submittedBy: r.text("submitted_by"),
            adminNote: r.text("admin_note"),
            createdAt: r.date("created_at"),
            updatedAt: r.date("updated_at"),
          })
          .onConflictDoUpdate({ target: contacts.id, set: excludedColumns(contacts) }),
      ),
    );
  }

  // スタイルの申請は、入れる先の表がない。旧版でも、申請のフォームからは入らなかった（管理画面の、メニューにない画面でだけ扱っていた）
  if (rows.beer_style_requests.length > 0) {
    throw new Error(
      `旧版の beer_style_requests に ${rows.beer_style_requests.length} 件ある。新しい側には、この表がない（スタイルの申請は、beer_styles に未確認で入れる形にした）。` +
        "中身を見て、要るものは管理画面のスタイル管理から足し、取り出したデータの beer_style_requests を空（[]）にしてから、やり直す",
    );
  }

  if (removedLogos.length > 0) {
    notes.push(`ブルワリーのロゴを ${removedLogos.length} 件、外した: ${removedLogos.join("、")}`);
  }
  if (movedWebsites.length > 0) {
    notes.push(`移転した公式サイトを、いまの URL にした: ${movedWebsites.join("、")}`);
  }
  if (correctedAddresses.length > 0) {
    notes.push(`公式サイトと違っていた住所を、公式のものにした: ${correctedAddresses.join("、")}`);
  }
  if (fixedStyles.size > 0) {
    notes.push(`スタイルの文と空欄を直した: ${[...fixedStyles].join("、")}`);
  }
  if (movedStyleNames.length > 0) {
    notes.push(`スタイルの別名の付け先を直した: ${movedStyleNames.join("、")}`);
  }
  if (clampedFlavors.length > 0) {
    notes.push(`スタイルの味の値が負の数だったものを、${STYLE_SCALE_MIN} にした: ${clampedFlavors.join("、")}`);
  }
  if (externalImages.length > 0) {
    notes.push(`R2 のキーに直せなかった画像の URL が ${externalImages.length} 件ある（URL のまま入れた）: ${externalImages.join(" / ")}`);
  }
  const pending = [...rows.breweries, ...rows.beers, ...rows.beer_styles].filter((row) => row.status !== "approved").length;
  if (pending > 0) {
    notes.push(`公開（approved）でないブルワリー・ビール・スタイルが ${pending} 件ある。新しい側では、公開のページに出ない`);
  }

  return { statements, counts, notes };
}
