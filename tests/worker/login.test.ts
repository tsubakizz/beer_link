// ログインの進め方（src/lib/login-flow.ts）を、Better Auth と D1 を通して確かめる。手元と同じ設定（コードは 000000、メールは送らない）。

import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LOCAL_OTP, sessionUser } from "#/lib/auth.ts";
import { createDb } from "#/lib/db/client.ts";
import { reserveCodeSend } from "#/lib/db/login-codes.ts";
import { accounts, loginCodeSends, sessions, users, verifications } from "#/lib/db/schema/index.ts";
import { OTP_RESEND_SECONDS } from "#/lib/login.ts";
import { runLogin, runLogout } from "#/lib/login-flow.ts";
import { GET as callback } from "#/pages/api/auth/callback/[provider].ts";
import type { APIContext } from "astro";

const db = createDb(env.DB);
const ORIGIN = "http://localhost:4331";

function post(fields: Record<string, string>, path = "/login"): Request {
  return new Request(`${ORIGIN}${path}`, { method: "POST", body: new URLSearchParams(fields) });
}

/** 応答の Set-Cookie を、次のリクエストの Cookie の形にする */
function cookieOf(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}

/** コードを送って、確かめて、ログインのクッキーを得る */
async function signIn(email: string, extra: Record<string, string> = {}): Promise<{ response: Response; cookie: string }> {
  const sent = await runLogin(post({ step: "send", email, ...extra }), db);
  expect(sent).toMatchObject({ kind: "render", status: 200, state: { step: "code", email } });
  const verified = await runLogin(post({ step: "verify", email, otp: LOCAL_OTP, ...extra }), db);
  if (verified.kind !== "redirect") {
    throw new Error(`ログインできなかった：${verified.state.error}`);
  }
  return { response: verified.response, cookie: cookieOf(verified.response) };
}

