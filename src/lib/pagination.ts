// 一覧のページ送り。

/** 一覧の 1 ページの件数 */
export const ITEMS_PER_PAGE = 30;

/** 並べるページ番号の数（いまのページを真ん中にする） */
const MAX_VISIBLE = 5;

export type Pagination = {
  currentPage: number;
  totalPages: number;
  /** 並べるページ番号 */
  pages: Array<number>;
  /** 「全 N 件中 a-b 件」の a と b */
  startItem: number;
  endItem: number;
};

/** 最後のページの番号。1 件もなければ 1 */
export function lastPage(totalCount: number, perPage: number = ITEMS_PER_PAGE): number {
  return Math.max(1, Math.ceil(totalCount / perPage));
}

export function paginate(currentPage: number, totalCount: number, perPage: number = ITEMS_PER_PAGE): Pagination {
  const totalPages = lastPage(totalCount, perPage);
  let start = Math.max(1, currentPage - Math.floor(MAX_VISIBLE / 2));
  const end = Math.min(totalPages, start + MAX_VISIBLE - 1);
  if (end - start + 1 < MAX_VISIBLE) {
    start = Math.max(1, end - MAX_VISIBLE + 1);
  }
  const pages: Array<number> = [];
  for (let page = start; page <= end; page++) {
    pages.push(page);
  }
  return {
    currentPage,
    totalPages,
    pages,
    startItem: (currentPage - 1) * perPage + 1,
    endItem: Math.min(currentPage * perPage, totalCount),
  };
}

/** ページの URL。1 ページ目には page を付けない */
export function pageUrl(basePath: string, params: URLSearchParams, page: number): string {
  const query = new URLSearchParams(params);
  query.delete("page");
  if (page > 1) {
    query.set("page", String(page));
  }
  const text = query.toString();
  return text ? `${basePath}?${text}` : basePath;
}
