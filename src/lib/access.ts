// Cloudflare Access を通った人かを確かめる。ログインは Access に任せ、Worker は Access が付けた JWT を確かめる。
//
// - 検証用（staging）：サイト全体を閉じる（作り直しの途中のものを、外から見えないようにする）
// - 本番（production）：管理画面（/admin）だけを閉じる
// - 手元（local）：Access がないので、確かめずに通す
//
// Worker の側でも確かめるのは、Access の設定を外したり間違えたりしたときに、開いたままにならないようにするため。
// ctx.access（Access を通った人の情報）は、静的ファイルを持つ Worker には渡ってこないので使えない
// （https://developers.cloudflare.com/workers/configuration/cloudflare-access/）。
// JWT の確かめ方：https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/

import { createRemoteJWKSet, type JWTVerifyGetKey, jwtVerify } from "jose";

export type AccessUser = {
  email: string;
};

/** 手元（Access がない）で開いたときの人 */
export const LOCAL_USER: AccessUser = { email: "local@localhost" };

/** Access が JWT を入れるヘッダー（クッキーより確実に届く） */
export const ACCESS_JWT_HEADER = "Cf-Access-Jwt-Assertion";

export type AccessEnv = {
  STAGE?: string;
  ACCESS_TEAM_DOMAIN?: string;
  ACCESS_AUD?: string;
};

/** 管理画面の URL か。/admin と、その下。大文字で書かれても同じに扱う */
export function isAdminPath(pathname: string): boolean {
  let path: string;
  try {
    path = decodeURIComponent(pathname).toLowerCase();
  } catch {
    return true;
  }
  return path === "/admin" || path.startsWith("/admin/");
}

/** Access を通った人にだけ見せる URL か。検証用はサイト全体、ほかは管理画面だけ */
export function requiresAccess(stage: string | undefined, pathname: string): boolean {
  return stage === "staging" || isAdminPath(pathname);
}

// 公開鍵の一覧は、チームのドメインごとに 1 つ持ち回す（jose が取得と入れ替えをする）
const keySets = new Map<string, JWTVerifyGetKey>();

function keySetOf(teamDomain: string): JWTVerifyGetKey {
  let keySet = keySets.get(teamDomain);
  if (!keySet) {
    keySet = createRemoteJWKSet(new URL("/cdn-cgi/access/certs", teamDomain));
    keySets.set(teamDomain, keySet);
  }
  return keySet;
}

/**
 * Access を通った人なら、その人を返す。通っていなければ null。
 *
 * - 手元（STAGE が local）で Access の設定がなければ、確かめずに通す
 * - それ以外で Access の設定がなければ、だれも通さない（設定し忘れで開かないように）
 * - keySet はテストで差し替える
 */
export async function authenticateAccess(request: Request, env: AccessEnv, keySet?: JWTVerifyGetKey): Promise<AccessUser | null> {
  const { STAGE: stage, ACCESS_TEAM_DOMAIN: teamDomain, ACCESS_AUD: aud } = env;
  if (!teamDomain || !aud) {
    if (stage === "local") {
      return LOCAL_USER;
    }
    console.error("Access の設定（ACCESS_TEAM_DOMAIN / ACCESS_AUD）がない");
    return null;
  }
  const token = request.headers.get(ACCESS_JWT_HEADER);
  if (!token) {
    return null;
  }
  try {
    const { payload } = await jwtVerify(token, keySet ?? keySetOf(teamDomain), { issuer: teamDomain, audience: aud });
    return { email: typeof payload.email === "string" ? payload.email : "" };
  } catch (error) {
    console.warn("Access の JWT を確かめられなかった", error);
    return null;
  }
}
