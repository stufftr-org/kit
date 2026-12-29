/**
 * A link that opens a manifest (#920): the whole manifest,
 * compressed, after the `#`, or the address of a published one. Reading also takes the JSON itself,
 * percent-encoded (`encodeURIComponent`), which an AI without a way to run code can write. What follows `#` isn't sent to the
 * web server; it stays in the link and in the browser's history. Reading a link only gives what is
 * in it: showing somebody else's manifest at an app's own address is for that app to decide.
 */

import type { Result } from '@stufftr/core/helpers/result';
import { type Envelope, isEnvelope } from '@stufftr/manifest/envelope';
import { canonicalAddress } from '@stufftr/manifest/lookup';
import { parseManifestATag } from '@stufftr/manifest/nip78';

const KEY = 'manifest';
/** A manifest larger than this isn't unpacked: a short link can hold a very large text */
const MAX_BYTES = 1_000_000;

const toBase64Url = (bytes: Uint8Array): string =>
  btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');

const fromBase64Url = (text: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));

/** All of a stream; more than `max` bytes is an error */
async function bytesOf(stream: ReadableStream<Uint8Array>, max = Infinity): Promise<Uint8Array> {
  const chunks: number[] = [];
  const reader = stream.getReader();
  for (let next = await reader.read(); !next.done; next = await reader.read()) {
    if (chunks.length + next.value.length > max) {
      await reader.cancel();
      throw new Error(`larger than ${max} bytes`);
    }
    for (const byte of next.value) chunks.push(byte);
  }
  return Uint8Array.from(chunks);
}

/** The link that opens `manifest` (itself, or a published one's address) in the app at `app` */
export async function manifestLink(app: string, manifest: Envelope | string): Promise<string> {
  const url = new URL(app);
  if (typeof manifest === 'string') {
    url.hash = `${KEY}=${canonicalAddress(manifest)}`;
    return url.href;
  }
  const packed = new Blob([JSON.stringify(manifest)])
    .stream()
    .pipeThrough(new CompressionStream('deflate-raw'));
  url.hash = `${KEY}=${toBase64Url(await bytesOf(packed))}`;
  return url.href;
}

async function unpacked(value: string): Promise<string> {
  const stream = new Blob([fromBase64Url(value)])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'));
  return new TextDecoder().decode(await bytesOf(stream, MAX_BYTES));
}

export type LinkedManifest = { address: string } | { manifest: Envelope };

// Module state: how this app opens a manifest somebody sent
let opener: ((what: LinkedManifest) => void) | undefined;

/**
 * How the app opens a manifest a component shows "Open" for, e.g. one sent in a chat (#848): the
 * app decides what it is allowed to do. Without one there is no button. Returns its removal
 */
export function registerManifestOpener(open: (what: LinkedManifest) => void): () => void {
  opener = open;
  return () => {
    if (opener === open) opener = undefined;
  };
}

export const manifestOpener = (): typeof opener => opener;

/**
 * What a link (or its `#…`) opens; undefined when it names no manifest, an error when what it
 * holds isn't one
 */
export async function readManifestLink(link: string): Promise<Result<LinkedManifest> | undefined> {
  const hash = link.slice(link.indexOf('#') + 1);
  const value = link.includes('#') ? new URLSearchParams(hash).get(KEY) : null;
  if (!value) return undefined;
  const address = canonicalAddress(value);
  if (parseManifestATag(address)?.pubkey) return { success: true, data: { address } };
  try {
    const text = value.startsWith('{') ? value : await unpacked(value);
    const manifest: unknown = JSON.parse(text);
    if (isEnvelope(manifest)) return { success: true, data: { manifest } };
    return { success: false, error: new Error('The link holds JSON without a "body" list') };
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    return { success: false, error: new Error(`The link is cut off or changed: ${why}`) };
  }
}
