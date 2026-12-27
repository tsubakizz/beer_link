import { check, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { createdAt, oneOf, updatedAt } from "#/lib/db/schema/columns.ts";

export const USER_ROLES = ["user", "admin"] as const;

/**
 * 会員。id は旧版（Supabase）の UUID をそのまま使う（レビューとお気に入りのつながりを保つため）。
 * ログインの仕組み（Better Auth）を入れるときに、この表に合わせる。
 * role は旧版から持ってきた値。管理画面に入れるかどうかは Access が決めるので、いまは使っていない
 */
export const users = sqliteTable(
  "users",
  {
    id: text("id").primaryKey(),
    email: text("email").notNull().unique(),
    displayName: text("display_name"),
    bio: text("bio"),
    /** プロフィール画像の R2 のキー */
    profileImageKey: text("profile_image_key"),
    role: text("role", { enum: USER_ROLES }).notNull().default("user"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [check("users_role_check", oneOf(table.role, USER_ROLES))],
);

export type User = typeof users.$inferSelect;
