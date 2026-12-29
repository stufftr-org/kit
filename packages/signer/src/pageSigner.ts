/** The page's signer (NIP-07 `window.nostr`) with the shape accounts, chats and keepers take */

import type { AccountSigner } from './accounts';
import { getPublicKey, signEvent } from './index';

const nip44Of = (): AccountSigner['nip44'] | undefined =>
  (globalThis as { nostr?: { nip44?: AccountSigner['nip44'] } }).nostr?.nip44;

/** Whether the page's signer can encrypt (NIP-44) */
export const pageSignerEncrypts = (): boolean => !!nip44Of();

/**
 * The page's signer. It is looked up at each call, so it may be there later than this. Events are
 * signed exactly as given; `cantEncrypt` is the error of a signer without NIP-44
 */
export function pageSigner({
  cantEncrypt = "Your signer can't encrypt (NIP-44)",
}: {
  cantEncrypt?: string;
} = {}): AccountSigner {
  const nip44 = (): AccountSigner['nip44'] => {
    const provider = nip44Of();
    if (!provider) throw new Error(cantEncrypt);
    return provider;
  };
  return {
    getPublicKey,
    signEvent: async (event) =>
      signEvent({ ...event, pubkey: await getPublicKey() }, { exact: true }),
    nip44: {
      encrypt: async (pubkey, text) => nip44().encrypt(pubkey, text),
      decrypt: async (pubkey, text) => nip44().decrypt(pubkey, text),
    },
  };
}
