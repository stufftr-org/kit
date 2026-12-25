/**
 * @stufftr/plugin-media - The metadata of ISO media files (MP4, MOV, HEIC, AVIF) removed in place
 * (#776): every box keeps its size and place, so the offsets into the media data stay right and
 * nothing is re-encoded.
 *
 * - A video's user data and metadata (`udta`, `meta` of the movie and its tracks: QuickTime's
 *   `©xyz` and `com.apple.quicktime.location.ISO6709`, the camera) and XMP (`uuid`) become `free`
 *   boxes, which players skip.
 * - A HEIF image's (HEIC, AVIF) `Exif` and XMP items are zeroed where they are stored; the
 *   image's own items and properties (its rotation is `irot`) stay.
 *
 * `bmffMetadataEdits` says what to overwrite, so a large video is patched (a `Blob` of slices)
 * without a copy; `stripBmffMetadata` applies them to a copy of the bytes.
 */

import type { Stripped } from './fileMetadata';

/** Bytes to write at an offset of the file */
export interface ByteEdit {
  at: number;
  bytes: Uint8Array;
}

interface Box {
  type: string;
  start: number;
  /** Where its content starts */
  body: number;
  end: number;
}

const FREE = new Uint8Array([0x66, 0x72, 0x65, 0x65]);
/** Adobe's XMP `uuid` box */
const XMP_UUID = 'be7acfcb97a942e89c71999491e3afac';

const fourCc = (bytes: Uint8Array, at: number): string =>
  String.fromCharCode(...bytes.subarray(at, at + 4));

/** The boxes in `[from, to)`; undefined when they don't fit (not a file this reads) */
function boxesIn(view: DataView, bytes: Uint8Array, from: number, to: number): Box[] | undefined {
  const boxes: Box[] = [];
  let at = from;
  while (at + 8 <= to) {
    const size32 = view.getUint32(at);
    let body = at + 8;
    let size = size32;
    if (size32 === 1) {
      if (at + 16 > to) return undefined;
      size = Number(view.getBigUint64(at + 8));
      body = at + 16;
    } else if (size32 === 0) size = to - at;
    const end = at + size;
    if (size < body - at || end > to) return undefined;
    boxes.push({ type: fourCc(bytes, at + 4), start: at, body, end });
    at = end;
  }
  return boxes;
}

/** Reads an unsigned number of `size` bytes (0, 2, 4 or 8) */
const readSized = (view: DataView, at: number, size: number): number => {
  if (size === 0) return 0;
  if (size === 2) return view.getUint16(at);
  if (size === 4) return view.getUint32(at);
  return Number(view.getBigUint64(at));
};

/** A null-terminated string at `at`, read up to `end`; where it ends */
const cString = (bytes: Uint8Array, at: number, end: number): [string, number] => {
  const found = bytes.indexOf(0, at);
  const stop = found === -1 || found > end ? end : found;
  return [String.fromCharCode(...bytes.subarray(at, stop)), stop + 1];
};

/** An `infe` box's item: its id, and whether it is metadata (`Exif`, XMP as `mime` RDF) */
function infeItem(
  view: DataView,
  bytes: Uint8Array,
  infe: Box
): { id: number; metadata: boolean } | undefined {
  const version = bytes[infe.body] ?? 0;
  if (infe.type !== 'infe' || version < 2) return undefined;
  const wide = version > 2;
  const id = wide ? view.getUint32(infe.body + 4) : view.getUint16(infe.body + 4);
  const typeAt = infe.body + 4 + (wide ? 4 : 2) + 2;
  const type = fourCc(bytes, typeAt);
  if (type === 'Exif') return { id, metadata: true };
  if (type !== 'mime') return { id, metadata: false };
  const [, contentAt] = cString(bytes, typeAt + 4, infe.end);
  const [contentType] = cString(bytes, contentAt, infe.end);
  return { id, metadata: /xmp|rdf\+xml/i.test(contentType) };
}

/** The ids of a HEIF `iinf`'s items that are metadata */
function metadataItems(view: DataView, bytes: Uint8Array, iinf: Box): Set<number> {
  const first = iinf.body + 4 + ((bytes[iinf.body] ?? 0) === 0 ? 2 : 4);
  const items = (boxesIn(view, bytes, first, iinf.end) ?? []).map((b) => infeItem(view, bytes, b));
  return new Set(items.flatMap((item) => (item?.metadata ? [item.id] : [])));
}

