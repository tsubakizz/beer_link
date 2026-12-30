// お問い合わせの読み書き。

import { count, desc, eq } from "drizzle-orm";
import type { ContactListQuery, ContactStatus } from "#/lib/admin.ts";
import type { ContactInput } from "#/lib/contact.ts";
import type { Submitter } from "#/lib/db/admin.ts";
import type { Db } from "#/lib/db/client.ts";
import { contacts, users, type Contact } from "#/lib/db/schema/index.ts";
import { ITEMS_PER_PAGE } from "#/lib/pagination.ts";

/** お問い合わせを 1 件保存する。submittedBy は、ログインしている会員の id（していなければ null） */
export async function createContact(db: Db, input: ContactInput, submittedBy: string | null = null): Promise<number> {
  const [row] = await db
    .insert(contacts)
    .values({ ...input, submittedBy, status: "pending" })
    .returning({ id: contacts.id });
  if (!row) {
    throw new Error("お問い合わせを保存できなかった");
  }
  return row.id;
}

/** 管理画面に出すお問い合わせ。submitter は、ログインして送った会員 */
export type AdminContact = { contact: Contact; submitter: Submitter | null };

/** 管理画面の一覧。その状態のものを、新しい順で、1 ページ分 */
export async function listContacts(db: Db, query: ContactListQuery): Promise<{ contacts: Array<AdminContact>; totalCount: number }> {
  const where = eq(contacts.status, query.status);
  const [total] = await db.select({ value: count() }).from(contacts).where(where);
  const rows = await db
    .select({ contact: contacts, submitter: { displayName: users.displayName, email: users.email } })
    .from(contacts)
    .leftJoin(users, eq(contacts.submittedBy, users.id))
    .where(where)
    .orderBy(desc(contacts.createdAt), desc(contacts.id))
    .limit(ITEMS_PER_PAGE)
    .offset((query.page - 1) * ITEMS_PER_PAGE);
  return { contacts: rows, totalCount: total?.value ?? 0 };
}

/** 状態ごとの件数（管理画面のタブに出す） */
export async function countContacts(db: Db): Promise<Record<ContactStatus, number>> {
  const rows = await db.select({ status: contacts.status, value: count() }).from(contacts).groupBy(contacts.status);
  const counts: Record<ContactStatus, number> = { pending: 0, read: 0, replied: 0, closed: 0 };
  for (const row of rows) {
    counts[row.status] = row.value;
  }
  return counts;
}

export async function setContactStatus(db: Db, id: number, status: ContactStatus): Promise<void> {
  await db.update(contacts).set({ status }).where(eq(contacts.id, id));
}

/** 管理者メモを書き換える。空にするなら null */
export async function setContactNote(db: Db, id: number, note: string | null): Promise<void> {
  await db.update(contacts).set({ adminNote: note }).where(eq(contacts.id, id));
}
