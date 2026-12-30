// robots.txt。本番だけ開ける（検証用と手元は、全部を閉じる）。

import type { APIRoute } from "astro";
import { stage } from "#/lib/runtime.ts";
import { robotsTxt } from "#/lib/sitemap.ts";

export const GET: APIRoute = () => new Response(robotsTxt(stage()), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