/** How an `iloc` writes its numbers */
interface IlocLayout {
  version: number;
  offsetSize: number;
  lengthSize: number;
  baseSize: number;
  indexSize: number;
}

/** One `iloc` item at `at`: its id, how it is stored, its extents, and where the next starts */
function ilocItem(
  view: DataView,
  at: number,
  layout: IlocLayout
): { id: number; method: number; extents: [number, number][]; next: number } {
  const { version, offsetSize, lengthSize, baseSize, indexSize } = layout;
  const id = version < 2 ? view.getUint16(at) : view.getUint32(at);
  let next = at + (version < 2 ? 2 : 4);
  const method = version === 1 || version === 2 ? view.getUint16(next) & 0x0f : 0;
  next += (version === 1 || version === 2 ? 2 : 0) + 2; // construction method, data reference
  const base = readSized(view, next, baseSize);
  next += baseSize;
  const count = view.getUint16(next);
  next += 2;
  const extents: [number, number][] = [];
  for (let e = 0; e < count; e++) {
    next += indexSize;
    const offset = readSized(view, next, offsetSize);
    const length = readSized(view, next + offsetSize, lengthSize);
    next += offsetSize + lengthSize;
    extents.push([base + offset, length]);
  }
  return { id, method, extents, next };
}

/** An `iloc`'s layout: how it writes its numbers, read from its header */
function ilocLayout(bytes: Uint8Array, iloc: Box): IlocLayout {
  const version = bytes[iloc.body] ?? 0;
  const sizes = bytes[iloc.body + 4] ?? 0;
  const more = bytes[iloc.body + 5] ?? 0;
  const indexed = version === 1 || version === 2;
  return {
    version,
    offsetSize: sizes >> 4,
    lengthSize: sizes & 0x0f,
    baseSize: more >> 4,
    indexSize: indexed ? more & 0x0f : 0,
  };
}

/**
 * Where an item's data starts counting from: the file (construction method 0) or the `meta`'s
 * `idat` (1); another item's data (2) isn't one to zero
 */
const itemOrigin = (method: number, idat: Box | undefined): number | undefined => {
  if (method === 0) return 0;
  return method === 1 ? idat?.body : undefined;
};

/** Where the `iloc` keeps the items `ids`: `[offset, length]` in the file */
function itemExtents(
  view: DataView,
  bytes: Uint8Array,
  iloc: Box,
  ids: Set<number>,
  idat: Box | undefined
): [number, number][] {
  const layout = ilocLayout(bytes, iloc);
  const narrow = layout.version < 2;
  let at = iloc.body + 6;
  const count = narrow ? view.getUint16(at) : view.getUint32(at);
  at += narrow ? 2 : 4;
  const found: [number, number][] = [];
  for (let i = 0; i < count && at < iloc.end; i++) {
    const item = ilocItem(view, at, layout);
    at = item.next;
    const from = ids.has(item.id) ? itemOrigin(item.method, idat) : undefined;
    if (from === undefined) continue;
    for (const [offset, length] of item.extents) found.push([from + offset, length]);
  }
  return found;
}

/**
 * Zeros over a HEIF image's metadata items: `bytes` is its top-level `meta` box, at `shift` in a
 * file of `fileSize` bytes (the `iloc` gives offsets in the file)
 */
function heifEdits(bytes: Uint8Array, shift: number, fileSize: number): ByteEdit[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const [meta] = boxesIn(view, bytes, 0, bytes.length) ?? [];
  if (!meta) return [];
  const children = boxesIn(view, bytes, meta.body + 4, meta.end) ?? [];
  const iinf = children.find((b) => b.type === 'iinf');
  const iloc = children.find((b) => b.type === 'iloc');
  if (!iinf || !iloc) return [];
  const ids = metadataItems(view, bytes, iinf);
  if (ids.size === 0) return [];
  const idat = children.find((b) => b.type === 'idat');
  return itemExtents(view, bytes, iloc, ids, idat && { ...idat, body: idat.body + shift })
    .filter(([at, length]) => length > 0 && at + length <= fileSize)
    .map(([at, length]) => ({ at, bytes: new Uint8Array(length) }));
}

