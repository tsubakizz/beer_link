// 応答にヘッダーを足す（src/lib/http.ts）。検証用で、すべての応答に「検索に出さない」を足すのに使う（src/middleware.ts）。

import { describe, expect, it } from "vitest";
import { withHeaders } from "#/lib/http.ts";

describe("ヘッダーを足した応答", () => {
  it("中身・状態・元のヘッダーを保って、ヘッダーを足す", async () => {
    const response = withHeaders(new Response("本文", { status: 201, headers: { "Content-Type": "text/plain; charset=utf-8" } }), {
      "X-Robots-Tag": "noindex",
    });
    expect(response.status).toBe(201);
    expect(response.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex");
    expect(await response.text()).toBe("本文");
  });

  it("同じ名前のヘッダーは置き換える", () => {
    const response = withHeaders(new Response(null, { headers: { "Cache-Control": "public, max-age=60" } }), { "Cache-Control": "no-store" });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("ヘッダーを書き換えられない応答（Response.redirect の転送）にも足せる", () => {
    const redirect = Response.redirect("https://r2.beer-link.com/beers/a.webp", 302);
    expect(() => redirect.headers.set("X-Robots-Tag", "noindex")).toThrow();
    const response = withHeaders(redirect, { "X-Robots-Tag": "noindex" });
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("https://r2.beer-link.com/beers/a.webp");
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex");
  });
});
