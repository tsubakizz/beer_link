// ブルワリーとビールの詳細に出す項目（名前の別の書き方、公式の SNS、出典、確かめた日）を、画面に出す形にする。
// ページ（.astro）と、構造化データ（structured-data.ts）の両方が、ここを通す。DB は見ない。

import type { DataSource } from "#/lib/db/schema/columns.ts";
import { externalUrl } from "#/lib/external-url.ts";
import { hasHost, SNS_HOSTS, SNS_LABELS, type SnsKind } from "#/lib/field-rules.ts";
import { similarityKey } from "#/lib/name-order.ts";

export type NamedLink = { label: string; href: string };

/**
 * 名前の下に出す、別の書き方（読み、英語での名前）。
 * 名前と同じ読みのもの（かなの種類・大文字と小文字・記号が違うだけ）は、出さない
 * （「ヤッホーブルーイング」に「やっほーぶるーいんぐ」を並べても、何も増えない）
 */
export function alternateNames(name: string, candidates: ReadonlyArray<string | null | undefined>): Array<string> {
  const seen = new Set([similarityKey(name)]);
  const names: Array<string> = [];
  for (const candidate of candidates) {
    if (!candidate) {
      continue;
    }
    const key = similarityKey(candidate);
    if (!seen.has(key)) {
      seen.add(key);
      names.push(candidate);
    }
  }
  return names;
}

/** 公式の SNS のリンク。その SNS の URL のものだけ（ほかのサイトの URL が入っていても、SNS としては出さない） */
export function snsLinks(urls: Record<SnsKind, string | null>): Array<NamedLink> {
  return (Object.keys(SNS_HOSTS) as Array<SnsKind>).flatMap((kind) => {
    const href = externalUrl(urls[kind]);
    return href !== null && hasHost(href, SNS_HOSTS[kind]) ? [{ label: SNS_LABELS[kind], href }] : [];
  });
}

export type SourceLink = {
  href: string;
  /** リンクの文字。URL から、頭の https:// と、終わりの / を除いたもの */
  text: string;
  /** 何を確かめたページか */
  note: string | null;
  /** 見た日（YYYY-MM-DD） */
  fetched: string;
};

/**
 * 出典の並び。リンクにできる URL のものだけ。
 * 表の制約は「JSON として読める」までなので、形の違うものが入っていても、ページを落とさずに飛ばす
 */
export function sourceLinks(sources: unknown): Array<SourceLink> {
  if (!Array.isArray(sources)) {
    return [];
  }
  return sources.flatMap((source: Partial<DataSource> | null) => {
    const href = typeof source?.url === "string" ? externalUrl(source.url) : null;
    if (href === null || typeof source?.fetched !== "string") {
      return [];
    }
    return [
      {
        href,
        text: href.replace(/^https?:\/\//, "").replace(/\/$/, ""),
        note: typeof source.note === "string" && source.note !== "" ? source.note : null,
        fetched: source.fetched,
      },
    ];
  });
}

/**
 * 住所の、都道府県より後ろ。なければ null。
 * 住所の列には、都道府県から書いたもの（data/ から取り込んだもの）と、市区町村から書いたもの（旧版のもの）がある
 */
export function streetAddress(prefectureName: string | null, address: string | null): string | null {
  const rest = prefectureName !== null && address?.startsWith(prefectureName) ? address.slice(prefectureName.length) : address;
  return rest?.trim() || null;
}

/** 都道府県から書いた住所（都道府県は、1 回だけ出す）。どちらもなければ null */
export function fullAddress(prefectureName: string | null, address: string | null): string | null {
  return `${prefectureName ?? ""}${streetAddress(prefectureName, address) ?? ""}` || null;
}

/** YYYY-MM-DD を「2026年12月28日」にする。その形でなければ、そのまま返す */
export function formatDay(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${Number(match[1])}年${Number(match[2])}月${Number(match[3])}日` : value;
}
