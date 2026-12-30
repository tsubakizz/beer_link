// レビューのフォームの入力の確かめ。

import { FLAVORS, type FlavorValues } from "#/lib/flavors.ts";

export const REVIEW_COMMENT_MAX = 2000;

export type ReviewInput = FlavorValues & {
  rating: number;
  comment: string | null;
};

export type ReviewFormResult = { ok: true; input: ReviewInput } | { ok: false; error: string };

/** 1〜5 の整数。空は null。それ以外は undefined（不正） */
function scale(value: unknown): number | null | undefined {
  if (value === null || value === "") {
    return null;
  }
  return typeof value === "string" && /^[1-5]$/.test(value) ? Number(value) : undefined;
}

export function parseReviewForm(form: FormData): ReviewFormResult {
  const rating = scale(form.get("rating"));
  if (rating === null) {
    return { ok: false, error: "評価を選択してください" };
  }
  if (rating === undefined) {
    return { ok: false, error: "評価は1〜5の間で入力してください" };
  }
  const flavors = {} as FlavorValues;
  for (const { key } of FLAVORS) {
    const value = scale(form.get(key));
    if (value === undefined) {
      return { ok: false, error: "味の評価は1〜5の間で入力してください" };
    }
    flavors[key] = value;
  }
  const rawComment = form.get("comment");
  const comment = typeof rawComment === "string" ? rawComment.trim() : "";
  if (comment.length > REVIEW_COMMENT_MAX) {
    return { ok: false, error: `コメントは${REVIEW_COMMENT_MAX}文字以内で入力してください` };
  }
  return { ok: true, input: { rating, ...flavors, comment: comment || null } };
}
