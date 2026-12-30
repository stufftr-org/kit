/**
 * The open chat in the page's address (`#chat=<id>`, with `&thread=<id>` in a thread): a reload or a link opens it again, and the
 * browser's Back goes back to the list
 */

import { decodeUriPart } from '@stufftr/core/helpers/textNormalize';

const PREFIX = '#chat=';
const THREAD = '&thread=';

/** What it needs of <str-chat-panel> (or <str-chat>): its `conversation` and `thread`, as attributes too */
interface ShowsConversation {
  conversation?: string | undefined;
  thread?: string | undefined;
  getAttribute: (name: string) => string | null;
}

const fromAddress = (): { conversation?: string; thread?: string } => {
  if (!location.hash.startsWith(PREFIX)) return {};
  const [conversation, thread] = location.hash
    .slice(PREFIX.length)
    .split(THREAD)
    .map((part) => decodeUriPart(part));
  return { ...(conversation ? { conversation } : {}), ...(thread ? { thread } : {}) };
};

/** The end of the address that opens a chat, `''` for none */
export const chatHash = (conversation: string | null, thread: string | null): string =>
  conversation
    ? `${PREFIX}${encodeURIComponent(conversation)}${thread ? THREAD + encodeURIComponent(thread) : ''}`
    : '';

export interface KeepInAddressOptions {
  /**
   * Whether a conversation may stand in the address, which the browser's history keeps. Without it
   * nothing with a `#` does: behind it an invite link has its secret.
   */
  keeps?: (conversation: string) => boolean;
}

const isNoLink = (conversation: string): boolean => !conversation.includes('#');

/** Keeps `element`'s open conversation in the address; returns the function that stops */
export function keepChatInAddress(
  element: ShowsConversation & Element,
  { keeps = isNoLink }: KeepInAddressOptions = {}
): () => void {
  const show = ({ conversation, thread }: ReturnType<typeof fromAddress>) => {
    if (conversation !== element.conversation) element.conversation = conversation;
    if (thread !== element.thread) element.thread = thread;
  };
  if (fromAddress().conversation) show(fromAddress());
  const onAddress = () => show(fromAddress());
  const observer = new MutationObserver(() => {
    const open = element.getAttribute('conversation');
    const hash = chatHash(open && keeps(open) ? open : null, element.getAttribute('thread'));
    const { conversation = null, thread = null } = fromAddress();
    if (hash === chatHash(conversation, thread)) return;
    history.pushState(null, '', `${location.pathname}${location.search}${hash}`);
  });
  observer.observe(element, { attributes: true, attributeFilter: ['conversation', 'thread'] });
  addEventListener('popstate', onAddress);
  return () => {
    observer.disconnect();
    removeEventListener('popstate', onAddress);
  };
}

const INVITE = '#invite=';

/**
 * The invite link the page was opened with (`#invite=/invite/…`, as a static site's 404 page hands
 * it over), taken out of the address at once: behind its `#` is a secret, which the browser's
 * history shouldn't keep
 */
export function takeInvite(): string | undefined {
  const invite = location.hash.startsWith(INVITE)
    ? new URLSearchParams(location.hash.slice(1)).get('invite')
    : undefined;
  if (!invite) return undefined;
  history.replaceState(history.state, '', `${location.pathname}${location.search}`);
  return new URL(invite, location.origin).href;
}
