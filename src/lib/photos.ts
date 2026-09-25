import sharp from "sharp";
import { Binary } from "mongodb";
import { database, transaction } from "./database";
import { KeepsakeError } from "./keepsake-errors";
import type { MemoryPhoto } from "./types";

export const MAX_PHOTO_BYTES = 3_000_000;
type PhotoDocument = MemoryPhoto & {
  _id: string;
  data: Binary;
  createdAt: Date;
  expiresAt?: Date;
  stickerId?: string;
};

export async function preparePhoto(input: Buffer) {
  try {
    const image = sharp(input, { limitInputPixels: 25_000_000, animated: false });
    const metadata = await image.metadata();
    if (
      !metadata.format ||
      !["jpeg", "png", "webp"].includes(metadata.format) ||
      (metadata.pages || 1) > 1
    )
      throw new Error("Unsupported image");
    // Re-encoding strips EXIF (including location) and never stores executable SVGs.
    const output = await image
      .rotate()
      .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
    if (output.data.length > 1_500_000) throw new Error("Image too large");
    return { data: output.data, width: output.info.width, height: output.info.height };
  } catch {
    throw new KeepsakeError(
      400,
      "Choose a still JPG, PNG, or WebP photo. Try a smaller image if it cannot be opened.",
    );
  }
}
export async function savePhoto(id: string, input: Buffer): Promise<MemoryPhoto> {
  const store = await database();
  const photos = store.db.collection<PhotoDocument>("photos");
  const existing = await photos.findOne({ _id: id }, { projection: { data: 0 } });
  if (existing) return { id, width: existing.width, height: existing.height };
  const image = await preparePhoto(input);
  const photo = { id, width: image.width, height: image.height };
  await photos.updateOne(
    { _id: id },
    {
      $setOnInsert: {
        ...photo,
        data: new Binary(image.data),
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    },
    { upsert: true },
  );
  return photo;
}
export async function readPhoto(id: string, owner: boolean) {
  const photo = await (
    await database()
  ).db
    .collection<PhotoDocument>("photos")
    .findOne({ _id: id });
  if (!photo || (!photo.stickerId && (!owner || !photo.expiresAt || photo.expiresAt <= new Date())))
    throw new KeepsakeError(404, "This photo is no longer available.");
  return photo;
}
export async function setStickerPhoto(stickerId: string, photoId: string | null) {
  const store = await database();
  await transaction(store, async (session) => {
    const sticker = await store.stickers.findOne({ _id: stickerId }, { session });
    if (!sticker) throw new KeepsakeError(404, "This moment could not be found.");
    if ((sticker.photo?.id || null) === photoId) return;
    const photos = store.db.collection<PhotoDocument>("photos");
    let photo: MemoryPhoto | undefined;
    if (photoId) {
      const stored = await photos.findOneAndUpdate(
        { _id: photoId, stickerId: { $exists: false }, expiresAt: { $gt: new Date() } },
        { $set: { stickerId }, $unset: { expiresAt: "" } },
        { session, returnDocument: "after" },
      );
      if (!stored)
        throw new KeepsakeError(409, "That photo is no longer available. Please choose it again.");
      photo = { id: stored.id, width: stored.width, height: stored.height };
    }
    await store.stickers.updateOne(
      { _id: stickerId },
      photo ? { $set: { photo } } : { $unset: { photo: "" } },
      { session },
    );
    if (sticker.photo) await photos.deleteOne({ _id: sticker.photo.id }, { session });
  });
}