const isXmpUuid = (bytes: Uint8Array, box: Box): boolean =>
  box.type === 'uuid' &&
  [...bytes.subarray(box.body, box.body + 16)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('') === XMP_UUID;

/** A box made a `free` one, its content zeroed: players skip it, and nothing of it is left */
const freeBox = (box: Box): ByteEdit[] => [
  { at: box.start + 4, bytes: FREE },
  ...(box.end > box.body ? [{ at: box.body, bytes: new Uint8Array(box.end - box.body) }] : []),
];

/** Boxes of a movie or a track that hold metadata, made `free` */
const freed = (bytes: Uint8Array, boxes: readonly Box[]): ByteEdit[] =>
  boxes
    .filter((b) => b.type === 'udta' || b.type === 'meta' || isXmpUuid(bytes, b))
    .flatMap(freeBox);

/** A top-level box (its header): its type and where it ends; undefined past the file's end */
export function topBox(
  head: Uint8Array,
  at: number,
  fileSize: number
): { type: string; end: number } | undefined {
  if (head.length < 8) return undefined;
  const view = new DataView(head.buffer, head.byteOffset, head.byteLength);
  const size32 = view.getUint32(0);
  const size =
    size32 === 1 && head.length >= 16
      ? Number(view.getBigUint64(8))
      : size32 === 0
        ? fileSize - at
        : size32;
  if (size < 8 || at + size > fileSize) return undefined;
  return { type: fourCc(head, 4), end: at + size };
}

/** Top-level boxes whose content says what to remove; the others are skipped unread */
export const METADATA_TOP_BOXES = new Set(['moov', 'meta', 'udta', 'uuid']);

/**
 * What to overwrite in one top-level box (`bytes`, at `shift` in a file of `fileSize` bytes) to
 * remove its metadata
 */
export function topBoxEdits(bytes: Uint8Array, shift: number, fileSize: number): ByteEdit[] {
  try {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const [box] = boxesIn(view, bytes, 0, bytes.length) ?? [];
    if (!box) return [];
    // A HEIF's `meta` holds the image itself: only its metadata items go
    if (box.type === 'meta') return heifEdits(bytes, shift, fileSize);
    if (box.type === 'udta' || isXmpUuid(bytes, box)) {
      return freeBox(box).map((edit) => ({ ...edit, at: edit.at + shift }));
    }
    if (box.type !== 'moov') return [];
    const movie = boxesIn(view, bytes, box.body, box.end) ?? [];
    const tracks = movie.filter((b) => b.type === 'trak');
    return [
      ...freed(bytes, movie),
      ...tracks.flatMap((trak) => freed(bytes, boxesIn(view, bytes, trak.body, trak.end) ?? [])),
    ].map((edit) => ({ ...edit, at: edit.at + shift }));
  } catch {
    // Not a box this reads (cut short, offsets past its end): left as it is
    return [];
  }
}

/** Whether the bytes start an ISO media file (MP4, MOV, HEIC, AVIF: an `ftyp` box first) */
export const isBmff = (bytes: Uint8Array): boolean =>
  bytes.length >= 8 && fourCc(bytes, 4) === 'ftyp';

/** What to overwrite to remove an ISO media file's metadata; none for other files */
export function bmffMetadataEdits(bytes: Uint8Array): ByteEdit[] {
  if (!isBmff(bytes)) return [];
  const edits: ByteEdit[] = [];
  let at = 0;
  while (at + 8 <= bytes.length) {
    const box = topBox(bytes.subarray(at, at + 16), at, bytes.length);
    if (!box) break;
    if (METADATA_TOP_BOXES.has(box.type)) {
      edits.push(...topBoxEdits(bytes.subarray(at, box.end), at, bytes.length));
    }
    at = box.end;
  }
  return edits;
}

/** The file with `edits` written over it, as a copy */
export function applyEdits(bytes: Uint8Array, edits: readonly ByteEdit[]): Uint8Array {
  const out = bytes.slice();
  for (const edit of edits) out.set(edit.bytes, edit.at);
  return out;
}

/** An ISO media file (MP4, MOV, HEIC, AVIF) without its metadata, as a copy; others unchanged */
export function stripBmffMetadata(bytes: Uint8Array): Stripped {
  const edits = bmffMetadataEdits(bytes);
  return edits.length === 0
    ? { bytes, removed: false }
    : { bytes: applyEdits(bytes, edits), removed: true };
}
