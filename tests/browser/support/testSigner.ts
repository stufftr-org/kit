/**
 * A test window.nostr (NIP-07) with a throwaway key (#729).
 *
 * The page's `window.nostr` calls into the test process, which signs and encrypts with
 * nostr-tools; the key never enters the page. Keys are made fresh for each run.
 */
import type { BrowserContext } from '@playwright/test';
import * as nip04 from 'nostr-tools/nip04';
import { npubEncode } from 'nostr-tools/nip19';
import * as nip44 from 'nostr-tools/nip44';
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure';

export interface TestKey {
  secret: Uint8Array;
  pubkey: string;
  npub: string;
}

export function throwawayKey(): TestKey {
  const secret = generateSecretKey();
  const pubkey = getPublicKey(secret);
  return { secret, pubkey, npub: npubEncode(pubkey) };
}

type Call = { method: string; args: unknown[] };

const answer = (key: TestKey, { method, args }: Call): unknown => {
  const [first, second] = args as [unknown, unknown];
  switch (method) {
    case 'getPublicKey':
      return key.pubkey;
    case 'signEvent':
      return finalizeEvent(first as Parameters<typeof finalizeEvent>[0], key.secret);
    case 'getRelays':
      return {};
    case 'nip04.encrypt':
      return nip04.encrypt(key.secret, String(first), String(second));
    case 'nip04.decrypt':
      return nip04.decrypt(key.secret, String(first), String(second));
    case 'nip44.encrypt':
      return nip44.encrypt(String(second), nip44.getConversationKey(key.secret, String(first)));
    case 'nip44.decrypt':
      return nip44.decrypt(String(second), nip44.getConversationKey(key.secret, String(first)));
    default:
      throw new Error(`test signer: ${method} not supported`);
  }
};

/** Gives every page of the context a window.nostr that signs with the key */
export async function useTestSigner(context: BrowserContext, key: TestKey): Promise<void> {
  await context.exposeBinding('__strTestNostr', (_source, call: Call) => answer(key, call));
  await context.addInitScript(() => {
    type Bridge = (call: { method: string; args: unknown[] }) => Promise<unknown>;
    const bridge = (globalThis as unknown as { __strTestNostr: Bridge }).__strTestNostr;
    const call =
      (method: string) =>
      (...args: unknown[]) =>
        bridge({ method, args });
    Object.defineProperty(window, 'nostr', {
      configurable: true,
      value: {
        getPublicKey: call('getPublicKey'),
        signEvent: call('signEvent'),
        getRelays: call('getRelays'),
        nip04: { encrypt: call('nip04.encrypt'), decrypt: call('nip04.decrypt') },
        nip44: { encrypt: call('nip44.encrypt'), decrypt: call('nip44.decrypt') },
      },
    });
  });
}
