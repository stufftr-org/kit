/**
 * @stufftr/core/helpers/hex - Bytes as hex text and back, and a file's SHA-256 (#764: one set of
 * helpers, where the copies read bad hex as zero bytes)
 */

/** Bytes as lower-case hex */
export const bytesToHex = (bytes: Uint8Array | readonly number[]): string =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/** Hex (any case) as bytes; undefined when it isn't hex, or half a byte is missing */
export const hexToBytes = (hex: string): Uint8Array<ArrayBuffer> | undefined =>
  isHex(hex)
    ? Uint8Array.from(hex.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16))
    : undefined;

/** Whether a value is whole bytes as hex (any case, not empty), `bytes` of them when given */
export const isHex = (value: unknown, bytes?: number): value is string =>
  typeof value === 'string' &&
  /^(?:[0-9a-f]{2})+$/i.test(value) &&
  (bytes === undefined || value.length === bytes * 2);

/** Whether a value is 32 bytes as Nostr writes them: 64 characters of lower-case hex */
const isKey = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);

/** Whether a value is a public key as events carry it (64 characters, lower case) */
export const isPubkey = isKey;

/** Whether a value is an event's id (64 characters, lower case) */
export const isEventId = isKey;

/** What this uses of Web Crypto (browsers and Node 20+) and of a `Blob`; core has no DOM types */
interface Digester {
  subtle: { digest: (algorithm: string, data: ArrayBuffer) => Promise<ArrayBuffer> };
}
interface BlobLike {
  arrayBuffer: () => Promise<ArrayBuffer>;
}

/** The SHA-256 of bytes or a file (`Blob`) as lower-case hex, e.g. its Blossom name */
export async function sha256Hex(data: BlobLike | ArrayBuffer | Uint8Array): Promise<string> {
  const buffer =
    'arrayBuffer' in data
      ? await data.arrayBuffer()
      : ArrayBuffer.isView(data)
        ? Uint8Array.from(data).buffer
        : data;
  const { crypto } = globalThis as unknown as { crypto: Digester };
  return bytesToHex(new Uint8Array(await crypto.subtle.digest('SHA-256', buffer)));
}
