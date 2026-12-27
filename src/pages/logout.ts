// ログアウト。フォームの POST で受ける（リンクを踏んだだけで、ログアウトしないように）。

import type { APIRoute } from "astro";
import { runLogout } from "#/lib/login-flow.ts";

export const POST: APIRoute = ({ request }) => runLogout(request);
