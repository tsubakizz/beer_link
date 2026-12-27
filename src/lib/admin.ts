// 管理画面で共通に使うもの：メニュー、状態の呼び名、一覧の ? の後ろの読み方。呼び名は旧版と同じ。

import { REVIEW_STATUSES, type ReviewStatus } from "#/lib/db/schema/columns.ts";
import { CONTACT_STATUSES } from "#/lib/db/schema/requests.ts";
import { keyword, pageNumber } from "#/lib/query.ts";

/** 管理画面のメニュー */
export const ADMIN_NAV = [
  { href: "/admin", label: "ダッシュボード" },
  { href: "/admin/beers", label: "ビール管理" },
  { href: "/admin/styles", label: "スタイル管理" },
  { href: "/admin/breweries", label: "ブルワリー管理" },
  { href: "/admin/contacts", label: "お問い合わせ" },
] as const;

/** 状態（申請中・公開・却下）の、管理画面での呼び名 */
export const STATUS_LABELS = { pending: "未確認", approved: "確認済み", rejected: "却下" } as const satisfies Record<ReviewStatus, string>;

export const STATUS_BADGES = {
  pending: "badge-warning",
  approved: "badge-success",
  rejected: "badge-error",
} as const satisfies Record<ReviewStatus, string>;

/** 状態として読めれば、その値。読めなければ null */
export function reviewStatus(value: unknown): ReviewStatus | null {
  return REVIEW_STATUSES.find((status) => status === value) ?? null;
}

/** 一覧（ビール・ブルワリー・スタイル）の絞り込み。status が null なら、すべて */
export type AdminListQuery = { status: ReviewStatus | null; q: string | null; page: number };

export function readAdminListQuery(params: URLSearchParams): AdminListQuery {
  return { status: reviewStatus(params.get("status")), q: keyword(params.get("q")), page: pageNumber(params.get("page")) };
}

/** 一覧の絞り込みを、? の後ろにする。page は含めない（タブとページ送りが足す） */
export function adminListParams({ status, q }: Pick<AdminListQuery, "status" | "q">): URLSearchParams {
  const params = new URLSearchParams();
  if (status) {
    params.set("status", status);
  }
  if (q) {
    params.set("q", q);
  }
  return params;
}

export type ContactStatus = (typeof CONTACT_STATUSES)[number];

export const CONTACT_STATUS_LABELS = {
  pending: "未対応",
  read: "確認済み",
  replied: "返信済み",
  closed: "完了",
} as const satisfies Record<ContactStatus, string>;

export const CONTACT_STATUS_BADGES = {
  pending: "badge-warning",
  read: "badge-info",
  replied: "badge-success",
  closed: "badge-neutral",
} as const satisfies Record<ContactStatus, string>;

/** その状態のお問い合わせが 1 件もないときの文言 */
export const CONTACT_EMPTY_TEXTS = {
  pending: "未対応の問い合わせはありません",
  read: "確認済みの問い合わせはありません",
  replied: "返信済みの問い合わせはありません",
  closed: "完了した問い合わせはありません",
} as const satisfies Record<ContactStatus, string>;

export function contactStatus(value: unknown): ContactStatus | null {
  return CONTACT_STATUSES.find((status) => status === value) ?? null;
}

/** 管理者メモの長さ */
export const ADMIN_NOTE_MAX = 2000;

export type ContactTransition = { status: ContactStatus; label: string; className: string };

/**
 * いまの状態から押せるボタン。旧版と同じ：未対応 →「確認済み」、未対応・確認済み →「返信済み」、完了のほか →「完了」。
 * 旧版になかった「未対応に戻す」を足した（押し間違えたときに、戻せなかった）
 */
export function contactTransitions(status: ContactStatus): Array<ContactTransition> {
  const transitions: Array<ContactTransition> = [];
  if (status === "pending") {
    transitions.push({ status: "read", label: CONTACT_STATUS_LABELS.read, className: "btn-info" });
  }
  if (status === "pending" || status === "read") {
    transitions.push({ status: "replied", label: CONTACT_STATUS_LABELS.replied, className: "btn-success" });
  }
  if (status !== "closed") {
    transitions.push({ status: "closed", label: CONTACT_STATUS_LABELS.closed, className: "btn-neutral btn-outline" });
  }
  if (status !== "pending") {
    transitions.push({ status: "pending", label: "未対応に戻す", className: "btn-ghost" });
  }
  return transitions;
}

/** お問い合わせの一覧の絞り込み。開いたときは、未対応 */
export type ContactListQuery = { status: ContactStatus; page: number };

export function readContactListQuery(params: URLSearchParams): ContactListQuery {
  return { status: contactStatus(params.get("status")) ?? "pending", page: pageNumber(params.get("page")) };
}

/** 「メールで返信」のリンク。宛先の @ はそのまま残す（%40 のままでは宛先を読めないメールソフトがある） */
export function replyMailto(email: string, subject: string): string {
  const to = encodeURIComponent(email).replace(/%40/g, "@");
  return `mailto:${to}?subject=${encodeURIComponent(`Re: ${subject}`)}`;
}
