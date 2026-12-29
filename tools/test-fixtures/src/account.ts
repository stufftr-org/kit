/** Test helpers: an account with a signer of its own */

import type { SignedEvent } from '@stufftr/signer';
import * as nip44 from 'nostr-tools/nip44';
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure';

export interface TestAccount {
  pubkey: string;
  /** The kinds the account's signer signed */
  signed: number[];
  signer: {
    getPublicKey: () => Promise<string>;
    signEvent: (
      event: Pick<SignedEvent, 'kind' | 'created_at' | 'content'> & { tags: string[][] }
    ) => Promise<SignedEvent>;
    nip44: {
      encrypt: (to: string, text: string) => Promise<string>;
      decrypt: (from: string, text: string) => Promise<string>;
    };
  };
}

export const testAccount = (key = generateSecretKey()): TestAccount => {
  const signed: number[] = [];
  return {
    pubkey: getPublicKey(key),
    signed,
    signer: {
      getPublicKey: async () => getPublicKey(key),
      signEvent: async (event) => {
        signed.push(event.kind);
        return finalizeEvent(event, key) as unknown as SignedEvent;
      },
      nip44: {
        encrypt: async (to, text) => nip44.encrypt(text, nip44.getConversationKey(key, to)),
        decrypt: async (from, text) => nip44.decrypt(text, nip44.getConversationKey(key, from)),
      },
    },
  };
};

export const unwrap = <T>(
  result: { success: true; data: T } | { success: false; error: Error }
): T => {
  if (!result.success) throw result.error;
  return result.data;
};
