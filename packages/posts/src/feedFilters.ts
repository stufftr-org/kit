import { COMMENT_KIND } from '@stufftr/core/nostr/comments';
import {
  type ListPlace,
  matchesFilters,
  type PostFilter,
  type ResolvedFilter,
  type ResolveOptions,
  relayFilters,
  resolveFilters,
} from '@stufftr/manifest/listFilters';
import { getManifestAvailableKinds } from '@stufftr/manifest/manifestMappings';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import type { FetchFilter, SignedEvent } from '@stufftr/signer';
import { addressOf, withoutAnswers } from './threads';

export const parseFilterTags = (input?: string): Record<string, string[]> => {
  if (!input) return {};

  const parsed: Record<string, string[]> = {};
  const entries = input
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);

  for (const entry of entries) {
    const separatorIndex = entry.indexOf(':');
    if (separatorIndex <= 0) continue;

    const rawTag = entry.slice(0, separatorIndex).trim();
    const value = entry.slice(separatorIndex + 1).trim();
    if (!rawTag || !value) continue;

    const tag = rawTag.startsWith('#') ? rawTag : `#${rawTag}`;
    if (!parsed[tag]) parsed[tag] = [];
    parsed[tag].push(value);
  }

  return parsed;
};

/**
 * The relay filter for the posts made with a manifest: its kinds, labelled with its id (the
 * coordinator's `l` tag), so other events of the same kinds stay out, e.g. other apps' kind 30078
 * data (#668). A manifest with `linkManifest: false` writes no label: its kinds only.
 */
export const manifestPostsFilter = (
  manifest: NostrPostManifest,
  filter: Omit<FetchFilter, 'kinds'> = {}
): FetchFilter => ({
  ...filter,
  kinds: getManifestAvailableKinds(manifest),
  ...(manifest.linkManifest === false ? {} : { '#l': [manifest.id] }),
});

/** Events asked for by default */
const DEFAULT_LIMIT = 20;

/** What <str-post-feed> shows, as its properties give it */
export interface FeedQuery {
  /** Any of these; without them one, of `authors` and the tags */
  filters?: readonly PostFilter[];
  /** What holds for all of them, besides `ids`, `kinds`, `since`, `until`, `search`, `limit` */
  within?: PostFilter;
  place?: ListPlace;
  ids?: string[];
  /** Pubkeys, or addresses of lists of people */
  authors?: string | readonly string[];
  kinds?: number[];
  manifest?: NostrPostManifest;
  search?: string;
  limit?: number;
  since?: number;
  until?: number;
  filterTags?: string;
  tagFilters?: Readonly<Record<string, readonly string[]>>;
  /** Answers to posts that aren't in the feed too (#1100) */
  replies?: boolean;
}

const isGiven = (value: unknown): boolean =>
  value !== undefined && !(Array.isArray(value) && value.length === 0) && value !== '';

const given = (filter: Record<string, unknown>): PostFilter =>
  Object.fromEntries(Object.entries(filter).filter(([, value]) => isGiven(value))) as PostFilter;

/** The filters of a feed: `filters`, else one of its `authors` and tags (its HTML shorthand) */
export const feedFilters = (query: FeedQuery): readonly PostFilter[] =>
  query.filters ?? [
    given({
      authors: query.authors,
      ...parseFilterTags(query.filterTags),
      ...Object.fromEntries(
        Object.entries(query.tagFilters ?? {}).filter(([tag]) => tag.startsWith('#'))
      ),
    }),
  ];

/** What holds for all of a feed's filters */
const feedWithin = ({
  within,
  place,
  ids,
  kinds,
  since,
  until,
  search,
}: FeedQuery): PostFilter => ({
  ...within,
  ...given({ place, ids, kinds, since, until, search: search?.trim() }),
});

/** Whether a feed has at least one filter set: without any it loads nothing */
export const asksForSomething = (query: FeedQuery): boolean =>
  Object.keys(feedWithin(query)).length > 0 ||
  feedFilters(query).some((filter) => Object.keys(filter).length > 0);

