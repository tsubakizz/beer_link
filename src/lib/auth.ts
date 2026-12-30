// 会員のログイン（Better Auth）。入り方は、Google と、メールに届くコード。パスワードは持たない。
// 会員の表は users（名前は displayName）。ログインの状態などは sessions・accounts・verifications（src/lib/db/schema/auth.ts）。
// 管理画面のログインは、これとは別（Cloudflare Access。src/lib/access.ts）。

import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { emailOTP } from "better-auth/plugins";
import { env } from "cloudflare:workers";
import { createDb } from "#/lib/db/client.ts";
import { accounts, sessions, users, verifications } from "#/lib/db/schema/index.ts";
import { OTP_EXPIRES_SECONDS, OTP_LENGTH } from "#/lib/login.ts";

/** 手元で、メールの代わりに使うコード（手元ではメールを送らない） */
export const LOCAL_OTP = "000000";

/** ログインの状態が続く長さ（30 日。使っていれば、1 日ごとに延びる） */
const SESSION_SECONDS = 60 * 60 * 24 * 30;

/**
 * コードを、鍵つきのハッシュ（HMAC）にする。D1 に残るのはこの値で、D1 を読めても、鍵（BETTER_AUTH_SECRET）がなければコードは分からない
 * （6 桁の数字は 100 万通りしかないので、鍵のないハッシュでは、総当たりですぐ戻せる）
 */
async function hashOtp(otp: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(env.BETTER_AUTH_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(otp));
  return btoa(String.fromCharCode(...new Uint8Array(signature)));
}

function build(origin: string) {
  const local = env.STAGE === "local";
  const google = env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } : null;
  return betterAuth({
    baseURL: origin,
    secret: env.BETTER_AUTH_SECRET,
    // Google から帰ってきてうまくいかなかったときは、ログインの画面へ戻す（Better Auth のエラーの画面は開けていない）
    onAPIError: { errorURL: `${origin}/login` },
    database: drizzleAdapter(createDb(env.DB), {
      provider: "sqlite",
      schema: { user: users, session: sessions, account: accounts, verification: verifications },
    }),
    user: { fields: { name: "displayName" } },
    session: { expiresIn: SESSION_SECONDS, updateAge: 60 * 60 * 24 },
    // Google の名前（本名のことが多い）は、表示名に入れない。表示名は、レビューに出て、だれでも読める。会員が、マイページで自分で決める
    socialProviders: google ? { google: { ...google, mapProfileToUser: () => ({ name: "" }) } } : {},
    // 同じメールアドレスなら、同じ会員につなぐ（Google は、メールアドレスを確かめてから渡してくる）。
    // つなぐのは、こちらの会員のメールアドレスも確かめてあるとき（emailVerified）だけ（Better Auth の既定）
    account: { accountLinking: { enabled: true, trustedProviders: ["google"] } },
    plugins: [
      emailOTP({
        otpLength: OTP_LENGTH,
        expiresIn: OTP_EXPIRES_SECONDS,
        // D1 には、コードそのものを残さない。間違えられるのは 3 回まで（Better Auth の既定）
        storeOTP: { hash: hashOtp },
        ...(local ? { generateOTP: () => LOCAL_OTP } : {}),
        // コードのメールは、ログインの画面（src/lib/login-flow.ts）が、発行したコードを受け取って自分で送る。
        // Better Auth に送らせると、送れなかったことが呼び出し元に伝わらない（ログに出るだけ）。ここは呼ばれない
        async sendVerificationOTP() {
          throw new Error("ログインのコードは、login-flow.ts から送る");
        },
      }),
    ],
  });
}

export type Auth = ReturnType<typeof build>;

// サイトの URL（手元・検証用・本番で違う）ごとに 1 つ作って、持ち回す
const instances = new Map<string, Auth>();

/** リクエストが来た URL に合わせた、ログインの入り口 */
export function authFor(request: Request): Auth {
  const origin = new URL(request.url).origin;
  let auth = instances.get(origin);
  if (!auth) {
    auth = build(origin);
    instances.set(origin, auth);
  }
  return auth;
}

/** Google で入れるか（クライアントの設定があるか） */
export function googleEnabled(): boolean {
  return !!env.GOOGLE_CLIENT_ID && !!env.GOOGLE_CLIENT_SECRET;
}

/** ログインしている会員（ページと部品が使う形） */
export type SessionUser = {
  id: string;
  email: string;
  displayName: string | null;
};

/** リクエストのクッキーから、ログインしている会員を読む。していなければ null */
export async function sessionUser(request: Request): Promise<SessionUser | null> {
  // クッキーがなければ、D1 を読まない（ログインしていない人のページを軽くする）
  if (!request.headers.get("cookie")?.includes("session_token")) {
    return null;
  }
  const session = await authFor(request).api.getSession({ headers: request.headers });
  if (!session) {
    return null;
  }
  return { id: session.user.id, email: session.user.email, displayName: session.user.name || null };
}
