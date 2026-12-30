// マイページのプロフィールのフォームの入力の確かめ。

import { BIO_MAX } from "#/lib/db/users.ts";
import { DISPLAY_NAME_MAX } from "#/lib/login.ts";

export type ProfileInput = { displayName: string | null; bio: string | null };

export type ProfileFormResult = { ok: true; input: ProfileInput } | { ok: false; error: string };

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

export function parseProfileForm(form: FormData): ProfileFormResult {
  const displayName = text(form.get("display_name"));
  const bio = text(form.get("bio"));
  if (displayName.length > DISPLAY_NAME_MAX) {
    return { ok: false, error: `表示名は${DISPLAY_NAME_MAX}文字以内で入力してください` };
  }
  if (bio.length > BIO_MAX) {
    return { ok: false, error: `自己紹介は${BIO_MAX}文字以内で入力してください` };
  }
  return { ok: true, input: { displayName: displayName || null, bio: bio || null } };
}
