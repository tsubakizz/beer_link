// 画像の URL。DB には R2 のキーだけを持ち、表示のときに URL の頭（binding の MEDIA_BASE_URL）と組み合わせる。
// 頭は、本番が R2 の公開用のドメイン（https://r2.beer-link.com）、手元と検証用が Worker の /media（src/lib/cloudflare-resources.ts）。

/** キーから、画像の URL を作る。外のサイトの画像（URL そのもの）は、そのまま返す */
export function mediaUrl(baseUrl: string, key: string): string {
  if (/^https?:\/\//.test(key)) {
    return key;
  }
  return `${baseUrl.replace(/\/+$/, "")}/${encodeURI(key.replace(/^\/+/, ""))}`;
}

/**
 * /media/<キー> のキーとして使ってよいか（手元と検証用で、Worker から画像を配るとき）。
 * 空・長すぎる・「..」や空の区切りを含むものは断る。
 * 「%」が残っているものも断る：Astro は道の中の %2F（エンコードした「/」）をデコードせずに渡すので、
 * 「..%2Fsecret」が「..」の区切りとして見えずに通ってしまう
 */
export function isServableMediaKey(key: string | undefined): key is string {
  if (!key || key.length > 1024 || key.startsWith("/") || key.includes("%") || key.includes("\\")) {
    return false;
  }
  return key.split("/").every((part) => part !== "" && part !== "." && part !== "..");
}
