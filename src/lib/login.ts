// ログインの画面の、通信しない部分：入力の確かめ、戻り先、メールの文面。

import type { Mail } from "#/lib/mail.ts";
import { SITE_NAME, SITE_TAGLINE, SITE_URL } from "#/lib/site.ts";

export const OTP_LENGTH = 6;

/** コードの期限（10 分） */
export const OTP_EXPIRES_SECONDS = 600;

/** 同じメールアドレスに、次のコードを送れるようになるまで（秒） */
export const OTP_RESEND_SECONDS = 60;

export const DISPLAY_NAME_MAX = 50;

/** ログインのあとに行く所の既定 */
export const DEFAULT_NEXT = "/mypage";

/** メールアドレスを整える（前後の空白を取り、小文字に）。形が違えば null */
export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

/** コードを整える（空白を取り、全角の数字を半角に）。6 桁の数字でなければ null */
export function normalizeOtp(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const otp = value.replace(/\s/g, "").replace(/[０-９]/g, (digit) => String.fromCharCode(digit.charCodeAt(0) - 0xfee0));
  return new RegExp(`^\\d{${OTP_LENGTH}}$`).test(otp) ? otp : null;
}

/** 表示名を整える。空なら null */
export function normalizeDisplayName(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  return value.trim().slice(0, DISPLAY_NAME_MAX) || null;
}

/**
 * ログインのあとに行く所。サイトの中のパスだけを通す（外のサイトへ飛ばされないように）。
 * それ以外は、既定の所
 */
export function safeNext(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return DEFAULT_NEXT;
  }
  // ログインの画面そのものへは戻さない
  return /^\/(login|register|logout)(\/|\?|$)/.test(value) ? DEFAULT_NEXT : value;
}

/** ログインの画面の URL（戻り先つき） */
export function loginUrl(next: string): string {
  return `/login?next=${encodeURIComponent(next)}`;
}

export function loginCodeMail(to: string, otp: string): Mail {
  const minutes = OTP_EXPIRES_SECONDS / 60;
  return {
    to,
    subject: `[${SITE_NAME}] ログイン用のコード：${otp}`,
    text: `${SITE_NAME} のログイン用のコードです。

${otp}

このコードを、ログインの画面に入力してください。${minutes}分のあいだ使えます。

※ このメールに心当たりがない場合は、第三者が誤ってあなたのメールアドレスを入力した可能性があります。その場合は、このメールを無視していただいて問題ございません。

---
${SITE_NAME} - ${SITE_TAGLINE}
${SITE_URL}

※ このメールは送信専用です。ご返信いただいても対応できませんのでご了承ください。
`,
  };
}