describe("メールのコードでのログイン", () => {
  it("初めてのメールアドレスなら、会員を作って、行き先へ進む。クッキーで、会員が読める", async () => {
    const { response, cookie } = await signIn("new@example.com", { next: "/beers/1", name: "あたらしい人" });
    expect(response.status).toBe(303);
    expect(response.headers.get("Location")).toBe("/beers/1");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(cookie).toContain("session_token=");
    // クッキーは、スクリプトから読めず、ほかのサイトからの送信には付かない
    const setCookie = response.headers.getSetCookie().find((value) => value.includes("session_token")) ?? "";
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=Lax/i);

    const [user] = await db.select().from(users).where(eq(users.email, "new@example.com"));
    expect(user).toMatchObject({ displayName: "あたらしい人", emailVerified: true });
    const request = new Request(`${ORIGIN}/mypage`, { headers: { cookie } });
    expect(await sessionUser(request)).toEqual({ id: user?.id, email: "new@example.com", displayName: "あたらしい人" });
    // 使ったコードは残らない
    expect(await db.select().from(verifications)).toEqual([]);
  });

  it("旧版から移した会員は、同じメールアドレスで入ると、同じ会員のままになる（レビューとお気に入りがつながる）", async () => {
    await env.DB.prepare("INSERT INTO users (id, email, display_name, role) VALUES ('legacy-user', 'legacy@example.com', 'むかしの名前', 'admin')").run();
    // 大文字や空白が混ざっていても、同じ人
    const sent = await runLogin(post({ step: "send", email: "  Legacy@Example.com " }), db);
    expect(sent).toMatchObject({ kind: "render", state: { step: "code", email: "legacy@example.com" } });
    const verified = await runLogin(post({ step: "verify", email: "legacy@example.com", otp: LOCAL_OTP, name: "書き換えたい名前" }), db);
    expect(verified.kind).toBe("redirect");

    const rows = await db.select().from(users).where(eq(users.email, "legacy@example.com"));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: "legacy-user", displayName: "むかしの名前", role: "admin", emailVerified: true });
  });

  it("コードは、D1 にそのままの形では残さない", async () => {
    await runLogin(post({ step: "send", email: "hashed@example.com" }), db);
    const [row] = await db.select().from(verifications);
    expect(row?.identifier).toBe("sign-in-otp-hashed@example.com");
    expect(row?.value).not.toContain(LOCAL_OTP);
    // 鍵のないハッシュ（SHA-256）でもない（6 桁の数字は、総当たりで戻せてしまう）
    const plain = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(LOCAL_OTP)));
    const base64 = btoa(String.fromCharCode(...plain));
    expect(row?.value).not.toContain(base64.replace(/=+$/, ""));
    expect(row?.value).not.toContain(base64.replace(/=+$/, "").replaceAll("+", "-").replaceAll("/", "_"));
    await db.delete(verifications);
  });

  it("同じメールアドレスには、続けてコードを送らない。ほかのメールアドレスには送れる", async () => {
    const delivered: Array<string> = [];
    const deliver = async (email: string) => {
      delivered.push(email);
    };
    await runLogin(post({ step: "send", email: "again@example.com" }), db, deliver);
    const [first] = await db.select().from(verifications);
    const second = await runLogin(post({ step: "send", email: "again@example.com" }), db, deliver);
    expect(second).toMatchObject({ kind: "render", status: 200, state: { step: "code", email: "again@example.com" } });
    expect(second.kind === "render" && second.state.notice).toContain("少し前に送ってあります");
    // 送り直していない（メールも出ていないし、コードも作り直されていない）
    expect(delivered).toEqual(["again@example.com"]);
    expect(await db.select().from(verifications)).toEqual([first]);

    // 後ろが同じでも、別のメールアドレス（どちらを先に送っても、取り違えない）
    for (const email of ["once-again@example.com", "yx@example.com", "x@example.com"]) {
      const other = await runLogin(post({ step: "send", email }), db, deliver);
      expect(other.kind === "render" && other.state.notice, email).toBeNull();
    }
    expect(delivered).toEqual(["again@example.com", "once-again@example.com", "yx@example.com", "x@example.com"]);
    await db.delete(verifications);
  });

  it("次に送れるのは、決めた秒数がたってから。済んだ控えは残さない", async () => {
    const start = new Date("2026-12-27T00:00:00Z");
    const after = (seconds: number) => new Date(start.getTime() + seconds * 1000);
    await db.delete(loginCodeSends);
    expect(await reserveCodeSend(db, "timing@example.com", start)).toBe(true);
    expect(await reserveCodeSend(db, "timing@example.com", after(OTP_RESEND_SECONDS - 1))).toBe(false);
    expect(await reserveCodeSend(db, "other@example.com", after(OTP_RESEND_SECONDS - 1))).toBe(true);
    expect(await reserveCodeSend(db, "timing@example.com", after(OTP_RESEND_SECONDS))).toBe(true);
    // 同時に 2 つ来ても、通るのは 1 つ
    const both = await Promise.all([reserveCodeSend(db, "race@example.com", after(100)), reserveCodeSend(db, "race@example.com", after(100))]);
    expect(both.filter(Boolean)).toHaveLength(1);
    // しばらくして誰かが送ると、済んだ控えは消える
    expect(await reserveCodeSend(db, "later@example.com", after(3600))).toBe(true);
    expect((await db.select().from(loginCodeSends)).map((row) => row.email)).toEqual(["later@example.com"]);
  });

  it("違うコードは断る。3 回間違えると、正しいコードでも入れない。すぐには、送り直しもできない", async () => {
    const delivered: Array<string> = [];
    const deliver = async (email: string) => {
      delivered.push(email);
    };
    await runLogin(post({ step: "send", email: "wrong@example.com" }), db, deliver);
    for (let attempt = 0; attempt < 3; attempt++) {
      const result = await runLogin(post({ step: "verify", email: "wrong@example.com", otp: "111111" }), db);
      expect(result).toMatchObject({ kind: "render", status: 400, state: { step: "code", error: "コードが違うか、期限が切れています。もう一度お試しください" } });
    }
    const result = await runLogin(post({ step: "verify", email: "wrong@example.com", otp: LOCAL_OTP }), db);
    expect(result).toMatchObject({ kind: "render", status: 400 });
    expect(await db.select().from(users).where(eq(users.email, "wrong@example.com"))).toEqual([]);

    // コードの行は消えているが、送ったばかりなので、次のコードは出さない（間違える → 送り直す、を速く繰り返せない）
    expect(await db.select().from(verifications)).toEqual([]);
    const again = await runLogin(post({ step: "send", email: "wrong@example.com" }), db, deliver);
    expect(again.kind === "render" && again.state.notice).toContain("少し前に送ってあります");
    expect(delivered).toEqual(["wrong@example.com"]);
    expect(await db.select().from(verifications)).toEqual([]);
  });

  it("メールを送れなかったら、その旨を出す。すぐに送り直せる", async () => {
    const failing = async () => {
      throw new Error("Resend が落ちている");
    };
    const failed = await runLogin(post({ step: "send", email: "undelivered@example.com" }), db, failing);
    expect(failed).toMatchObject({
      kind: "render",
      status: 503,
      state: { step: "email", email: "undelivered@example.com", error: "コードを送れませんでした。時間をおいて、もう一度お試しください" },
    });

    const delivered: Array<[string, string]> = [];
    const retried = await runLogin(post({ step: "send", email: "undelivered@example.com" }), db, async (email, otp) => {
      delivered.push([email, otp]);
    });
    expect(retried).toMatchObject({ kind: "render", status: 200, state: { step: "code", notice: null, error: null } });
    // 届けたコードで、入れる
    expect(delivered).toEqual([["undelivered@example.com", LOCAL_OTP]]);
    const verified = await runLogin(post({ step: "verify", email: "undelivered@example.com", otp: delivered[0]?.[1] ?? "" }), db);
    expect(verified.kind).toBe("redirect");
  });

  it("コードを送っていないメールアドレスでは、入れない", async () => {
    const result = await runLogin(post({ step: "verify", email: "nobody@example.com", otp: LOCAL_OTP }), db);
    expect(result).toMatchObject({ kind: "render", status: 400 });
    expect(await db.select().from(users).where(eq(users.email, "nobody@example.com"))).toEqual([]);
  });

  it("形の違う入力は、Better Auth に渡す前に断る", async () => {
    expect(await runLogin(post({ step: "send", email: "not-an-email" }), db)).toMatchObject({
      kind: "render",
      status: 400,
      state: { step: "email", email: "not-an-email", error: "メールアドレスの形式が正しくありません" },
    });
    expect(await runLogin(post({ step: "verify", email: "a@example.com", otp: "12ab" }), db)).toMatchObject({
      kind: "render",
      status: 400,
      state: { step: "code", error: "コードは 6 桁の数字で入力してください" },
    });
    expect(await runLogin(post({ step: "unknown", email: "a@example.com" }), db)).toMatchObject({ kind: "render", status: 400 });
    expect(await db.select().from(verifications)).toEqual([]);
  });

  it("行き先は、サイトの中だけ", async () => {
    const { response } = await signIn("next@example.com", { next: "https://evil.example.com/" });
    expect(response.headers.get("Location")).toBe("/mypage");
  });
});

