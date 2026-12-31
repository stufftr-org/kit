/** A list's threads with the reader's drafts among them (#980): what to show, without drawing it */

import type { FetchFilter, SignedEvent } from '@stufftr/signer';
import { type DraftPost, draftOfEvent, draftsFor } from './draftPosts';
import { buildThreads, type FeedThread, isReplyEvent } from './threads';

export interface FeedOfDrafts {
  events: SignedEvent[];
  /** Replies and reactions to them */
  interactionEvents: SignedEvent[];
  /** What the list asked the relays for; none yet: only drafts of replies are added */
  filters?: FetchFilter | readonly FetchFilter[];
  itemFilter?: (event: SignedEvent) => boolean;
  /** The list's posts among events (`resolveFeed`'s `posts`): a draft of an answer may not be one */
  posts?: (events: readonly SignedEvent[]) => SignedEvent[];
  /** The reader wants to see only their drafts */
  isOnlyDrafts?: boolean;
}

export interface ListedDrafts {
  threads: FeedThread[];
  /** Those that can't be published yet: they have no post to show */
  unfinished: DraftPost[];
  /** How many drafts are in the list */
  count: number;
}

const eventsOf = (drafts: readonly DraftPost[]): SignedEvent[] =>
  drafts.flatMap(({ event }) => event ?? []);

/** The threads with the drafts that belong in the list, and the drafts of replies to its posts */
export function draftsInFeed(feed: FeedOfDrafts): ListedDrafts {
  const { events, interactionEvents, filters, itemFilter, isOnlyDrafts = false } = feed;
  const { posts: listed = (all) => [...all] } = feed;
  const found = filters ? draftsFor(filters) : [];
  const own = eventsOf(found).filter((event) => !itemFilter || itemFilter(event));
  const shown = new Set(listed([...events, ...own]).map(({ id }) => id));
  const posts = own.filter(({ id }) => shown.has(id));
  const replies = eventsOf(draftsFor({})).filter(isReplyEvent);
  const all = buildThreads([...events, ...posts], [...interactionEvents, ...replies]);
  const unfinished = found.filter(({ event }) => !event);
  const count = posts.length + unfinished.length;
  return {
    threads: isOnlyDrafts && count > 0 ? all.filter(({ root }) => draftOfEvent(root.id)) : all,
    unfinished,
    count,
  };
}
