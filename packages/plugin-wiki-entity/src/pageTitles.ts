/**
 * @stufftr/plugin-wiki-entity - What a picker's value shows in a post's view
 * (`<str-wiki-entity-view>`), framework-free: the linked pages and their titles, the entities
 * without a page by name and links. A page of the entity type created after the post, with one of
 * their ids or links, shows them as linked.
 */

import { newestFirst, newestOf } from '@stufftr/core/helpers/compare';
import { pageFilters, pageIds } from '@stufftr/core/nostr/nip73';
import { dTagOf } from '@stufftr/core/nostr/tags';
import { namedRef, refIds } from '@stufftr/manifest/refValues';
import { fetchEvents } from '@stufftr/signer';
import { type EntityTypeAffixes, WIKI_KIND, type WikiEvent } from '@stufftr/wiki';
import { matchesEntityType, pickedEntities, type WikiEntityData } from './core';

/** The entities with a page, once each */
export const linkedEntities = (value: unknown): WikiEntityData[] => {
  const linked = pickedEntities(value as WikiEntityData | WikiEntityData[] | null).filter(
    (e) => !e.unlinked && e.dTag
  );
  return linked.filter((e, i) => linked.findIndex((o) => o.dTag === e.dTag) === i);
};

/**
 * The pages a picker's value shows, from one request: the linked entities' (by d-tag), and those
 * with one of the other entities' ids or links, created after the post
 */
export async function entityPages(value: unknown, relays: string[]): Promise<WikiEvent[]> {
  const dTags = linkedEntities(value).map((e) => e.dTag);
  const ids = [
    ...new Set(
      pickedEntities(value)
        .filter((e) => e.unlinked)
        .flatMap(refIds)
    ),
  ];
  const filters = [
    ...(dTags.length ? [{ kinds: [WIKI_KIND], '#d': dTags }] : []),
    ...pageFilters(ids),
  ];
  if (!filters.length) return [];
  return (await fetchEvents(filters, relays).catch(() => [])) as WikiEvent[];
}

/** The pages' titles by d-tag, the newest version's; d-tags without one are left out */
export const titlesOf = (pages: WikiEvent[]): Map<string, string> => {
  const titles = new Map<string, string>();
  for (const event of [...pages].sort(newestFirst).reverse()) {
    const dTag = dTagOf(event);
    const title = event.tags.find((t) => t[0] === 'title')?.[1];
    if (dTag && title) titles.set(dTag, title);
  }
  return titles;
};

/** The pages' titles by d-tag, from one request for all of them */
export async function pageTitles(
  entities: WikiEntityData[],
  relays: string[]
): Promise<Map<string, string>> {
  return titlesOf(await entityPages(linkedEntities(entities), relays));
}

/** An entity without a page as the newest page of the type created later with one of its ids or links */
const withLaterPage = (entity: WikiEntityData, pages: WikiEvent[]): WikiEntityData => {
  const ids = refIds(entity);
  const page =
    entity.unlinked && entity.displayName
      ? newestOf(pages.filter((p) => pageIds(p.tags).some((id) => ids.includes(id))))
      : undefined;
  return page
    ? {
        dTag: dTagOf(page) ?? '',
        resolvedPubkey: page.pubkey,
        externalIds: entity.externalIds,
        displayName: entity.displayName,
      }
    : entity;
};

/** What a view lists of a picker's value */
export interface EntityRows {
  /** The entities with a page */
  linked: WikiEntityData[];
  /** The entities without a page, by name, with their web links */
  named: { name: string; links: string[] }[];
}

/**
 * The rows of a picker's value, with the loaded `pages` (`entityPages`): a page of the type
 * (`affixes`) with an unlinked entity's id or link shows it as linked
 */
export const entityRows = (
  value: unknown,
  pages: WikiEvent[] = [],
  affixes?: EntityTypeAffixes
): EntityRows => {
  const ofType = affixes ? pages.filter((p) => matchesEntityType(dTagOf(p) ?? '', affixes)) : pages;
  const values = pickedEntities(value).map((entity) => withLaterPage(entity, ofType));
  return {
    linked: linkedEntities(values),
    named: values.flatMap((e) => (e.unlinked ? (namedRef(e) ?? []) : [])),
  };
};