describe("ログアウト", () => {
  it("ログインの状態を消して、トップへ進む。同じクッキーでは、もう会員を読めない", async () => {
    const { cookie } = await signIn("logout@example.com");
    const request = new Request(`${ORIGIN}/logout`, { method: "POST", headers: { cookie } });
    expect(await sessionUser(request)).not.toBeNull();

    const response = await runLogout(request);
    expect(response.status).toBe(303);
    expect(response.headers.get("Location")).toBe("/");
    // クッキーを消す指示が出る
    expect(response.headers.getSetCookie().some((value) => value.includes("session_token=;") || /Max-Age=0/i.test(value))).toBe(true);
    // 取っておいたクッキーを使い回しても、入れない（D1 の側でも消えている）
    expect(await sessionUser(new Request(`${ORIGIN}/mypage`, { headers: { cookie } }))).toBeNull();
  });

  it("クッキーがなければ、D1 を読まずに、ログインしていないと返す", async () => {
    expect(await sessionUser(new Request(`${ORIGIN}/beers`))).toBeNull();
    expect(await sessionUser(new Request(`${ORIGIN}/beers`, { headers: { cookie: "theme=light" } }))).toBeNull();
    // でたらめなクッキーでは、入れない
    expect(await sessionUser(new Request(`${ORIGIN}/beers`, { headers: { cookie: "better-auth.session_token=abc.def" } }))).toBeNull();
  });
});

describe("Google でのログイン", () => {
  it("クライアントの設定がなければ、ボタンを出さず、進ませない。帰ってくる所も閉じている", async () => {
    const page = await runLogin(new Request(`${ORIGIN}/login?next=/beers`), db);
    expect(page).toMatchObject({ kind: "render", status: 200, state: { step: "email", google: false, next: "/beers", error: null } });
    expect(await runLogin(post({ step: "google" }), db)).toMatchObject({
      kind: "render",
      status: 400,
      state: { error: "Google でのログインは、いま使えません" },
    });
    const request = new Request(`${ORIGIN}/api/auth/callback/google?code=x&state=y`);
    const response = await callback({ params: { provider: "google" }, request } as unknown as APIContext);
    expect(response.status).toBe(404);
    expect(await db.select().from(accounts)).toEqual([]);
  });

  it("Google からうまくいかずに戻ってきたら、その旨を出す", async () => {
    const page = await runLogin(new Request(`${ORIGIN}/login?next=/beers&error=access_denied`), db);
    expect(page).toMatchObject({ kind: "render", status: 200, state: { next: "/beers", error: "Google でログインできませんでした。もう一度お試しください" } });
  });
});

