// 申請のフォームの入力の確かめ（src/lib/submit-form.ts）。

import { describe, expect, it } from "vitest";
import { parseBeerSubmit, parseNameSubmit, readBeerSubmitValues, SUBMIT_NAME_MAX } from "#/lib/submit-form.ts";

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) {
    data.set(name, value);
  }
  return data;
};

const beer = (values: Record<string, string>) => parseBeerSubmit(readBeerSubmitValues(form(values)));

describe("ビールの申請", () => {
  it("名前とブルワリーは必須。スタイルは任意", () => {
    expect(beer({ name: "  よなよなエール ", brewery_id: "3", style_id: "", custom_style_text: "" })).toEqual({
      ok: true,
      input: { name: "よなよなエール", breweryId: 3, styleId: null, customStyleText: null },
    });
    expect(beer({ name: "IPA", brewery_id: "3", style_id: "12", custom_style_text: " フルーツエール " })).toEqual({
      ok: true,
      input: { name: "IPA", breweryId: 3, styleId: 12, customStyleText: "フルーツエール" },
    });
    expect(beer({ name: " ", brewery_id: "3" })).toEqual({ ok: false, error: "ビール名を入力してください" });
    expect(beer({ name: "IPA" })).toEqual({ ok: false, error: "ブルワリーを選択してください" });
  });

  it("読めない番号、長すぎる名前、改行の入った名前は断る", () => {
    expect(beer({ name: "IPA", brewery_id: "abc" })).toMatchObject({ ok: false, error: "ブルワリーを選択してください" });
    expect(beer({ name: "IPA", brewery_id: "0" })).toMatchObject({ ok: false });
    expect(beer({ name: "IPA", brewery_id: "3", style_id: "1 OR 1=1" })).toMatchObject({ ok: false, error: "ビアスタイルを選び直してください" });
    expect(beer({ name: "あ".repeat(SUBMIT_NAME_MAX + 1), brewery_id: "3" })).toMatchObject({ ok: false, error: "ビール名は100文字以内で入力してください" });
    expect(beer({ name: "あ".repeat(SUBMIT_NAME_MAX), brewery_id: "3" })).toMatchObject({ ok: true });
    expect(beer({ name: "1 行目\n2 行目", brewery_id: "3" })).toMatchObject({ ok: false, error: "ビール名に使えない文字が入っています" });
    expect(beer({ name: "IPA", brewery_id: "3", style_id: "100", custom_style_text: "あ".repeat(101) })).toMatchObject({ ok: false });
  });

  it("入力に不備があっても、フォームに入れ直す値は読める", () => {
    expect(readBeerSubmitValues(form({ name: " IPA ", brewery_id: "abc", style_id: "5", custom_style_text: "x" }))).toEqual({
      name: "IPA",
      breweryId: "abc",
      styleId: "5",
      customStyleText: "x",
    });
  });
});

describe("名前だけの申請（ブルワリー・スタイル）", () => {
  it("名前は必須で、100 文字まで", () => {
    expect(parseNameSubmit(form({ name: " ヤッホーブルーイング " }), "ブルワリー名")).toEqual({ name: "ヤッホーブルーイング", error: null });
    expect(parseNameSubmit(form({ name: "" }), "ブルワリー名")).toEqual({ name: "", error: "ブルワリー名を入力してください" });
    expect(parseNameSubmit(form({}), "スタイル名")).toEqual({ name: "", error: "スタイル名を入力してください" });
    expect(parseNameSubmit(form({ name: "あ".repeat(101) }), "スタイル名").error).toBe("スタイル名は100文字以内で入力してください");
  });
});
