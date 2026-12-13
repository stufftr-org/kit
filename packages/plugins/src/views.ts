/**
 * @stufftr/plugins/views - Views: how something is shown, by its target
 *
 * - `{ kinds }`: a domain package's element for events of its kinds (a calendar event, a list, a
 *   wiki page), shown where a post links such an event (`nostr:naddr…`). A custom element with an
 *   `address` property (`kind:pubkey:d-tag`): it loads and shows the event itself.
 * - `{ link }`: an element for links in note text shown richer than a link (a player for YouTube),
 *   with a `url` property.
 * - `{ section }`: how a page section (`PostSection`) shows its items (`gallery`, `agenda`); an
 *   element with `items` (newest first), `section` and `relays`.
 * - `{ message }`: a chat's view of typed messages of that type (`@stufftr/chat`).
 *
 * A later registration wins, also between ids: an app can replace a package's view.
 */

import { createRegistry } from '@stufftr/core/helpers/registry';

export type ViewTarget =
  | { kinds: readonly number[] }
  | { link: (url: string) => boolean }
  | { section: string }
  | { message: string };

export interface View {
  id: string;
  target: ViewTarget;
  /** The view's custom element */
  tagName?: string;
  /** Makes the element itself, for views that need more than properties (chat's message views) */
  render?: (context: never) => unknown;
  load?: () => Promise<unknown>;
}

// Module state: the views registered on this page
const views = createRegistry<View>();

/** Registers a view; returns the function that removes it */
export const registerView = (view: View): (() => void) => views.register(view);

/** The newest view whose target matches */
const newest = (matches: (target: ViewTarget) => boolean): View | undefined =>
  [...views.list()].reverse().find((view) => matches(view.target));

/** The view registered for events of a kind, if any */
export const viewForKind = (kind: number): View | undefined =>
  newest((t) => 'kinds' in t && t.kinds.includes(kind));

/** The view registered for a link, if any */
export const viewForLink = (url: string): View | undefined =>
  newest((t) => 'link' in t && t.link(url));

/** The view registered for a section's `view` name, if any */
export const viewForSection = (name: string): View | undefined =>
  newest((t) => 'section' in t && t.section === name);

/** The view registered for typed messages of `type`, if any */
export const viewForMessage = (type: string): View | undefined =>
  newest((t) => 'message' in t && t.message === type);
