// Access を通った人かの確かめ方（src/lib/access.ts）。
// Access の代わりに、テストの中で鍵を作って JWT に署名する。Cloudflare には問い合わせない。

import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ACCESS_JWT_HEADER, authenticateAccess, isAdminPath, LOCAL_USER, requiresAccess } from "#/lib/access.ts";

const TEAM = "https://beer-link.cloudflareaccess.com";
const AUD = "aud-of-access-app";
const ENV = { STAGE: "staging", ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD };

let keys: Awaited<ReturnType<typeof generateKeyPair>>;
let otherKeys: Awaited<ReturnType<typeof generateKeyPair>>;
let keySet: ReturnType<typeof createLocalJWKSet>;

beforeAll(async () => {
  keys = await generateKeyPair("RS256");
  otherKeys = await generateKeyPair("RS256");
  keySet = createLocalJWKSet({ keys: [{ ...(await exportJWK(keys.publicKey)), kid: "k1", alg: "RS256" }] });
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function token(
  claims: { iss?: string; aud?: string; email?: string; exp?: string } = {},
  key: CryptoKey = keys.privateKey,
): Promise<string> {
  return new SignJWT({ email: claims.email ?? "owner@example.com" })
    .setProtectedHeader({ alg: "RS256", kid: "k1" })
    .setIssuer(claims.iss ?? TEAM)
    .setAudience(claims.aud ?? AUD)
    .setIssuedAt()
    .setExpirationTime(claims.exp ?? "1h")
    .sign(key);
}

function requestWith(jwt?: string): Request {
  return new Request("https://staging.beer-link.com/admin/breweries", { headers: jwt ? { [ACCESS_JWT_HEADER]: jwt } : {} });
}

describe("管理画面の URL か", () => {
  it("/admin と、その下", () => {
    expect(isAdminPath("/admin")).toBe(true);
    expect(isAdminPath("/admin/")).toBe(true);
    expect(isAdminPath("/admin/breweries/1")).toBe(true);
  });

  it("大文字やエンコードでもすり抜けない", () => {
    expect(isAdminPath("/ADMIN/breweries")).toBe(true);
    expect(isAdminPath("/%61dmin/breweries")).toBe(true);
    // 読めないエンコードは、念のため管理画面として扱う
    expect(isAdminPath("/%E0%A4%A")).toBe(true);
  });

  it("名前が似ているだけのものは違う", () => {
    expect(isAdminPath("/administrator")).toBe(false);
    expect(isAdminPath("/beers/admin")).toBe(false);
    expect(isAdminPath("/")).toBe(false);
  });
});

describe("Access を通った人にだけ見せる URL か", () => {
  it("検証用は、サイト全体", () => {
    expect(requiresAccess("staging", "/")).toBe(true);
    expect(requiresAccess("staging", "/beers/1")).toBe(true);
    expect(requiresAccess("staging", "/healthz")).toBe(true);
    expect(requiresAccess("staging", "/admin")).toBe(true);
  });

  it("本番と手元は、管理画面だけ", () => {
    for (const stage of ["production", "local"]) {
      expect(requiresAccess(stage, "/")).toBe(false);
      expect(requiresAccess(stage, "/beers/1")).toBe(false);
      expect(requiresAccess(stage, "/admin")).toBe(true);
      expect(requiresAccess(stage, "/admin/breweries")).toBe(true);
    }
  });

  it("どこで動いているか分からなくても、管理画面は閉じる", () => {
    expect(requiresAccess(undefined, "/admin")).toBe(true);
  });
});

describe("Access の JWT を確かめる", () => {
  it("正しい JWT なら、メールアドレスを返す", async () => {
    expect(await authenticateAccess(requestWith(await token()), ENV, keySet)).toEqual({ email: "owner@example.com" });
  });

  it("JWT がなければ通さない", async () => {
    expect(await authenticateAccess(requestWith(), ENV, keySet)).toBeNull();
  });

  it("ほかのアプリ（AUD 違い）・ほかのチーム・ほかの鍵・期限切れは通さない", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const jwt of [
      await token({ aud: "other-app" }),
      await token({ iss: "https://evil.cloudflareaccess.com" }),
      await token({}, otherKeys.privateKey),
      await token({ exp: "-1m" }),
      "not-a-jwt",
    ]) {
      expect(await authenticateAccess(requestWith(jwt), ENV, keySet)).toBeNull();
    }
  });
});

describe("Access の設定がないとき", () => {
  it("手元（local）だけ、確かめずに通す", async () => {
    expect(await authenticateAccess(requestWith(), { STAGE: "local" })).toEqual(LOCAL_USER);
  });

  it("検証用・本番では、だれも通さない（設定し忘れで開かないように）", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await authenticateAccess(requestWith(await token()), { STAGE: "staging" }, keySet)).toBeNull();
    expect(await authenticateAccess(requestWith(await token()), { STAGE: "production", ACCESS_TEAM_DOMAIN: TEAM }, keySet)).toBeNull();
    expect(await authenticateAccess(requestWith(), {})).toBeNull();
  });
});
