/**
 * The open chat in the page's address (`#chat=<id>`, with `&thread=<id>` in a thread): a reload or a link opens it again, and the
 * browser's Back goes back to the list
 */

import { decodeUriPart } from '@stufftr/core/helpers/textNormalize';
import { encodeNpub } from '@stufftr/core/nostr/nip19';
import { pubkeysFromText } from '../openConversation';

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

// Module state: the page that opens a chat by its address, for links to it
let chatAddress: string | undefined;

/**
 * Where a link to a chat opens: the address of an app that opens `#chat=…`. `keepChatInAddress`
 * sets it to its own page; an app that reads the address itself, or has `<str-chat-new invites>`,
 * says it here
 */
export function setChatAddress(address: string | undefined): void {
  chatAddress = address;
}

/**
 * A link that opens a chat with this person (`<app>#chat=npub1…`), started if there is none; it
 * sends nothing. Undefined while no page is known that opens it
 */
export function personChatLink(pubkey: string): string | undefined {
  const npub = encodeNpub(pubkey);
  if (!chatAddress || !npub) return undefined;
  return new URL(chatHash(npub, null), chatAddress).href;
}

export interface KeepInAddressOptions {
  /**
   * Whether a conversation may stand in the address, which the browser's history keeps. Without it
   * nothing with a `#` does: behind it an invite link has its secret.
   */
  keeps?: (conversation: string) => boolean;
}

const clearHash = (): void =>
  history.replaceState(history.state, '', `${location.pathname}${location.search}`);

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
  setChatAddress(`${location.origin}${location.pathname}${location.search}`);
  if (fromAddress().conversation) show(fromAddress());
  const onAddress = () => show(fromAddress());
  const observer = new MutationObserver(() => {
    const open = element.getAttribute('conversation');
    const hash = chatHash(open && keeps(open) ? open : null, element.getAttribute('thread'));
    const { conversation = null, thread = null } = fromAddress();
    if (hash === chatHash(conversation, thread)) return;
    const url = `${location.pathname}${location.search}${hash}`;
    // A link to a person became the chat with them: Back would only open it again
    if (hash && conversation && pubkeysFromText(conversation)) history.replaceState(null, '', url);
    else history.pushState(null, '', url);
  });
  observer.observe(element, { attributes: true, attributeFilter: ['conversation', 'thread'] });
  addEventListener('popstate', onAddress);
  return () => {
    observer.disconnect();
    removeEventListener('popstate', onAddress);
  };
}

/**
 * The person a link the page was opened with leads to (`#chat=npub1…`), taken out of the address;
 * undefined for any other chat, which stays there. For a page that doesn't `keepChatInAddress`.
 */
export function takePerson(): string | undefined {
  const { conversation = '', thread } = fromAddress();
  const [person, ...others] = pubkeysFromText(conversation) ?? [];
  if (!person || others.length > 0 || thread) return undefined;
  clearHash();
  return person;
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
  clearHash();
  return new URL(invite, location.origin).href;
}
