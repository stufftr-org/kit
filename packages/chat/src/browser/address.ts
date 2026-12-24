/**
 * The open chat in the page's address (`#chat=<id>`): a reload or a link opens it again, and the
 * browser's Back goes back to the list
 */

import { decodeUriPart } from '@stufftr/core/helpers/textNormalize';

const PREFIX = '#chat=';

/** What it needs of <str-chat-panel> (or <str-chat>): its `conversation`, as an attribute too */
interface ShowsConversation {
  conversation?: string | undefined;
  getAttribute: (name: string) => string | null;
}

const fromAddress = (): string | undefined =>
  location.hash.startsWith(PREFIX)
    ? decodeUriPart(location.hash.slice(PREFIX.length)) || undefined
    : undefined;

/** Keeps `element`'s open conversation in the address; returns the function that stops */
export function keepChatInAddress(element: ShowsConversation & Element): () => void {
  const shown = fromAddress();
  if (shown) element.conversation = shown;
  const onAddress = () => {
    const id = fromAddress();
    if (id !== element.conversation) element.conversation = id;
  };
  const observer = new MutationObserver(() => {
    const id = element.getAttribute('conversation') ?? undefined;
    if (id === fromAddress()) return;
    const url = `${location.pathname}${location.search}${id ? PREFIX + encodeURIComponent(id) : ''}`;
    history.pushState(null, '', url);
  });
  observer.observe(element, { attributes: true, attributeFilter: ['conversation'] });
  addEventListener('popstate', onAddress);
  return () => {
    observer.disconnect();
    removeEventListener('popstate', onAddress);
  };
}
