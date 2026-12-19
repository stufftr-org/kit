/**
 * The wiki's kind publisher (Q20 on #698): `publishPost` builds a wiki page (30818) from its post
 * type like any post (its `d` and `title` from the post's templates, the hooks' tags, the
 * manifest's `a` tag); this gives it the page's NIP-54 content: the lead, the infobox table of
 * its `table` fields, its groups' tables and its prose, in Djot (`manifestToWikiEvent`), with the
 * page's own tags. Tags only `publishPost` made (hooks', reply) are kept.
 */

import type { UnsignedNostrEvent } from '@stufftr/core/nostr/event';
import type { KindPublisherContext } from '@stufftr/plugins/kindPublishers';
import { manifestToWikiEvent } from './nip54';

/** Tags the page itself decides: one of each */
const PAGE_ONLY = new Set(['d', 'title', 'alt']);

const tagOf = (event: UnsignedNostrEvent, name: string) =>
  event.tags.find((tag) => tag[0] === name)?.[1];

/** The page as published: built from the same values, keeping `publishPost`'s other tags */
export function publishedWikiPage(
  event: UnsignedNostrEvent,
  { post, values, pubkey }: KindPublisherContext
): UnsignedNostrEvent[] {
  const manifestRef = event.tags.find((tag) => tag[0] === 'a' && tag[1]?.startsWith('30078:'))?.[1];
  const page = manifestToWikiEvent(post, values, {
    pubkey,
    createdAt: event.created_at,
    ...(tagOf(event, 'd') ? { dTag: tagOf(event, 'd') } : {}),
    ...(tagOf(event, 'title') ? { title: tagOf(event, 'title') } : {}),
    ...(manifestRef ? { manifestRef } : {}),
  });
  const key = (tag: readonly string[]) => tag.join('\u0000');
  const own = new Set(page.tags.map(key));
  const kept = event.tags.filter((tag) => !PAGE_ONLY.has(tag[0] ?? '') && !own.has(key(tag)));
  return [{ ...event, content: page.content, tags: [...page.tags, ...kept] }];
}
