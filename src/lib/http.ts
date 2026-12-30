// 応答（Response）を扱う小さな関数。

/**
 * ヘッダーを足した応答を返す。
 * 元の応答のヘッダーは、書き換えられないことがある（Response.redirect() で作った転送など）。写しを作ってから足す
 */
export function withHeaders(response: Response, headers: Record<string, string>): Response {
  const copy = new Response(response.body, response);
  for (const [name, value] of Object.entries(headers)) {
    copy.headers.set(name, value);
  }
  return copy;
}
