/**
 * Events for private stores. The inner event is a normal signed one with the `-` tag (NIP-70), so
 * relays refuse it should it ever get out. Its wrapper is a kind 30078 event that shows nothing of
 * it: an opaque `d` tag, encrypted content, signed with a key of the space.
 *
 * Content: `{"v":1,"g":<generation>,"c":<NIP-44 payload of the inner event's JSON>}`.
 */

import { bytesToHex } from '@stufftr/core/helpers/hex';
import { fail, ok, type Result } from '@stufftr/core/helpers/result';
import type { SignedEvent } from '@stufftr/signer';
import { v2 as nip44 } from 'nostr-tools/nip44';
import { finalizeEvent, verifyEvent } from 'nostr-tools/pure';
import { versionKey } from '../memoryStore';
import type { GenerationKeys } from './keys';
import { isProtected } from './protected';

export const WRAPPER_KIND = 30078;
const D_PREFIX = 'stufftr/private/';
const VERSION = 1;

/** NIP-44's limit, in bytes */
const MAX_BYTES = 65_535;

/** The wrapper's `d` tag: the same for every version of the event, and telling nothing about it */
async function wrapperId(inner: SignedEvent, keys: GenerationKeys): Promise<string> {
  const algorithm = { name: 'HMAC', hash: 'SHA-256' };
  const key = await crypto.subtle.importKey('raw', keys.contentKey, algorithm, false, ['sign']);
  const data = new TextEncoder().encode(versionKey(inner));
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, data));
  return D_PREFIX + bytesToHex(mac.slice(0, 16));
}

export interface WrapOptions {
  /** NIP-44's nonce, for test vectors only: never use one twice */
  nonce?: Uint8Array;
}

/** Wraps a signed event that has the `-` tag */
export async function wrapEvent(
  inner: SignedEvent,
  keys: GenerationKeys,
  options: WrapOptions = {}
): Promise<Result<SignedEvent>> {
  if (!isProtected(inner)) return fail('Only events with the "-" tag can be private');
  const { id, pubkey, created_at, kind, tags, content, sig } = inner;
  const json = JSON.stringify({ id, pubkey, created_at, kind, tags, content, sig });
  if (new TextEncoder().encode(json).length > MAX_BYTES) {
    return fail('This is too long for a private space');
  }
  const payload = nip44.encrypt(json, keys.contentKey, options.nonce);
  const wrapper = finalizeEvent(
    {
      kind: WRAPPER_KIND,
      created_at,
      tags: [['d', await wrapperId(inner, keys)]],
      content: JSON.stringify({ v: VERSION, g: keys.generation, c: payload }),
    },
    keys.wrapperKey
  );
  return ok({ ...wrapper } as unknown as SignedEvent);
}

const parse = (json: string): unknown => {
  try {
    return JSON.parse(json);
  } catch {
    return undefined;
  }
};

const decrypt = (payload: string, key: Uint8Array): string | undefined => {
  try {
    return nip44.decrypt(payload, key);
  } catch {
    return undefined;
  }
};

/**
 * The event in a wrapper, if one of the keys opens it, its author signed it, and the wrapper's
 * `d` is the event's own (`wrapperId`): a member who holds the keys can't put one event in
 * another's row (#778)
 */
export async function unwrapEvent(
  wrapper: Pick<SignedEvent, 'kind' | 'content'> & { tags?: SignedEvent['tags'] },
  keys: readonly GenerationKeys[]
): Promise<Result<SignedEvent>> {
  const content = parse(wrapper.content) as { v?: unknown; g?: unknown; c?: unknown } | undefined;
  if (wrapper.kind !== WRAPPER_KIND || typeof content?.c !== 'string') {
    return fail('Not a private event');
  }
  if (content.v !== VERSION) return fail('Made by a newer version of this app');
  const payload = content.c;
  const opened = keys
    .filter((k) => k.generation === content.g)
    .map((k) => ({ key: k, json: decrypt(payload, k.contentKey) }))
    .find((found) => found.json !== undefined);
  if (opened?.json === undefined) return fail('You have no key for this event');
  const inner = parse(opened.json) as SignedEvent | undefined;
  if (!inner || !Array.isArray(inner.tags) || !isProtected(inner) || !verifyEvent(inner)) {
    return fail('The event in it is not valid');
  }
  const d = wrapper.tags?.find((tag) => tag[0] === 'd')?.[1];
  if (d !== (await wrapperId(inner, opened.key))) return fail("The event isn't this row's");
  // Without nostr-tools' mark that it was verified
  const { id, pubkey, created_at, kind, tags, content: text, sig } = inner;
  return ok({ id, pubkey, created_at, kind, tags, content: text, sig });
}
