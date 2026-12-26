/** Test helpers: an account with a signer of its own */

import type { SignedEvent } from '@stufftr/signer';
import * as nip44 from 'nostr-tools/nip44';
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure';
import { memoryStorage } from './storage';

export const testAccount = (key = generateSecretKey()) => {
  const signed: number[] = [];
  return {
    pubkey: getPublicKey(key),
    /** The kinds the account's signer signed */
    signed,
    storage: memoryStorage(),
    signer: {
      getPublicKey: async () => getPublicKey(key),
      signEvent: async (event: Parameters<typeof finalizeEvent>[0]) => {
        signed.push(event.kind);
        return finalizeEvent(event, key) as unknown as SignedEvent;
      },
      nip44: {
        encrypt: async (to: string, text: string) =>
          nip44.encrypt(text, nip44.getConversationKey(key, to)),
        decrypt: async (from: string, text: string) =>
          nip44.decrypt(text, nip44.getConversationKey(key, from)),
      },
    },
  };
};
export type TestAccount = ReturnType<typeof testAccount>;

export const unwrap = <T>(
  result: { success: true; data: T } | { success: false; error: Error }
): T => {
  if (!result.success) throw result.error;
  return result.data;
};
