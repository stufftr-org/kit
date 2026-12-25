/**
 * @stufftr/render - A post shown by its address (#698): an entity page is a `StrPost` with
 * `address`, drawing its post type's fields with their views and its lists from the envelope.
 * The post's values fill its scope's state (`/post/<id>`), and the page is `/host/event`, which
 * its lists filter by and "Add" (`composeLinked`) links. Its post type is the `StrPost`'s
 * `postType`, else the one the event names (its manifest's `a` tag, else its manifest label), else
 * its kind's (`postTypeFor`).
 */

import { newestOf } from '@stufftr/core/helpers/compare';
import { kindPostType } from '@stufftr/manifest/kindPostTypes';
import { manifestATagOf, manifestLabelOf } from '@stufftr/manifest/nip78';
import { withPartOf } from '@stufftr/manifest/postTypeRef';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import {
  extractPrefillFromEvent,
  hostEventOf,
  isAddress,
  targetFilters,
  withoutShownTags,
} from '@stufftr/posts';
import { DEFAULT_RELAYS, fetchEvents, type SignedEvent } from '@stufftr/signer';
import type { HostState } from './runtime';

/** A shown post: its values (its scope's `/post`) and the page (`/host/event`) */
export interface PostView {
  values: Record<string, unknown>;
  event: NonNullable<HostState['event']>;
}

/** The newest of a post's versions */
export const newestVersion: (events: readonly SignedEvent[]) => SignedEvent | undefined = newestOf;

/**
 * The post type an event names: its manifest's `a` tag (with the part of a dashboard its label
 * names, `<address>#<element id>`: #701, Q36), else its manifest label (an id)
 */
export function postTypeRefOf(event: Pick<SignedEvent, 'tags'>): string | undefined {
  const address = manifestATagOf(event.tags);
  return address ? withPartOf(address, event.tags) : manifestLabelOf(event.tags);
}

/**
 * The post type an event is drawn with: the one it names, else its kind's (`kindPostType`: the
 * standard one, a domain's, or the kind's generic one; Q14 on #698)
 */
export const postTypeFor = (event: Pick<SignedEvent, 'tags' | 'kind'>): string =>
  postTypeRefOf(event) ?? kindPostType(event.kind).id;

/**
 * A post's view from its versions: the shown one (default the newest) read with its post type
 * (`withoutShownTags`: what its text shows isn't drawn twice),
 * unless its values are given (a domain reading its own kind, e.g. a wiki page's table), and the
 * page from them all; undefined without a version
 */
export function postView(
  events: readonly SignedEvent[],
  post: NostrPostManifest,
  {
    shown = newestVersion(events),
    values,
  }: { shown?: SignedEvent; values?: Record<string, unknown> } = {}
): PostView | undefined {
  if (!shown) return undefined;
  const all = events.includes(shown) ? events : [...events, shown];
  // What its text shows isn't drawn again from its tags (#691, round 7)
  const read = values ?? extractPrefillFromEvent(withoutShownTags(post, shown), post);
  return { values: read, event: hostEventOf(all) };
}

/** The versions of the post at an address, from relays (every relay's answer) */
export async function loadPostAt(
  address: string,
  relays: string[] = DEFAULT_RELAYS
): Promise<SignedEvent[]> {
  if (!isAddress(address)) return [];
  return fetchEvents(targetFilters([address]), relays, { waitForAll: true }).catch(() => []);
}
