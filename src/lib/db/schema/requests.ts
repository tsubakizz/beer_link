import { check, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { createdAt, oneOf, REVIEW_STATUSES, serialId, updatedAt } from "#/lib/db/schema/columns.ts";
import { users } from "#/lib/db/schema/users.ts";

/** お問い合わせの状態：未読・既読・返信済み・完了 */
export const CONTACT_STATUSES = ["pending", "read", "replied", "closed"] as const;

/** お問い合わせ。ログインしていない人からも受ける */
export const contacts = sqliteTable(
  "contacts",
  {
    id: serialId(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    subject: text("subject").notNull(),
    message: text("message").notNull(),
    status: text("status", { enum: CONTACT_STATUSES }).notNull().default("pending"),
    submittedBy: text("submitted_by").references(() => users.id),
    adminNote: text("admin_note"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [check("contacts_status_check", oneOf(table.status, CONTACT_STATUSES))],
);

/** ビアスタイルの追加の申請 */
export const beerStyleRequests = sqliteTable(
  "beer_style_requests",
  {
    id: serialId(),
    name: text("name").notNull(),
    description: text("description"),
    submittedBy: text("submitted_by")
      .notNull()
      .references(() => users.id),
    status: text("status", { enum: REVIEW_STATUSES }).notNull().default("pending"),
    adminNote: text("admin_note"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [check("beer_style_requests_status_check", oneOf(table.status, REVIEW_STATUSES))],
);

export type Contact = typeof contacts.$inferSelect;
export type BeerStyleRequest = typeof beerStyleRequests.$inferSelect;
