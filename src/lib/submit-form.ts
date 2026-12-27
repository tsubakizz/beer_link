// 申請（ビール・ブルワリー・スタイルの追加）のフォームの入力の確かめ。

import { CUSTOM_STYLE_TEXT_MAX } from "#/lib/db/schema/beers.ts";
import { positiveId } from "#/lib/query.ts";

/** 名前（ビール・ブルワリー・スタイル）の長さ */
export const SUBMIT_NAME_MAX = 100;

export type SubmitParseResult<Input> = { ok: true; input: Input } | { ok: false; error: string };

/** フォームに入れ直すための、読んだままの値 */
export type BeerSubmitValues = { name: string; breweryId: string; styleId: string; customStyleText: string };

export type BeerSubmitInput = { name: string; breweryId: number; styleId: number | null; customStyleText: string | null };

export const EMPTY_BEER_SUBMIT: BeerSubmitValues = { name: "", breweryId: "", styleId: "", customStyleText: "" };

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

/** 改行やタブなど、名前に入るはずのない文字（1 行の欄からは入らないが、作られた送信には入れられる） */
export const CONTROL = /[\u0000-\u001f\u007f]/;

/** 名前を確かめる。label は「ビール名」など。不備があれば、その文言。管理画面のフォーム（src/lib/admin-forms.ts）も使う */
export function checkName(name: string, label: string): string | null {
  if (!name) {
    return `${label}を入力してください`;
  }
  if (name.length > SUBMIT_NAME_MAX) {
    return `${label}は${SUBMIT_NAME_MAX}文字以内で入力してください`;
  }
  if (CONTROL.test(name)) {
    return `${label}に使えない文字が入っています`;
  }
  return null;
}

export function readBeerSubmitValues(form: FormData): BeerSubmitValues {
  return {
    name: text(form.get("name")),
    breweryId: text(form.get("brewery_id")),
    styleId: text(form.get("style_id")),
    customStyleText: text(form.get("custom_style_text")),
  };
}

export function parseBeerSubmit(values: BeerSubmitValues): SubmitParseResult<BeerSubmitInput> {
  const nameError = checkName(values.name, "ビール名");
  if (nameError) {
    return { ok: false, error: nameError };
  }
  const breweryId = positiveId(values.breweryId);
  if (breweryId === null) {
    return { ok: false, error: "ブルワリーを選択してください" };
  }
  // スタイルは任意。選んであるのに読めない値は、選び直してもらう
  const styleId = values.styleId ? positiveId(values.styleId) : null;
  if (values.styleId && styleId === null) {
    return { ok: false, error: "ビアスタイルを選び直してください" };
  }
  if (values.customStyleText.length > CUSTOM_STYLE_TEXT_MAX || CONTROL.test(values.customStyleText)) {
    return { ok: false, error: `スタイル名は${CUSTOM_STYLE_TEXT_MAX}文字以内で入力してください` };
  }
  return { ok: true, input: { name: values.name, breweryId, styleId, customStyleText: values.customStyleText || null } };
}

/** 名前だけの申請（ブルワリー・スタイル）。label は「ブルワリー名」など */
export function parseNameSubmit(form: FormData, label: string): { name: string; error: string | null } {
  const name = text(form.get("name"));
  return { name, error: checkName(name, label) };
}
