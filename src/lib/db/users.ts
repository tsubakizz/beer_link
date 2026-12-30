// 会員の読み書き。

import { eq } from "drizzle-orm";
import type { Db } from "#/lib/db/client.ts";
import { users, type User } from "#/lib/db/schema/index.ts";

export const BIO_MAX = 500;

export async function getUser(db: Db, id: string): Promise<User | null> {
  const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return user ?? null;
}

export async function updateProfile(db: Db, id: string, profile: { displayName: string | null; bio: string | null }): Promise<void> {
  await db.update(users).set(profile).where(eq(users.id, id));
}
