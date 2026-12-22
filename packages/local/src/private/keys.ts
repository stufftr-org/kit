/**
 * Keys of a private store: each generation has one secret, shared by a group's members, and
 * everything else is derived from it (HKDF-SHA256, versioned labels). When a member leaves, a new
 * generation starts; the older secrets stay in the ring, to read and move what they protect.
 */

import { compareText } from '@stufftr/core/helpers/compare';
import { fail, ok, type Result } from '@stufftr/core/helpers/result';

/** One generation's secret, as a group's key messages carry it */
export interface GenerationSecret {
  generation: number;
  /** 32 random bytes, hex */
  secret: string;
  /** When it was made (unix seconds) and the id of the message that announced it */
  createdAt: number;
  id: string;
}

/** Every secret a member knows, older generations included */
export type KeyRing = readonly GenerationSecret[];

/** What a generation's secret is used for; 32 bytes each */
export interface GenerationKeys {
  generation: number;
  /** Encrypts the events (NIP-44's conversation key) */
  contentKey: Uint8Array<ArrayBuffer>;
  /** Signs the wrappers, so no member's key is on them and the signer isn't asked */
  wrapperKey: Uint8Array<ArrayBuffer>;
  /** The group store's owner secret */
  ownerSecret: Uint8Array<ArrayBuffer>;
}

/** Hands out a space's keys. Marmot groups do (`groupKeys` of `@stufftr/chat`). */
export interface SpaceKeyProvider {
  ring: () => KeyRing;
  /** Whether this member may start a generation */
  canRotate: () => boolean;
  /** Starts a new generation for the current members */
  rotate: () => Promise<Result<GenerationSecret>>;
  /** Asks the others for the keys, for someone who joined later */
  request: () => Promise<Result<void>>;
  /**
   * The current members' public keys (hex), when the provider knows them: an older generation's
   * events count only if their authors are among them (#719)
   */
  members?: () => readonly string[] | undefined;
  subscribe: (listener: () => void) => () => void;
}

const LABEL = 'stufftr/private/v1';

const toBytes = (hex: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(hex.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16));

export const toHex = (bytes: Uint8Array): string =>
  [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');

/** 32 bytes derived from `secret` for one purpose */
export async function deriveKey(
  secret: Uint8Array<ArrayBuffer>,
  purpose: string
): Promise<Uint8Array<ArrayBuffer>> {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  const info = new TextEncoder().encode(`${LABEL}/${purpose}`);
  const params = { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info };
  return new Uint8Array(await crypto.subtle.deriveBits(params, key, 256));
}

export const isGenerationSecret = (value: unknown): value is GenerationSecret => {
  const v = value as Partial<GenerationSecret> | null;
  return (
    Number.isSafeInteger(v?.generation) &&
    (v?.generation ?? 0) > 0 &&
    typeof v?.secret === 'string' &&
    /^[0-9a-f]{64}$/.test(v.secret) &&
    typeof v.createdAt === 'number' &&
    typeof v.id === 'string'
  );
};

/** One of a generation's keys, for `purpose`; another generation's is never the same */
export const generationKey = (
  { generation, secret }: Pick<GenerationSecret, 'generation' | 'secret'>,
  purpose: string
): Promise<Uint8Array<ArrayBuffer>> => deriveKey(toBytes(secret), `${generation}/${purpose}`);

/** A generation's keys. Another generation never has the same ones, even with the same secret. */
export async function generationKeys(
  given: Pick<GenerationSecret, 'generation' | 'secret'>
): Promise<GenerationKeys> {
  const { generation } = given;
  const derive = (purpose: string) => generationKey(given, purpose);
  const [contentKey, wrapperKey, ownerSecret] = await Promise.all([
    derive('content'),
    derive('wrapper'),
    derive('owner'),
  ]);
  return { generation, contentKey, wrapperKey, ownerSecret };
}

/** The ring with more secrets, each once: newest generation first, then the one made first */
export const mergeRings = (...rings: readonly KeyRing[]): KeyRing => {
  const isSame = (a: GenerationSecret, b: GenerationSecret) =>
    a.generation === b.generation && a.secret === b.secret;
  return rings
    .flat()
    .sort(
      (a, b) => b.generation - a.generation || a.createdAt - b.createdAt || compareText(a.id, b.id)
    )
    .filter((s, i, all) => all.findIndex((other) => isSame(other, s)) === i);
};

/**
 * The secret to write with. If two admins started the same generation at once, the first one
 * counts (the lower id within one second), so every member picks the same.
 */
export const currentSecret = (ring: KeyRing): Result<GenerationSecret> => {
  const first = mergeRings(ring)[0];
  return first ? ok(first) : fail('You have no key for this space yet');
};
