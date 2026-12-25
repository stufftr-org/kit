/** What can be embedded: each component's element and the CDN modules (`split/*.js`) it needs */

import { formatAddress, isAddressableKind } from '@stufftr/core/nostr/address';
import { dTagOf } from '@stufftr/core/nostr/tags';

export type EmbedModule = 'base' | 'wiki' | 'calendar' | 'article' | 'list' | 'chat';

export interface EmbedComponent {
  id: string;
  label: string;
  tagName: string;
  /** Besides `base` */
  module?: EmbedModule;
}

export const EMBED_COMPONENTS: readonly EmbedComponent[] = [
  { id: 'feed', label: 'List of posts', tagName: 'str-post-feed' },
  { id: 'item', label: 'One post, venue or review', tagName: 'str-post-address' },
  { id: 'composer', label: 'Form to write a post or review', tagName: 'str-post' },
  { id: 'agenda', label: 'List of events', tagName: 'str-calendar-agenda', module: 'calendar' },
  { id: 'event', label: 'One event', tagName: 'str-calendar-event', module: 'calendar' },
  { id: 'article', label: 'Article', tagName: 'str-article', module: 'article' },
  { id: 'wiki', label: 'Wiki page', tagName: 'str-wiki-page', module: 'wiki' },
  { id: 'list', label: 'Bookmark list', tagName: 'str-list-view', module: 'list' },
  { id: 'chat', label: 'Chat', tagName: 'str-chat', module: 'chat' },
];

export const embedComponent = (id: string): EmbedComponent | undefined =>
  EMBED_COMPONENTS.find((c) => c.id === id);

/** The component that shows one event of a kind */
const ITEM_BY_KIND: Readonly<Record<number, string>> = {
  10003: 'list',
  30003: 'list',
  30023: 'article',
  30818: 'wiki',
  31922: 'event',
  31923: 'event',
};

export interface EmbeddableEvent {
  id: string;
  kind: number;
  pubkey: string;
  tags: readonly (readonly string[])[];
}

/** The component and attributes that show this event, the same for everyone who embeds it */
export function embedForEvent(event: EmbeddableEvent): {
  component: string;
  attributes: Record<string, string>;
} {
  const component = ITEM_BY_KIND[event.kind];
  if (component || isAddressableKind(event.kind)) {
    const d = dTagOf(event) ?? '';
    const address = formatAddress({ ...event, d });
    return { component: component ?? 'item', attributes: { address } };
  }
  return {
    component: 'feed',
    attributes: { ids: JSON.stringify([event.id]), kinds: JSON.stringify([event.kind]) },
  };
}
