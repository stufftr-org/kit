/** User-facing text of <str-compose-linked>, with English defaults; apps override it with `messages` */

export interface ComposeLinkedMessages {
  /** The dialog's heading: the post type's name */
  heading: (name: string) => string;
  loading: string;
  /** The post type can't be found (not registered, not on relays) */
  notFound: string;
  /** Queued in the outbox (its files upload later): it shows once published */
  queued: string;
  /** The legend of the pages the new post can link too */
  alsoShowOn: string;
  close: string;
}

export const DEFAULT_COMPOSE_LINKED_MESSAGES: ComposeLinkedMessages = {
  heading: (name) => `Add: ${name}`,
  loading: 'Loading…',
  notFound: 'This post type couldn’t be found',
  queued: 'Saved: it’s published once its files are uploaded',
  alsoShowOn: 'Also show on',
  close: 'Close',
};
