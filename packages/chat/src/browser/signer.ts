/** The page's signer (NIP-07 `window.nostr`) as a chat signer */

import { type AccountSigner, pageSigner, pageSignerEncrypts } from '@stufftr/signer';
import type { ChatSigner } from '../types';

/** Whether the page's signer can read and write private messages */
export const canEncrypt = (): boolean => typeof window !== 'undefined' && pageSignerEncrypts();

export const browserChatSigner = (): ChatSigner => {
  const signer = pageSigner({ cantEncrypt: "Your signer can't encrypt messages (NIP-44)" });
  return {
    ...signer,
    signEvent: (event) => signer.signEvent(event as Parameters<AccountSigner['signEvent']>[0]),
  };
};
