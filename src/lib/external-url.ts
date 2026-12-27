// 外のサイトへのリンク（ブルワリーの Web サイト、購入先）。会員が申請で書く値なので、http(s) だけを通す。

/** http・https の URL なら、そのまま返す。それ以外（javascript: など）や空は null */
export function externalUrl(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export type ShopLink = { label: string; href: string };

/** 購入先のボタンの並び。URL のあるものだけ */
export function shopLinks(candidates: Array<{ label: string; url: string | null | undefined }>): Array<ShopLink> {
  return candidates.flatMap(({ label, url }) => {
    const href = externalUrl(url);
    return href ? [{ label, href }] : [];
  });
}