/** A feed's query with its lists read */
export interface ResolvedFeed {
  /** What relays are asked; none: nothing can match */
  filters: FetchFilter[];
  /** Whether an event is one of the feed's: relays can't check everything */
  matches: (event: SignedEvent) => boolean;
  /** The feed's posts among these: those that match, answers only as the query wants them */
  posts: (events: readonly SignedEvent[]) => SignedEvent[];
  /** Whose posts these are, when every filter says so */
  authors?: string[];
}

/** Whether a filter asks for the answers to something, or for posts by their id */
const asksForAnswers = ({ ids, links, tags = {} }: ResolvedFilter): boolean =>
  ids !== undefined || links !== undefined || '#e' in tags || '#a' in tags;

/** A feed's posts among events, for its filters as read */
function postsOf(
  filters: readonly ResolvedFilter[],
  within: ResolvedFilter,
  replies = false
): ResolvedFeed['posts'] {
  const asking = asksForAnswers(within) ? filters : filters.filter(asksForAnswers);
  return (events) => {
    const matching = events.filter((event) => matchesFilters(event, filters, within));
    if (replies) return matching;
    return withoutAnswers(matching, (event) => matchesFilters(event, asking, within));
  };
}

/**
 * Reads the lists a feed's query names and gives its relay filters. Kinds: `kinds`, else the
 * manifest's, else notes. `onChange`: one of the lists changed, so it has to be resolved again
 */
export async function resolveFeed(
  query: FeedQuery,
  options: ResolveOptions = {}
): Promise<ResolvedFeed> {
  const [filters, [within]] = await Promise.all([
    resolveFilters(feedFilters(query), options),
    resolveFilters([feedWithin(query)], options),
  ]);
  if (!within) return { filters: [], matches: () => false, posts: () => [] };
  const authors = filters.map((filter) => filter.authors ?? within.authors);
  return {
    filters: relayFilters(filters, within, {
      kinds: query.manifest ? getManifestAvailableKinds(query.manifest) : [1],
      limit: query.limit ?? DEFAULT_LIMIT,
    }),
    matches: (event) => matchesFilters(event, filters, within),
    posts: postsOf(filters, within, query.replies),
    ...(authors.every(Boolean) ? { authors: [...new Set(authors.flatMap((a) => a ?? []))] } : {}),
  };
}

export const buildInteractionLoadKey = (events: SignedEvent[]): string => {
  return events
    .map((event) => event.id)
    .sort()
    .join(',');
};

export const mergeUniqueEventsById = (
  currentEvents: SignedEvent[],
  incomingEvents: SignedEvent[]
): SignedEvent[] => {
  const mergedById = new Map(currentEvents.map((event) => [event.id, event]));
  for (const event of incomingEvents) {
    mergedById.set(event.id, event);
  }
  return [...mergedById.values()];
};

/**
 * Relay filters for the comments and reactions of `events`: by id, and for addressable events
 * by address too, so comments on their earlier versions come along
 */
export const interactionFilters = (
  events: SignedEvent[],
  options: { comments?: boolean; reactions?: boolean }
): FetchFilter[] => {
  const ids = events.map((event) => event.id);
  if (ids.length === 0) return [];
  const addresses = events.flatMap((event) => addressOf(event) ?? []);
  // Other events that aren't notes get NIP-22 comments by id
  const otherIds = events.filter((e) => e.kind !== 1 && !addressOf(e)).map((e) => e.id);
  const limit = Math.max(ids.length * 10, 50);
  const filters: FetchFilter[] = [];
  if (options.comments) {
    // Kind-1 replies to notes (NIP-10)
    filters.push({ kinds: [1], '#e': ids, limit });
    // NIP-22 comments on any version of an addressable event
    if (addresses.length > 0) filters.push({ kinds: [COMMENT_KIND], '#A': addresses, limit });
    if (otherIds.length > 0) filters.push({ kinds: [COMMENT_KIND], '#E': otherIds, limit });
  }
  if (options.reactions) {
    filters.push({ kinds: [7], '#e': ids, limit });
    // NIP-25 reactions to any version of an addressable event
    if (addresses.length > 0) filters.push({ kinds: [7], '#a': addresses, limit });
  }
  return filters;
};
