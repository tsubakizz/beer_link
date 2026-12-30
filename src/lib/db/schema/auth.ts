// ログインの仕組み（Better Auth）が使う表。列の並びは Better Auth の決まり（https://www.better-auth.com/docs/concepts/database）。
// 会員そのものは users（users.ts）。ここは、ログインの状態・つないだ外のアカウント・メールのコード。

import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { createdAt, updatedAt } from "#/lib/db/schema/columns.ts";
import { users } from "#/lib/db/schema/users.ts";

const userId = () =>
  text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });

/** ログインの状態。クッキーに入っているのは token */
export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: userId(),
  },
  (table) => [index("sessions_user_id_idx").on(table.userId)],
);

/** 会員につないだ外のアカウント（Google）。パスワードは使わないので、password はいつも空 */
export const accounts = sqliteTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: userId(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: integer("access_token_expires_at", { mode: "timestamp" }),
    refreshTokenExpiresAt: integer("refresh_token_expires_at", { mode: "timestamp" }),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("accounts_user_id_idx").on(table.userId)],
);

/** メールに送ったコードと、Google へ行って帰ってくるまでの控え。期限が来たら使えない */
export const verifications = sqliteTable(
  "verifications",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("verifications_identifier_idx").on(table.identifier)],
);

/**
 * ログインのコードを、どのメールアドレスに、いつ送ったか。同じ宛先に続けて送らないための控えで、Better Auth の表ではない
 * （verifications の行は、コードを 3 回間違えると消えるので、「送ったばかりか」の判断には使えない）。
 * 残るのは直近の分だけ（次に誰かがコードを送るときに、済んだものを消す。src/lib/db/login-codes.ts）
 */
export const loginCodeSends = sqliteTable("login_code_sends", {
  email: text("email").primaryKey(),
  sentAt: integer("sent_at", { mode: "timestamp" }).notNull(),
});
