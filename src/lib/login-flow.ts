// ログインの画面（/login・/register）の進め方。ふつうのフォーム（POST）で、3 つの段を行き来する：
// メールアドレスを入れる → 届いたコードを入れる → ログイン済み。Google のボタンは、Google へ行って帰ってくる。

import { env } from "cloudflare:workers";
import { authFor, googleEnabled } from "#/lib/auth.ts";
import type { Db } from "#/lib/db/client.ts";
import { releaseCodeSend, reserveCodeSend } from "#/lib/db/login-codes.ts";
import { loginCodeMail, normalizeDisplayName, normalizeEmail, normalizeOtp, safeNext } from "#/lib/login.ts";
import { sendMail } from "#/lib/mail.ts";

export type LoginState = {
  step: "email" | "code";
  email: string;
  name: string;
  next: string;
  error: string | null;
  notice: string | null;
  google: boolean;
};

export type LoginResult = { kind: "render"; state: LoginState; status: number } | { kind: "redirect"; response: Response };

const GOOGLE_FAILED = "Google でログインできませんでした。もう一度お試しください";

/** 行き先と、ログインのクッキーを付けた転送 */
function redirectWith(location: string, headers: Headers | undefined): Response {
  const response = new Response(null, { status: 303, headers: { Location: location, "Cache-Control": "no-store" } });
  for (const cookie of headers?.getSetCookie() ?? []) {
    response.headers.append("Set-Cookie", cookie);
  }
  return response;
}

/** コードを届ける。テストで差し替えるための型 */
export type CodeDelivery = (email: string, otp: string) => Promise<void>;

/** コードをメールで送る。送れなかったら例外 */
async function deliverByMail(email: string, otp: string): Promise<void> {
  const result = await sendMail(env.RESEND_API_KEY, loginCodeMail(email, otp));
  if (result === "sent") {
    return;
  }
  // 鍵がない。手元では、メールを送らない（コードは決まった値）。検証用・本番でここに来たら設定の誤りなので、
  // 送れなかったことにする（コードをログに残さない）
  if (env.STAGE !== "local") {
    throw new Error("RESEND_API_KEY がないので、ログインのコードを送れない");
  }
  console.info(`ログインのコード（手元ではメールを送らない）：${email} → ${otp}`);
}

export async function runLogin(request: Request, db: Db, deliver: CodeDelivery = deliverByMail): Promise<LoginResult> {
  const url = new URL(request.url);
  const base: LoginState = {
    step: "email",
    email: "",
    name: "",
    next: safeNext(url.searchParams.get("next")),
    error: null,
    notice: null,
    google: googleEnabled(),
  };
  if (request.method !== "POST") {
    // Google から、うまくいかずに戻ってきたとき（?error=…。断った、時間が切れた、など）
    const error = url.searchParams.has("error") ? GOOGLE_FAILED : null;
    return { kind: "render", state: { ...base, error }, status: 200 };
  }

  const form = await request.formData();
  const step = form.get("step");
  const state: LoginState = { ...base, next: safeNext(form.get("next")), name: normalizeDisplayName(form.get("name")) ?? "" };
  const auth = authFor(request);
  const failed = (error: string, patch: Partial<LoginState> = {}, status = 400): LoginResult => ({
    kind: "render",
    state: { ...state, ...patch, error },
    status,
  });

  if (step === "google") {
    if (!state.google) {
      return failed("Google でのログインは、いま使えません");
    }
    // うまくいかなかったら、いまの画面（/login か /register）へ、行き先を持ったまま戻す
    const errorCallbackURL = `${url.pathname}?next=${encodeURIComponent(state.next)}`;
    const { headers, response } = await auth.api.signInSocial({
      body: { provider: "google", callbackURL: state.next, errorCallbackURL },
      returnHeaders: true,
    });
    if (!response.url) {
      return failed(GOOGLE_FAILED);
    }
    return { kind: "redirect", response: redirectWith(response.url, headers) };
  }

  const email = normalizeEmail(form.get("email"));
  if (!email) {
    return failed("メールアドレスの形式が正しくありません", { email: typeof form.get("email") === "string" ? String(form.get("email")) : "" });
  }
  state.email = email;

  if (step === "send") {
    // 同じ宛先には、続けて送らない。先に「送った」と控えてから送る
    if (!(await reserveCodeSend(db, email))) {
      return {
        kind: "render",
        state: { ...state, step: "code", notice: "コードは、少し前に送ってあります。届いていなければ、1 分ほど待ってから送り直してください。" },
        status: 200,
      };
    }
    try {
      // コードの発行（と、D1 への控え）は Better Auth。メールは、ここで送る（送れなかったことが分かるように）
      const otp = await auth.api.createVerificationOTP({ body: { email, type: "sign-in" } });
      await deliver(email, otp);
    } catch (cause) {
      console.error("ログインのコードを送れなかった", cause);
      await releaseCodeSend(db, email);
      return failed("コードを送れませんでした。時間をおいて、もう一度お試しください", {}, 503);
    }
    return { kind: "render", state: { ...state, step: "code" }, status: 200 };
  }

  if (step === "verify") {
    const otp = normalizeOtp(form.get("otp"));
    if (!otp) {
      return failed("コードは 6 桁の数字で入力してください", { step: "code" });
    }
    try {
      const { headers } = await auth.api.signInEmailOTP({
        body: { email, otp, ...(state.name ? { name: state.name } : {}) },
        returnHeaders: true,
      });
      return { kind: "redirect", response: redirectWith(state.next, headers) };
    } catch {
      return failed("コードが違うか、期限が切れています。もう一度お試しください", { step: "code" });
    }
  }

  return failed("もう一度お試しください");
}

/** ログアウトして、トップへ */
export async function runLogout(request: Request): Promise<Response> {
  const { headers } = await authFor(request).api.signOut({ headers: request.headers, returnHeaders: true });
  return redirectWith("/", headers);
}
