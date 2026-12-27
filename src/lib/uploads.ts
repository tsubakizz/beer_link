// 会員が上げる画像（レビューの写真、ビールの写真など）の確かめと、R2 への保存。
// 種類は、ファイルの名前や申告ではなく、中身の先頭（マジックナンバー）で決める。

export const IMAGE_MAX_BYTES = 8 * 1024 * 1024;

export type ImageCategory = "reviews" | "beers" | "breweries" | "profiles";

export type UploadedImage = {
  bytes: ArrayBuffer;
  contentType: "image/jpeg" | "image/png" | "image/webp";
  extension: "jpg" | "png" | "webp";
};

export type ImageResult = { ok: true; image: UploadedImage | null } | { ok: false; error: string };

function sniff(bytes: Uint8Array): Pick<UploadedImage, "contentType" | "extension"> | null {
  const starts = (...signature: Array<number>) => signature.every((byte, index) => bytes[index] === byte);
  if (starts(0xff, 0xd8, 0xff)) {
    return { contentType: "image/jpeg", extension: "jpg" };
  }
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) {
    return { contentType: "image/png", extension: "png" };
  }
  // RIFF....WEBP
  if (starts(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) {
    return { contentType: "image/webp", extension: "webp" };
  }
  return null;
}

/**
 * フォームの画像の欄を読む。選ばれていなければ image は null。
 * JPEG・PNG・WebP で、大きさが上限までのものだけを通す
 */
export async function readImage(value: unknown): Promise<ImageResult> {
  if (!(value instanceof File) || value.size === 0) {
    return { ok: true, image: null };
  }
  if (value.size > IMAGE_MAX_BYTES) {
    return { ok: false, error: `画像は ${IMAGE_MAX_BYTES / 1024 / 1024}MB までにしてください` };
  }
  const bytes = await value.arrayBuffer();
  const kind = sniff(new Uint8Array(bytes.slice(0, 12)));
  if (!kind) {
    return { ok: false, error: "画像は JPEG・PNG・WebP のどれかにしてください" };
  }
  return { ok: true, image: { bytes, ...kind } };
}

/** R2 のキーを作る。人が付けたファイル名は使わない */
export function imageKey(category: ImageCategory, ownerId: string, extension: string, id: string = crypto.randomUUID()): string {
  const owner = ownerId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64);
  return `${category}/${owner}/${id}.${extension}`;
}

/** 画像を R2 に置いて、キーを返す */
export async function storeImage(bucket: R2Bucket, category: ImageCategory, ownerId: string, image: UploadedImage): Promise<string> {
  const key = imageKey(category, ownerId, image.extension);
  await bucket.put(key, image.bytes, { httpMetadata: { contentType: image.contentType, cacheControl: "public, max-age=31536000, immutable" } });
  return key;
}
