// 設定どうしの食い違いを見つける：Cloudflare の資源（src/lib/cloudflare-resources.ts）、サイトの値（src/lib/site.ts）、
// Astro・Docker・画面のテストの設定。同じ値を 2 か所に書いている所を、ここでつなぐ。

import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ACCESS,
  D1_IDS,
  D1_NAMES,
  DOMAINS,
  GOOGLE_CLIENT_IDS,
  MEDIA_BASE_URL,
  MEDIA_ROUTE,
  mediaBaseUrlOf,
  R2_BUCKETS,
  SITE_DOMAIN,
  WORKER_NAMES,
} from "#/lib/cloudflare-resources.ts";
import { SITE_URL } from "#/lib/site.ts";

const astroConfig = readFileSync("astro.config.mjs", "utf8");

describe("サイトの URL", () => {
  it("本番のドメイン（cloudflare-resources.ts）と、サイトの URL（site.ts）と、Astro の site が同じ", () => {
    expect(SITE_URL).toBe(`https://${SITE_DOMAIN}`);
    expect(astroConfig).toContain(`site: "${SITE_URL}"`);
  });
});

describe("検証用と本番", () => {
  it("Worker・D1・バケットは、検証用と本番で別のもの", () => {
    expect(WORKER_NAMES.staging).not.toBe(WORKER_NAMES.production);
    expect(D1_NAMES.staging).not.toBe(D1_NAMES.production);
    expect(R2_BUCKETS.staging).not.toBe(R2_BUCKETS.production);
    if (D1_IDS.staging && D1_IDS.production) {
      expect(D1_IDS.staging).not.toBe(D1_IDS.production);
    }
  });

  it("手元の D1 の id は、検証用・本番のものと重ならない UUID", () => {
    expect(D1_IDS.local).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect([D1_IDS.staging, D1_IDS.production]).not.toContain(D1_IDS.local);
  });

  it("Access のアプリ（AUD）は、検証用と本番で別のもの。チームは同じ。手元には書かない", () => {
    const shape = /^[0-9a-f]{64}$/;
    expect(ACCESS.staging?.aud).toMatch(shape);
    expect(ACCESS.production?.aud).toMatch(shape);
    expect(ACCESS.staging?.aud).not.toBe(ACCESS.production?.aud);
    expect(ACCESS.production?.teamDomain).toBe(ACCESS.staging?.teamDomain);
    expect(ACCESS.local).toBeUndefined();
  });

  it("Google のクライアント ID は、検証用と本番で別のもの。手元には書かない（書くと、secret がなくて Google のボタンが動かない）", () => {
    const shape = /^\d+-[0-9a-z]+\.apps\.googleusercontent\.com$/;
    expect(GOOGLE_CLIENT_IDS.staging).toMatch(shape);
    expect(GOOGLE_CLIENT_IDS.production).toMatch(shape);
    expect(GOOGLE_CLIENT_IDS.staging).not.toBe(GOOGLE_CLIENT_IDS.production);
    expect(GOOGLE_CLIENT_IDS.local).toBeUndefined();
  });

  it("本番に付けるドメインは、サイトのドメインと、その www", () => {
    expect(DOMAINS.production).toEqual([SITE_DOMAIN, `www.${SITE_DOMAIN}`]);
  });

  it("検証用に付けるドメインは、本番のドメインそのものではない", () => {
    expect(DOMAINS.staging).toEqual([`staging.${SITE_DOMAIN}`]);
    expect(DOMAINS.staging).not.toContain(SITE_DOMAIN);
    expect(DOMAINS.local).toBeUndefined();
  });
});

describe("画像の URL の頭", () => {
  it("本番は R2 の公開用のドメイン、手元と検証用は Worker の /media", () => {
    expect(mediaBaseUrlOf("production")).toBe(MEDIA_BASE_URL);
    expect(mediaBaseUrlOf("staging")).toBe(MEDIA_ROUTE);
    expect(mediaBaseUrlOf("local")).toBe(MEDIA_ROUTE);
  });

  it("/media を配るページが、MEDIA_ROUTE の道にある", () => {
    expect(existsSync(`src/pages${MEDIA_ROUTE}/[...key].ts`)).toBe(true);
  });
});

describe("ポート", () => {
  const devPort = /const DEV_PORT = (\d+);/.exec(astroConfig)?.[1];
  const e2ePort = /const PORT = (\d+);/.exec(readFileSync("playwright.config.ts", "utf8"))?.[1];

  it("開発サーバーのポート（astro.config.mjs）を、Docker が同じ番号で外に出している（compose.yaml）", () => {
    expect(devPort).toBeDefined();
    expect(readFileSync("compose.yaml", "utf8")).toContain(`"${devPort}:${devPort}"`);
  });

  it("画面のテストは、開発サーバーとは別のポートで立てる（dip up の最中でも流せる）", () => {
    expect(e2ePort).toBeDefined();
    expect(e2ePort).not.toBe(devPort);
  });
});
