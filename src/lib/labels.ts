// 表に入れてある値の、日本語での呼び方。ページ、管理画面のフォーム、集めたデータのファイル（data/）が、同じものを使う。

import type { Availability, OperatingStatus } from "#/lib/db/schema/columns.ts";

/** ビールの提供の別 */
export const AVAILABILITY_LABELS = {
  regular: "定番",
  seasonal: "季節",
  limited: "限定",
  discontinued: "終売",
} as const satisfies Record<Availability, string>;

/** ブルワリーの営業の状態 */
export const OPERATING_STATUS_LABELS = {
  open: "営業中",
  closed: "閉業",
} as const satisfies Record<OperatingStatus, string>;
