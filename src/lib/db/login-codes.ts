// ログインのコードを送った控え（login_code_sends）。同じメールアドレスには、続けて送らない。

import { eq, lte } from "drizzle-orm";
import type { Db } from "#/lib/db/client.ts";
import { loginCodeSends } from "#/lib/db/schema/index.ts";
import { OTP_RESEND_SECONDS } from "#/lib/login.ts";

/**
 * そのメールアドレスにコードを送ってよいかを確かめて、よければ「送った」と控える（true）。
 * 送ったばかり（OTP_RESEND_SECONDS 以内）なら、控えずに false。
 * 同時に 2 つ来ても、通るのは 1 つ（主キーの重なりで、あとから来たほうが落ちる）
 */
export async function reserveCodeSend(db: Db, email: string, now: Date = new Date()): Promise<boolean> {
  const since = new Date(now.getTime() - OTP_RESEND_SECONDS * 1000);
  // 済んだ控えは消す（表には、直近の分しか残らない）
  await db.delete(loginCodeSends).where(lte(loginCodeSends.sentAt, since));
  const rows = await db.insert(loginCodeSends).values({ email, sentAt: now }).onConflictDoNothing().returning({ email: loginCodeSends.email });
  return rows.length > 0;
}

/** 控えを取り消す（メールを送れなかったとき。すぐに送り直せるように） */
export async function releaseCodeSend(db: Db, email: string): Promise<void> {
  await db.delete(loginCodeSends).where(eq(loginCodeSends.email, email));
}
