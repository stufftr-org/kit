/**
 * What the Concord client keeps on the device: the membership list with every community's keys, and
 * what it needs to go on after a reload. It writes them as plain text, so here each value is
 * encrypted with a random key, and that key is kept encrypted to the user (NIP-44): without their
 * signer the device's copy can't be read.
 */

import type { ChatSigner } from '@stufftr/chat';

/** An async string store; the client's keys start with `concord:` */
export interface ConcordStorage {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
  clear: () => Promise<void>;
}

/** For tests: memberships are gone when the page closes, until relays return them */
export function memoryStorage(): ConcordStorage {
  const values = new Map<string, string>();
  return {
    getItem: async (key) => values.get(key) ?? null,
    setItem: async (key, value) => {
      values.set(key, value);
    },
    removeItem: async (key) => {
      values.delete(key);
    },
    clear: async () => values.clear(),
  };
}

const KEY = 'stufftr:key';
const AES = 'AES-GCM';
const IV_BYTES = 12;

const toHex = (bytes: Uint8Array): string => {
  let hex = '';
  for (const byte of bytes) hex += byte.toString(16).padStart(2, '0');
  return hex;
};

export const fromHex = (hex: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from({ length: hex.length / 2 }, (_, i) =>
    Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  );

const importKey = (raw: Uint8Array): Promise<CryptoKey> =>
  crypto.subtle.importKey('raw', raw as Uint8Array<ArrayBuffer>, AES, false, [
    'encrypt',
    'decrypt',
  ]);

/** Whether every list in the value is empty: the client writes such ones without any community */
const holdsNothing = (value: string): boolean => {
  const lists: unknown[] = [];
  try {
    JSON.parse(value, (_key, part: unknown) => {
      if (Array.isArray(part)) lists.push(...part);
      return part;
    });
  } catch {
    return false; // plain text, such as what the client decrypted: something to keep
  }
  return lists.length === 0;
};

/**
 * `inner` with every value encrypted; the signer is asked once, when the first value is needed. A
 * user without a community is never asked: until there is something to keep, values stay in memory.
 */
export function sealedStorage(
  inner: ConcordStorage,
  signer: Pick<ChatSigner, 'nip44'>,
  pubkey: string
): ConcordStorage {
  const openKey = async (): Promise<CryptoKey> => {
    const kept = await inner.getItem(KEY);
    if (kept) return importKey(fromHex(await signer.nip44.decrypt(pubkey, kept)));
    const raw = crypto.getRandomValues(new Uint8Array(32));
    await inner.setItem(KEY, await signer.nip44.encrypt(pubkey, toHex(raw)));
    return importKey(raw);
  };
  let opened: Promise<CryptoKey> | undefined;
  const key = (): Promise<CryptoKey> => {
    opened ??= openKey().catch((error: unknown) => {
      opened = undefined; // the user said no: the next value asks again
      throw error;
    });
    return opened;
  };
  const held = new Map<string, string>();
  const seal = async (name: string, value: string): Promise<void> => {
    const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
    const data = new TextEncoder().encode(value);
    const sealed = await crypto.subtle.encrypt({ name: AES, iv }, await key(), data);
    await inner.setItem(name, toHex(iv) + toHex(new Uint8Array(sealed)));
  };
  return {
    getItem: async (name) => {
      const waiting = held.get(name);
      if (waiting !== undefined) return waiting;
      const kept = await inner.getItem(name);
      if (kept === null) return null;
      const bytes = fromHex(kept);
      const iv = bytes.slice(0, IV_BYTES);
      const plain = await crypto.subtle.decrypt(
        { name: AES, iv },
        await key(),
        bytes.slice(IV_BYTES)
      );
      return new TextDecoder().decode(plain);
    },
    setItem: async (name, value) => {
      if (!opened && holdsNothing(value) && (await inner.getItem(KEY)) === null) {
        held.set(name, value);
        return;
      }
      held.delete(name);
      await seal(name, value);
      for (const [other, waiting] of held) {
        held.delete(other);
        await seal(other, waiting);
      }
    },
    removeItem: async (name) => {
      held.delete(name);
      await inner.removeItem(name);
    },
    clear: async () => {
      held.clear();
      opened = undefined;
      await inner.clear();
    },
  };
}
