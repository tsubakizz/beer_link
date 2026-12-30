// ログイン（src/lib/login.ts）、レビューの入力（review-form.ts）、プロフィール（profile-form.ts）、画像（uploads.ts）。

import { describe, expect, it } from "vitest";
import { loginCodeMail, loginUrl, normalizeDisplayName, normalizeEmail, normalizeOtp, safeNext } from "#/lib/login.ts";
import { parseProfileForm } from "#/lib/profile-form.ts";
import { parseReviewForm, REVIEW_COMMENT_MAX } from "#/lib/review-form.ts";
import { IMAGE_MAX_BYTES, imageKey, readImage } from "#/lib/uploads.ts";

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) {
    data.set(name, value);
  }
  return data;
};

describe("ログインの入力", () => {
  it("メールアドレスは、空白を取って小文字にする。形が違えば null", () => {
    expect(normalizeEmail("  Foo@Example.COM ")).toBe("foo@example.com");
    expect(normalizeEmail("a@b")).toBeNull();
    expect(normalizeEmail("a b@example.com")).toBeNull();
    expect(normalizeEmail(null)).toBeNull();
  });

  it("コードは、空白と全角を直して、6 桁の数字だけを通す", () => {
    expect(normalizeOtp(" 123 456 ")).toBe("123456");
    expect(normalizeOtp("１２３４５６")).toBe("123456");
    expect(normalizeOtp("12345")).toBeNull();
    expect(normalizeOtp("12345a")).toBeNull();
  });

  it("表示名は、空なら null", () => {
    expect(normalizeDisplayName("  ビール好き ")).toBe("ビール好き");
    expect(normalizeDisplayName("   ")).toBeNull();
    expect(normalizeDisplayName("あ".repeat(80))).toHaveLength(50);
  });

  it("戻り先は、サイトの中のパスだけ。外のサイトと、ログインの画面へは戻さない", () => {
    expect(safeNext("/beers/1/review")).toBe("/beers/1/review");
    expect(safeNext("/beers?q=a&page=2")).toBe("/beers?q=a&page=2");
    for (const value of ["https://evil.example.com/", "//evil.example.com", "/\\evil.example.com", "beers", "", null, "/login", "/register?next=/x", "/logout"]) {
      expect(safeNext(value), String(value)).toBe("/mypage");
    }
    expect(loginUrl("/beers/1/review")).toBe("/login?next=%2Fbeers%2F1%2Freview");
  });

  it("コードのメールには、コードと期限を書く", () => {
    const mail = loginCodeMail("a@example.com", "123456");
    expect(mail.to).toBe("a@example.com");
    expect(mail.subject).toContain("123456");
    expect(mail.text).toContain("123456");
    expect(mail.text).toContain("10分");
  });
});

describe("レビューの入力", () => {
  it("評価は必須。味は空でもよい", () => {
    expect(parseReviewForm(form({ rating: "4", bitterness: "2", sweetness: "", comment: "  うまい  " }))).toEqual({
      ok: true,
      input: { rating: 4, bitterness: 2, sweetness: null, body: null, aroma: null, sourness: null, comment: "うまい" },
    });
    expect(parseReviewForm(form({ comment: "評価なし" }))).toEqual({ ok: false, error: "評価を選択してください" });
  });

  it("1〜5 でない値、長すぎるコメントは断る", () => {
    expect(parseReviewForm(form({ rating: "6" }))).toMatchObject({ ok: false, error: "評価は1〜5の間で入力してください" });
    expect(parseReviewForm(form({ rating: "3", aroma: "0" }))).toMatchObject({ ok: false, error: "味の評価は1〜5の間で入力してください" });
    expect(parseReviewForm(form({ rating: "3", comment: "あ".repeat(REVIEW_COMMENT_MAX + 1) }))).toMatchObject({ ok: false });
    expect(parseReviewForm(form({ rating: "3", comment: "   " }))).toMatchObject({ ok: true, input: { comment: null } });
  });
});

describe("プロフィールの入力", () => {
  it("空は null にする。長すぎるものは断る", () => {
    expect(parseProfileForm(form({ display_name: " 名前 ", bio: "" }))).toEqual({ ok: true, input: { displayName: "名前", bio: null } });
    expect(parseProfileForm(form({ display_name: "あ".repeat(51) }))).toMatchObject({ ok: false });
    expect(parseProfileForm(form({ bio: "あ".repeat(501) }))).toMatchObject({ ok: false });
  });
});

describe("画像の受け取り", () => {
  const file = (bytes: Array<number>, name = "photo.jpg", type = "image/jpeg") => new File([new Uint8Array(bytes)], name, { type });

  it("種類は、中身の先頭で決める（名前や申告は見ない）", async () => {
    expect(await readImage(file([0xff, 0xd8, 0xff, 0xe0, 0, 0]))).toMatchObject({ ok: true, image: { contentType: "image/jpeg", extension: "jpg" } });
    expect(await readImage(file([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], "a.jpg"))).toMatchObject({
      ok: true,
      image: { contentType: "image/png", extension: "png" },
    });
    expect(await readImage(file([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]))).toMatchObject({
      ok: true,
      image: { contentType: "image/webp" },
    });
    // 画像と名乗る HTML
    expect(await readImage(file([0x3c, 0x68, 0x74, 0x6d, 0x6c, 0x3e]))).toEqual({ ok: false, error: "画像は JPEG・PNG・WebP のどれかにしてください" });
  });

  it("選ばれていなければ null。大きすぎるものは断る", async () => {
    expect(await readImage(null)).toEqual({ ok: true, image: null });
    expect(await readImage("")).toEqual({ ok: true, image: null });
    expect(await readImage(file([]))).toEqual({ ok: true, image: null });
    const big = new File([new Uint8Array(IMAGE_MAX_BYTES + 1)], "big.jpg");
    expect(await readImage(big)).toMatchObject({ ok: false });
  });

  it("キーには、人が付けた名前を使わない", () => {
    expect(imageKey("reviews", "user-1", "jpg", "abc")).toBe("reviews/user-1/abc.jpg");
    expect(imageKey("reviews", "../etc/passwd", "png", "abc")).toBe("reviews/___etc_passwd/abc.png");
  });
});
