// binding（D1・R2）を直接使う道：/healthz と /media。手元と同じ設定（vitest.config.ts）で確かめる。

import type { APIContext } from "astro";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { GET as healthz } from "#/pages/healthz.ts";
import { GET as media } from "#/pages/media/[...key].ts";

/** 道の関数を、必要な分だけの引数で呼ぶ */
function context(params: Record<string, string | undefined> = {}): APIContext {
  return { params } as unknown as APIContext;
}

describe("/healthz", () => {
  it("どこで動いているかと、D1・R2 につながっていることを返す", async () => {
    const response = await healthz(context());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ stage: "local", db: "ok", media: "ok" });
  });
});

describe("/media（手元と検証用で、R2 の画像を配る）", () => {
  it("バケットにある画像を、種類を付けて返す", async () => {
    await env.MEDIA.put("beers/sample.webp", new Uint8Array([1, 2, 3]), { httpMetadata: { contentType: "image/webp" } });
    const response = await media(context({ key: "beers/sample.webp" }));
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/webp");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
  });

  it("バケットにない画像は、本番の公開用のドメインへ転送する", async () => {
    const response = await media(context({ key: "beers/not-in-bucket.webp" }));
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("https://r2.beer-link.com/beers/not-in-bucket.webp");
  });

  it("上へたどるキーや、キーのないものは 404", async () => {
    for (const key of ["../secret", "a/../b.webp", "..%2Fsecret", undefined]) {
      const response = await media(context({ key }));
      expect(response.status, String(key)).toBe(404);
    }
  });
});
