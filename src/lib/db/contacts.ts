// お問い合わせの読み書き。

import type { Db } from "#/lib/db/client.ts";
import { contacts } from "#/lib/db/schema/index.ts";
import type { ContactInput } from "#/lib/contact.ts";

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
