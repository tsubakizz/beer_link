// スタイルの解説の本文（beer_styles.guide の列に、JSON で入れるもの）の形と、読み方。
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
