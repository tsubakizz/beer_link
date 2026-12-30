// sitemap.xml。リクエストのたびに D1 から作る（公開したものが、すぐ載る）。

import type { APIRoute } from "astro";
import { listSitemapEntries } from "#/lib/db/sitemap.ts";
import { db } from "#/lib/runtime.ts";
import { sitemapXml } from "#/lib/sitemap.ts";

export const GET: APIRoute = async () => {
  const entries = await listSitemapEntries(db());
  return new Response(sitemapXml(entries), {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
};
