// ブルワリーとビールの詳細の、構造化データ（JSON-LD）。値のある項目だけを出す。
// URL は、https:// から始まる形で受け取る（ページの側で、absoluteUrl() と imageUrl() から作る）。

import type { Beer } from "#/lib/db/schema/beers.ts";
import type { Brewery } from "#/lib/db/schema/breweries.ts";
import { alternateNames, snsLinks, streetAddress } from "#/lib/detail-facts.ts";
import { externalUrl } from "#/lib/external-url.ts";
import { isJanCode } from "#/lib/field-rules.ts";

export type JsonLdObject = Record<string, unknown>;

/** 名前の別の書き方（読み、英語での名前）。1 つなら文字で、2 つ以上なら並びで出す */
function alternateNameOf(name: string, nameKana: string | null, nameEn: string | null): JsonLdObject {
  const names = alternateNames(name, [nameKana, nameEn]);
  if (names.length === 0) {
    return {};
  }
  return { alternateName: names.length === 1 ? names[0] : names };
}

export type BreweryJsonLdInput = {
  brewery: Pick<
    Brewery,
    "name" | "nameKana" | "nameEn" | "address" | "latitude" | "longitude" | "foundedYear" | "websiteUrl" | "xUrl" | "instagramUrl" | "facebookUrl"
  >;
  prefectureName: string | null;
  description: string;
  /** このページの URL */
  url: string;
  /** ロゴの URL。なければ null */
  image: string | null;
};

/** ブルワリー（schema.org の Brewery） */
export function breweryJsonLd({ brewery, prefectureName, description, url, image }: BreweryJsonLdInput): JsonLdObject {
  const website = externalUrl(brewery.websiteUrl);
  const sns = snsLinks({ x: brewery.xUrl, instagram: brewery.instagramUrl, facebook: brewery.facebookUrl });
  // sameAs：このブルワリー自身の、ほかの場所（公式サイトと、公式の SNS）
  const sameAs = [...new Set([...(website ? [website] : []), ...sns.map((link) => link.href)])];
  // 都道府県は addressRegion に出すので、住所からは除く
  const street = streetAddress(prefectureName, brewery.address);
  return {
    "@context": "https://schema.org",
    "@type": "Brewery",
    name: brewery.name,
    ...alternateNameOf(brewery.name, brewery.nameKana, brewery.nameEn),
    description,
    url,
    ...(sameAs.length > 0 ? { sameAs } : {}),
    ...(image ? { image } : {}),
    ...(brewery.foundedYear !== null ? { foundingDate: String(brewery.foundedYear) } : {}),
    ...(prefectureName
      ? {
          address: {
            "@type": "PostalAddress",
            addressCountry: "JP",
            addressRegion: prefectureName,
            ...(street ? { streetAddress: street } : {}),
          },
        }
      : {}),
    ...(brewery.latitude !== null && brewery.longitude !== null
      ? { geo: { "@type": "GeoCoordinates", latitude: brewery.latitude, longitude: brewery.longitude } }
      : {}),
  };
}

export type BeerJsonLdInput = {
  beer: Pick<Beer, "name" | "nameKana" | "nameEn" | "janCode">;
  brewery: { name: string; url: string };
  /** スタイルの名前（「その他」のときは、自分で書いた名前）。なければ null */
  category: string | null;
  description: string;
  /** このページの URL */
  url: string;
  /** 写真の URL。なければ null */
  image: string | null;
  /** レビューの星の平均。レビューがなければ null */
  averageRating: number | null;
  reviewCount: number;
};

/** JAN コードを、桁数に合う項目で出す。検査の桁が合わないものは、出さない */
function gtinOf(janCode: string | null): JsonLdObject {
  if (janCode === null || !isJanCode(janCode)) {
    return {};
  }
  return janCode.length === 13 ? { gtin13: janCode } : { gtin8: janCode };
}

/** ビール（schema.org の Product） */
export function beerJsonLd({ beer, brewery, category, description, url, image, averageRating, reviewCount }: BeerJsonLdInput): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: beer.name,
    ...alternateNameOf(beer.name, beer.nameKana, beer.nameEn),
    description,
    url,
    category: category || "クラフトビール",
    brand: { "@type": "Brand", name: brewery.name, url: brewery.url },
    ...(image ? { image } : {}),
    ...gtinOf(beer.janCode),
    ...(averageRating !== null
      ? { aggregateRating: { "@type": "AggregateRating", ratingValue: averageRating, reviewCount, bestRating: 5, worstRating: 1 } }
      : {}),
  };
}
