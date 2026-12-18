import { COMMENT_KIND } from '@stufftr/core/nostr/comments';
import { getManifestAvailableKinds } from '@stufftr/manifest/manifestMappings';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import type { FetchFilter, SignedEvent } from '@stufftr/signer';
import { addressOf } from './threads';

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

export const buildFetchFilter = ({
  ids,
  authors,
  kinds,
  search,
  limit,
  since,
  until,
  filterTags,
  tagFilters,
}: {
  ids?: string[];
  authors?: string[];
  kinds?: number[];
  search?: string;
  limit?: number;
  since?: number;
  until?: number;
  filterTags?: string;
  tagFilters?: Record<string, string[]>;
}): FetchFilter => {
  const filter: FetchFilter = {
    ids,
    authors,
    kinds,
    search,
    limit,
    since,
    until,
  };

  const fromAttribute = parseFilterTags(filterTags);
  const mergedTagFilters: Record<string, string[]> = {
    ...fromAttribute,
    ...(tagFilters ?? {}),
  };

  for (const [tag, values] of Object.entries(mergedTagFilters)) {
    if (!tag.startsWith('#') || values.length === 0) continue;
    filter[tag as `#${string}`] = values;
  }

  return filter;
};

export const buildFetchFilters = ({
  filters,
  ids,
  authors,
  kinds,
  search,
  limit,
  since,
  until,
  filterTags,
  tagFilters,
}: {
  filters?: FetchFilter[];
  ids?: string[];
  authors?: string[];
  kinds?: number[];
  search?: string;
  limit?: number;
  since?: number;
  until?: number;
  filterTags?: string;
  tagFilters?: Record<string, string[]>;
}): FetchFilter | FetchFilter[] => {
  if (filters && filters.length > 0) {
    return filters;
  }
  return buildFetchFilter({
    ids,
    authors,
    kinds,
    search,
    limit,
    since,
    until,
    filterTags,
    tagFilters,
  });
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

/** What <str-post-feed> asks relays for */
export interface FeedQuery {
  filters?: FetchFilter[];
  ids?: string[];
  authors?: string[];
  kinds?: number[];
  manifest?: NostrPostManifest;
  search?: string;
  limit?: number;
  since?: number;
  until?: number;
  filterTags?: string;
  tagFilters?: Record<string, string[]>;
  /** Alternatives: the posts match any of them (a list's links, `listLinkFilters`, #698) */
  linkFilters?: Record<string, string[]>[];
}

/** Whether a feed has at least one filter set: without any it loads nothing */
export const asksForSomething = (
  query: Omit<FeedQuery, 'authors'> & { authors?: string | readonly string[] }
): boolean =>
  [query.authors, query.kinds, query.ids, query.filters, query.linkFilters].some(
    (list) => !!list?.length
  ) ||
  [query.since, query.until].some((time) => time !== undefined) ||
  [query.search, query.filterTags].some((text) => !!text?.trim()) ||
  Object.keys(query.tagFilters ?? {}).length > 0;

/**
 * The feed's relay filters. Kinds: `kinds`, else the manifest's, else notes. With `linkFilters`,
 * one filter for each of them (the posts link to any)
 */
export const buildFeedFilters = ({
  linkFilters,
  ...query
}: FeedQuery): FetchFilter | FetchFilter[] => {
  const built = buildFetchFilters({
    ...query,
    kinds: query.kinds?.length
      ? query.kinds
      : query.manifest
        ? getManifestAvailableKinds(query.manifest)
        : [1],
    limit: query.limit ?? DEFAULT_LIMIT,
  });
  if (!linkFilters?.length) return built;
  return [built].flat().flatMap((filter) => linkFilters.map((link) => ({ ...filter, ...link })));
};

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
