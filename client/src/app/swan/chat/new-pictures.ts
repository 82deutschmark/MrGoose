/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Makes a picture ready to go with a message. PNG and JPEG go out byte for byte unless they are very big; every other kind the
 *          browser can open is drawn anew as PNG or JPEG, the two that all model servers read.
 * SRP/DRY check: Pass - ChatPicture.swift. What a file is comes from its first bytes, not from its name. Keeping the bytes on disk is
 *          electron/swan/pictures.cjs.
 */
export type PictureType = 'image/png' | 'image/jpeg';
/** In the message box, not sent yet. */
export interface NewPicture { id: string; name: string; bytes: Uint8Array<ArrayBuffer>; type: PictureType; }

export const MOST_PICTURES = 8;
/** Longest side after shrinking. Models scale pictures down to about this or less anyway. */
const LONGEST_SIDE = 2048;
/** Above this a picture is shrunk. It leaves room for several in one message. */
export const MOST_BYTES = 5_000_000;

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], JPEG = [0xff, 0xd8, 0xff];

export function pictureType(bytes: Uint8Array): PictureType | null {
  const begins = (mark: number[]) => mark.every((byte, at) => bytes[at] === byte);
  return begins(PNG) ? 'image/png' : begins(JPEG) ? 'image/jpeg' : null;
}

export function shrunkSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, LONGEST_SIDE / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Throws a sentence for the operator. */
export async function newPicture(file: File): Promise<NewPicture> {
  const name = file.name || 'Picture', id = crypto.randomUUID();
  const bytes = await file.arrayBuffer().then(data => new Uint8Array(data), () => { throw new Error(`${name} could not be read.`); });
  const type = pictureType(bytes);
  if (type && bytes.length <= MOST_BYTES) return { id, name, bytes, type };
  // Turned the right way up, as a camera's own mark says.
  const image = await createImageBitmap(new Blob([bytes], { type: type ?? file.type }), { imageOrientation: 'from-image' })
    .catch(() => { throw new Error(`${name} could not be opened as a picture.`); });
  try {
    // PNG keeps small letters sharp and see-through parts see-through. JPEG is for photos, which are huge as PNG.
    const sharp = type === 'image/jpeg' ? null : await written(image, 'image/png');
    if (sharp && sharp.length <= MOST_BYTES) return { id, name, bytes: sharp, type: 'image/png' };
    const small = await written(image, 'image/jpeg');
    if (small && small.length <= MOST_BYTES) return { id, name, bytes: small, type: 'image/jpeg' };
    throw new Error(`${name} could not be made ready to send.`);
  } finally { image.close(); }
}

async function written(image: ImageBitmap, type: PictureType): Promise<Uint8Array<ArrayBuffer> | null> {
  const { width, height } = shrunkSize(image.width, image.height), canvas = new OffscreenCanvas(width, height), pen = canvas.getContext('2d');
  if (!pen) return null;
  // A JPEG has no see-through parts; without this they would turn black.
  if (type === 'image/jpeg') { pen.fillStyle = 'white'; pen.fillRect(0, 0, width, height); }
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(image, 0, 0, width, height);
  try { return new Uint8Array(await (await canvas.convertToBlob({ type, quality: 0.9 })).arrayBuffer()); } catch { return null; }
}
