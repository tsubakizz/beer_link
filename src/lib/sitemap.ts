// sitemap.xml と robots.txt の中身を作る（通信しない関数）。

import { absoluteUrl } from "#/lib/site.ts";

export type SitemapEntry = {
  path: string;
  lastModified?: Date;
};

const escapeXml = (text: string): string => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

export function sitemapXml(entries: ReadonlyArray<SitemapEntry>): string {
  const urls = entries.map(({ path, lastModified }) => {
    const lastmod = lastModified ? `<lastmod>${lastModified.toISOString()}</lastmod>` : "";
    return `<url><loc>${escapeXml(absoluteUrl(path))}</loc>${lastmod}</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}

/** 検索に載せない所（管理画面と、会員だけの画面） */
export const ROBOTS_DISALLOW = ["/admin/", "/mypage/", "/submit/"] as const;

/** robots.txt。本番だけ開ける。検証用と手元は、全部を閉じる */
export function robotsTxt(stage: string): string {
  if (stage !== "production") {
    return "User-agent: *\nDisallow: /\n";
  }
  return ["User-agent: *", "Allow: /", ...ROBOTS_DISALLOW.map((path) => `Disallow: ${path}`), "", `Sitemap: ${absoluteUrl("/sitemap.xml")}`, ""].join(
    "\n",
  );
}
