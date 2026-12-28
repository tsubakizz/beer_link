// スタイルの解説の本文（beer_styles.guide の列に、JSON で入れるもの）の形と、読み方。色（SRM）の見本。
// 正は data/styles/<名前>.yaml（読みと確かめは src/lib/style-files.ts）。ここは、ページ（Worker）からも読む。

import type { DataSource } from "#/lib/db/schema/columns.ts";

/** 似たスタイルとの違い。style は、登録してあるスタイルの名前 */
export type StyleDifference = { style: string; text: string };
/** 代表的な銘柄（世界の定番。文字だけで出す） */
export type StyleExample = { name: string; brewery: string | null; country: string | null };
export type StyleFaq = { question: string; answer: string };
/** ほかの資料での分類（「BJCP 2021」の「21A」「American IPA」など） */
export type StyleClassification = { guide: string; code: string | null; name: string };

export type StyleGuide = {
  /** ひとことで（「◯◯とは、〜のビール」）。ページの先頭に置く */
  summary: string;
  appearance: string | null;
  aroma: string | null;
  taste: string | null;
  mouthfeel: string | null;
  /** 原料と造り方 */
  ingredients: string | null;
  /** 合う料理 */
  pairing: string | null;
  /** グラス */
  glassware: string | null;
  differences: Array<StyleDifference>;
  examples: Array<StyleExample>;
  faqs: Array<StyleFaq>;
  classifications: Array<StyleClassification>;
  sources: Array<DataSource>;
  /** 出典と突き合わせて確かめた日（YYYY-MM-DD） */
  verifiedOn: string;
};

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null);
const list = (value: unknown): Array<Record<string, unknown>> => (Array.isArray(value) ? value.filter(isObject) : []);

/**
 * 表の guide の列を、解説の形にして返す。入っていない・形が違う（ひとことも、確かめた日もない）なら null。
 * 表には制約を付けていないので、中の並びも、形の合うものだけを拾う（ページを落とさない）
 */
export function readStyleGuide(value: unknown): StyleGuide | null {
  if (!isObject(value)) {
    return null;
  }
  const summary = text(value.summary);
  const verifiedOn = text(value.verifiedOn);
  if (summary === null || verifiedOn === null) {
    return null;
  }
  return {
    summary,
    appearance: text(value.appearance),
    aroma: text(value.aroma),
    taste: text(value.taste),
    mouthfeel: text(value.mouthfeel),
    ingredients: text(value.ingredients),
    pairing: text(value.pairing),
    glassware: text(value.glassware),
    differences: list(value.differences).flatMap((item) => {
      const style = text(item.style);
      const body = text(item.text);
      return style !== null && body !== null ? [{ style, text: body }] : [];
    }),
    examples: list(value.examples).flatMap((item) => {
      const name = text(item.name);
      return name !== null ? [{ name, brewery: text(item.brewery), country: text(item.country) }] : [];
    }),
    faqs: list(value.faqs).flatMap((item) => {
      const question = text(item.question);
      const answer = text(item.answer);
      return question !== null && answer !== null ? [{ question, answer }] : [];
    }),
    classifications: list(value.classifications).flatMap((item) => {
      const guide = text(item.guide);
      const name = text(item.name);
      return guide !== null && name !== null ? [{ guide, code: text(item.code), name }] : [];
    }),
    // 出典の形は、ページに出すときに確かめる（sourceLinks）
    sources: list(value.sources) as Array<DataSource>,
    verifiedOn,
  };
}

/**
 * 色の数字（SRM）を、画面の色にする。1〜40 の、よく使われている対応表。
 * 画面の色は、グラスの厚みや光で変わる実際の見え方とは合わない。目安として出す
 */
const SRM_COLORS = [
  "#FFE699", "#FFD878", "#FFCA5A", "#FFBF42", "#FBB123", "#F8A600", "#F39C00", "#EA8F00", "#E58500", "#DE7C00",
  "#D77200", "#CF6900", "#CB6200", "#C35900", "#BB5100", "#B54C00", "#B04500", "#A63E00", "#A13700", "#9B3200",
  "#952D00", "#8E2900", "#882300", "#821E00", "#7B1A00", "#771900", "#701400", "#6A0E00", "#660D00", "#5E0B00",
  "#5A0A02", "#600903", "#520907", "#4C0505", "#470606", "#440607", "#3F0708", "#3B0607", "#3A070B", "#36080A",
] as const;

export function srmColor(srm: number): string {
  const index = Math.min(Math.max(Math.round(srm), 1), SRM_COLORS.length) - 1;
  return SRM_COLORS[index] ?? SRM_COLORS[0];
}