describe("Google でのログイン（クライアントの設定があるとき。Google の応答は、作りもの）", () => {
  // ログインの入り口は、サイトの URL ごとに持ち回しているので、設定のないテストとは別の URL にする
  const SITE = "https://google-login.example.com";
  const settings = env as unknown as Record<string, string>;

  afterEach(() => {
    settings.GOOGLE_CLIENT_ID = "";
    settings.GOOGLE_CLIENT_SECRET = "";
    vi.unstubAllGlobals();
  });

  /** ボタンを押して Google へ進み、許可して帰ってくるまで */
  async function signInWithGoogle(profile: { sub: string; email: string; name: string; email_verified: boolean }): Promise<Response> {
    settings.GOOGLE_CLIENT_ID = "test-client";
    settings.GOOGLE_CLIENT_SECRET = "test-secret";
    const encode = (value: unknown) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const idToken = [encode({ alg: "RS256" }), encode({ iss: "https://accounts.google.com", aud: "test-client", ...profile }), "signature"].join(".");
    const fetchMock = vi.fn(async () => Response.json({ access_token: "access", id_token: idToken, token_type: "Bearer", expires_in: 3600, scope: "openid email profile" }));
    vi.stubGlobal("fetch", fetchMock);

    const started = await runLogin(new Request(`${SITE}/login`, { method: "POST", body: new URLSearchParams({ step: "google", next: "/beers/1" }) }), db);
    if (started.kind !== "redirect") {
      throw new Error(`Google へ進めなかった：${started.state.error}`);
    }
    const google = new URL(started.response.headers.get("Location") ?? "");
    expect(google.origin).toBe("https://accounts.google.com");
    expect(google.searchParams.get("redirect_uri")).toBe(`${SITE}/api/auth/callback/google`);

    const request = new Request(`${SITE}/api/auth/callback/google?code=code&state=${google.searchParams.get("state")}`, { headers: { cookie: cookieOf(started.response) } });
    const response = await callback({ params: { provider: "google" }, request } as unknown as APIContext);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    return response;
  }

  it("設定があれば、ボタンを出す", async () => {
    settings.GOOGLE_CLIENT_ID = "test-client";
    settings.GOOGLE_CLIENT_SECRET = "test-secret";
    expect(await runLogin(new Request(`${SITE}/login`), db)).toMatchObject({ kind: "render", state: { google: true } });
  });

  it("初めてなら、会員を作って、行き先へ進む。Google の名前は、表示名に入れない（レビューに出るため）", async () => {
    const response = await signInWithGoogle({ sub: "g-new", email: "google-new@example.com", name: "本名 太郎", email_verified: true });
    expect(new URL(response.headers.get("Location") ?? "", SITE).pathname).toBe("/beers/1");
    const [user] = await db.select().from(users).where(eq(users.email, "google-new@example.com"));
    expect(user).toMatchObject({ emailVerified: true });
    expect(user?.displayName || null).toBeNull();
    expect(await sessionUser(new Request(`${SITE}/mypage`, { headers: { cookie: cookieOf(response) } }))).toMatchObject({ id: user?.id, email: "google-new@example.com" });
  });

  it("旧版から移した会員は、同じメールアドレスの Google で、同じ会員のまま入る。表示名も role も変わらない。2 回目も入れる", async () => {
    await db.insert(users).values({ id: "legacy-google", email: "legacy-google@example.com", emailVerified: true, displayName: "むかしの名前", role: "admin" });
    const profile = { sub: "g-legacy", email: "legacy-google@example.com", name: "本名 花子", email_verified: true };
    for (const _ of [1, 2]) {
      const response = await signInWithGoogle(profile);
      expect(await sessionUser(new Request(`${SITE}/mypage`, { headers: { cookie: cookieOf(response) } }))).toEqual({
        id: "legacy-google",
        email: "legacy-google@example.com",
        displayName: "むかしの名前",
      });
    }
    expect(await db.select().from(accounts).where(eq(accounts.userId, "legacy-google"))).toHaveLength(1);
    const [user] = await db.select().from(users).where(eq(users.id, "legacy-google"));
    expect(user?.role).toBe("admin");
  });

  it("メールアドレスを確かめていない会員には、つながない。ログインの画面へ戻す", async () => {
    await db.insert(users).values({ id: "unverified", email: "unverified@example.com", emailVerified: false });
    const response = await signInWithGoogle({ sub: "g-unverified", email: "unverified@example.com", name: "だれか", email_verified: true });
    const location = new URL(response.headers.get("Location") ?? "", SITE);
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.has("error")).toBe(true);
    expect(await db.select().from(accounts).where(eq(accounts.userId, "unverified"))).toEqual([]);
  });
});

describe("会員を消したとき", () => {
  it("ログインの状態も消える", async () => {
    const { cookie } = await signIn("gone@example.com");
    const [user] = await db.select().from(users).where(eq(users.email, "gone@example.com"));
    expect(await db.select().from(sessions).where(eq(sessions.userId, user?.id ?? ""))).toHaveLength(1);
    await db.delete(users).where(eq(users.id, user?.id ?? ""));
    expect(await db.select().from(sessions).where(eq(sessions.userId, user?.id ?? ""))).toEqual([]);
    expect(await sessionUser(new Request(`${ORIGIN}/mypage`, { headers: { cookie } }))).toBeNull();
  });
});
