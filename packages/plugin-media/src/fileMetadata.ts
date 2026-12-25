/**
 * @stufftr/plugin-media - Removing a photo's or a video's metadata without re-encoding it (#776):
 * where it was taken or recorded, the camera, the author. The format is read from the bytes, not
 * the file's type. Pure functions over bytes; anything they can't read comes back unchanged.
 *
 * - JPEG: its EXIF and XMP segments (`stripJpegMetadata`, the orientation kept)
 * - PNG: its `eXIf` chunk and its text chunks (`tEXt`, `zTXt`, `iTXt`: XMP, comments)
 * - WebP: its `EXIF` and `XMP ` chunks, with the RIFF size and the `VP8X` flags fixed
 * - MP4 / MOV / HEIC / AVIF: `stripBmffMetadata` (`bmffMetadata.ts`)
 */

import { stripBmffMetadata } from './bmffMetadata';
import { stripJpegMetadata } from './exif';

export interface Stripped {
  bytes: Uint8Array;
  /** Whether there was any metadata to remove */
  removed: boolean;
}

const unchanged = (bytes: Uint8Array): Stripped => ({ bytes, removed: false });

const fourCc = (bytes: Uint8Array, at: number): string =>
  String.fromCharCode(...bytes.subarray(at, at + 4));

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** PNG chunks that hold metadata: EXIF, and text (XMP is an `iTXt`) */
const PNG_METADATA = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt']);

export const isPng = (bytes: Uint8Array): boolean =>
  PNG_SIGNATURE.every((byte, i) => bytes[i] === byte);

/** The PNG without its EXIF and text chunks */
export function stripPngMetadata(bytes: Uint8Array): Stripped {
  if (!isPng(bytes)) return unchanged(bytes);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const kept: Uint8Array[] = [bytes.subarray(0, 8)];
  let removed = false;
  let at = 8;
  while (at + 12 <= bytes.length) {
    const end = at + 12 + view.getUint32(at);
    if (end > bytes.length) return unchanged(bytes);
    const type = fourCc(bytes, at + 4);
    if (PNG_METADATA.has(type)) removed = true;
    else kept.push(bytes.subarray(at, end));
    at = end;
    if (type === 'IEND') break;
  }
  if (!removed) return unchanged(bytes);
  kept.push(bytes.subarray(at));
  return { bytes: concat(kept), removed };
}

export const isWebp = (bytes: Uint8Array): boolean =>
  bytes.length >= 12 && fourCc(bytes, 0) === 'RIFF' && fourCc(bytes, 8) === 'WEBP';

/** `VP8X` flags of the chunks it removes: EXIF, XMP */
const VP8X_EXIF = 0x08;
const VP8X_XMP = 0x04;

/** The WebP without its EXIF and XMP chunks */
export function stripWebpMetadata(bytes: Uint8Array): Stripped {
  if (!isWebp(bytes)) return unchanged(bytes);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const kept: Uint8Array[] = [];
  let removed = false;
  let at = 12;
  while (at + 8 <= bytes.length) {
    const size = view.getUint32(at + 4, true);
    const end = Math.min(bytes.length, at + 8 + size + (size % 2));
    if (at + 8 + size > bytes.length) return unchanged(bytes);
    const type = fourCc(bytes, at);
    if (type === 'EXIF' || type === 'XMP ') removed = true;
    else kept.push(bytes.subarray(at, end));
    at = end;
  }
  if (!removed) return unchanged(bytes);
  const out = concat([bytes.subarray(0, 12), ...kept]);
  const outView = new DataView(out.buffer);
  outView.setUint32(4, out.length - 8, true);
  if (fourCc(out, 12) === 'VP8X' && out.length > 20) {
    out[20] = (out[20] ?? 0) & ~(VP8X_EXIF | VP8X_XMP);
  }
  return { bytes: out, removed };
}

/**
 * The file's bytes without their metadata, whatever the format of those it handles (JPEG, PNG,
 * WebP, MP4, MOV, HEIC, AVIF); others unchanged
 */
export function stripFileMetadata(bytes: Uint8Array): Stripped {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return stripJpegMetadata(bytes);
  if (isPng(bytes)) return stripPngMetadata(bytes);
  if (isWebp(bytes)) return stripWebpMetadata(bytes);
  return stripBmffMetadata(bytes);
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}
