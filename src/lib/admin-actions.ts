// 管理画面のページが受ける POST の中身：一覧の行のボタン（確認・削除）、画像つきの保存、お問い合わせの操作。
// D1 と R2 を引数で受け取る（ページからは db()・env.MEDIA を渡す。テストからも同じように呼べる）。

import { ADMIN_NOTE_MAX, contactStatus } from "#/lib/admin.ts";
import type { DeleteResult, SaveResult } from "#/lib/db/admin.ts";
import type { Db } from "#/lib/db/client.ts";
import { setContactNote, setContactStatus } from "#/lib/db/contacts.ts";
import { positiveId } from "#/lib/query.ts";
import { type ImageCategory, readImage, storeImage } from "#/lib/uploads.ts";

/** 管理画面から上げた画像の、キーの「持ち主」の所に入れる名前（会員が上げた画像は、会員の id） */
export const ADMIN_IMAGE_OWNER = "admin";

const UNREADABLE = "操作を読み取れませんでした。もう一度お試しください";

const text = (value: unknown): string => (typeof value === "string" ? value : "");

/** 一覧の行のボタンが呼ぶもの（表ごとに違う） */
export type RowActions = {
  /** 確認済みにする */
  approve(id: number): Promise<void>;
  /** 消す */
  remove(id: number): Promise<DeleteResult>;
};

/**
 * 一覧の行のボタン（確認・削除）の POST を受ける。済んだら null、できなければ、画面に出す理由。
 * 消せたら、付いていた画像を R2 からも消す
 */
export async function runRowAction(form: FormData, actions: RowActions, bucket: R2Bucket): Promise<string | null> {
  const id = positiveId(text(form.get("id")));
  const action = form.get("action");
  if (id === null) {
    return UNREADABLE;
  }
  if (action === "approve") {
    await actions.approve(id);
    return null;
  }
  if (action !== "delete") {
    return UNREADABLE;
  }
  const result = await actions.remove(id);
  if (!result.ok) {
    return result.error;
  }
  if (result.imageKey) {
    await bucket.delete(result.imageKey);
  }
  return null;
}

/**
 * 保存のあとに、画像が付いているか：新しい画像を選んだか、いまの画像（currentKey）を外さないか。
 * 読み方は、下の saveWithImage と同じ（image の欄と、remove_image）
 */
export function willHaveImage(form: FormData, currentKey: string | null): boolean {
  const upload = form.get("image");
  if (upload instanceof File && upload.size > 0) {
    return true;
  }
  return currentKey !== null && !form.get("remove_image");
}

/**
 * フォームの画像（image の欄）を R2 に置いてから、save を呼ぶ。
 * save に渡すキー：新しい画像があれば、そのキー。「この画像を外す」（remove_image）なら null。どちらでもなければ undefined（そのまま）。
 * 保存できなければ、置いたばかりの画像を消す。保存できたら、前の画像（currentKey）を消す
 */
export async function saveWithImage(
  form: FormData,
  bucket: R2Bucket,
  category: ImageCategory,
  currentKey: string | null,
  save: (imageKey: string | null | undefined) => Promise<SaveResult>,
): Promise<SaveResult> {
  const image = await readImage(form.get("image"));
  if (!image.ok) {
    return image;
  }
  const newKey = image.image ? await storeImage(bucket, category, ADMIN_IMAGE_OWNER, image.image) : null;
  const imageKey = newKey ?? (form.get("remove_image") ? null : undefined);
  let result: SaveResult;
  try {
    result = await save(imageKey);
  } catch (error) {
    if (newKey) {
      await bucket.delete(newKey);
    }
    throw error;
  }
  if (!result.ok) {
    if (newKey) {
      await bucket.delete(newKey);
    }
    return result;
  }
  if (imageKey !== undefined && currentKey) {
    await bucket.delete(currentKey);
  }
  return result;
}

/** お問い合わせのカードのボタン（状態を変える・管理者メモを保存する）の POST を受ける。済んだら null、できなければ理由 */
export async function runContactAction(form: FormData, db: Db): Promise<string | null> {
  const id = positiveId(text(form.get("id")));
  const action = form.get("action");
  if (id === null) {
    return UNREADABLE;
  }
  if (action === "status") {
    const status = contactStatus(form.get("status"));
    if (status === null) {
      return UNREADABLE;
    }
    await setContactStatus(db, id, status);
    return null;
  }
  if (action === "note") {
    const note = text(form.get("note")).replace(/\r\n?/g, "\n").trim();
    if (note.length > ADMIN_NOTE_MAX) {
      return `管理者メモは${ADMIN_NOTE_MAX}文字以内で入力してください`;
    }
    await setContactNote(db, id, note || null);
    return null;
  }
  return UNREADABLE;
}
