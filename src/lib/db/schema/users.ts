import { check, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { createdAt, oneOf, updatedAt } from "#/lib/db/schema/columns.ts";

export const USER_ROLES = ["user", "admin"] as const;

/**
 * 会員。id は旧版（Supabase）の UUID をそのまま使う（レビューとお気に入りのつながりを保つため）。
 * ログインの仕組み（Better Auth。src/lib/auth.ts）も、この表を会員の表として使う（名前は displayName に読み替える）。
 * role は旧版から持ってきた値。管理画面に入れるかどうかは Access が決めるので、いまは使っていない
 */
export const users = sqliteTable(
  "users",
  {
    id: text("id").primaryKey(),
    email: text("email").notNull().unique(),
    /** メールアドレスが本人のものと確かめてあるか（メールのコードか、Google で入ると true になる） */
    emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
    displayName: text("display_name"),
    bio: text("bio"),
    /** プロフィール画像の R2 のキー */
    profileImageKey: text("profile_image_key"),
    /** Google のプロフィール画像の URL（Better Auth が入れる）。サイトの中では使っていない */
    image: text("image"),
    role: text("role", { enum: USER_ROLES }).notNull().default("user"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [check("users_role_check", oneOf(table.role, USER_ROLES))],
);

export type User = typeof users.$inferSelect;
