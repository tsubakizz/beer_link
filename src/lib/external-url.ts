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

/** 購入先の種類（計測で、どの店が押されたかを見分ける） */
export type ShopKind = "official" | "amazon" | "rakuten" | "other";

/** affiliate：アフィリエイト（成果報酬型の広告）のリンクか。画面に「PR」を出し、rel に sponsored を付ける */
export type ShopLink = { label: string; href: string; kind: ShopKind; affiliate: boolean };

/** アフィリエイトのリンクを配っている所のドメイン（楽天、Amazon の短縮、A8.net、バリューコマース、もしも） */
const AFFILIATE_HOSTS = ["hb.afl.rakuten.co.jp", "a.r10.to", "amzn.to", "px.a8.net", "ck.jp.ap.valuecommerce.com", "af.moshimo.com"];
const AMAZON_HOST = /(^|\.)amazon\.co\.jp$/;

/**
 * アフィリエイトのリンクか。URL の形で決める（店の種類では決めない。楽天の商品ページへの、ふつうのリンクは広告ではない）。
 * Amazon は、tag（アソシエイトの ID）が付いているもの。
 * 広告なのに印が出ないのは、景品表示法（ステルスマーケティングの規制）に触れる。ASP を足したら、ここにドメインを足す
 */
export function isAffiliateUrl(href: string): boolean {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return false;
  }
  if (AFFILIATE_HOSTS.includes(url.hostname)) {
    return true;
  }
  return AMAZON_HOST.test(url.hostname) && (url.searchParams.get("tag") ?? "") !== "";
}

/** 購入先のボタンの並び。URL のあるものだけ */
export function shopLinks(candidates: Array<{ label: string; kind: ShopKind; url: string | null | undefined }>): Array<ShopLink> {
  return candidates.flatMap(({ label, kind, url }) => {
    const href = externalUrl(url);
    return href ? [{ label, href, kind, affiliate: isAffiliateUrl(href) }] : [];
  });
}
