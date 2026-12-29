/** The chat of whoever is signed in on the page, without opening the signer's sign-in */

import { hasNostrSigner } from '@stufftr/signer';
import type { Chat } from '../chat';
import { pageChat, shownPageChat } from './chats';

interface Bridge {
  getAuthState: () => { loggedIn: boolean };
}

const bridge = () => (globalThis as { NostrBridge?: Bridge }).NostrBridge;

/** `isSignedOut`: the user signed out, asking the signer would open its sign-in */
export async function signedInChat(isSignedOut: () => boolean): Promise<Chat | undefined> {
  const shown = shownPageChat();
  if (shown) return shown.chat;
  const isOut = () => isSignedOut() || bridge()?.getAuthState().loggedIn === false;
  if (isOut() || !hasNostrSigner()) return undefined;
  const chat = await pageChat().catch(() => undefined);
  return isOut() ? undefined : chat;
}
