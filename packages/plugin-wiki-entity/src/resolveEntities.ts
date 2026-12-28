/**
 * @stufftr/plugin-wiki-entity - Entities to their pages
 *
 * Finds the wiki pages of entities given by name and links (`entityItems`): first by their
 * ids and links (`#i`, `#r`, e.g. the same Instagram profile), then by the d-tag an entity
 * of the type with that name gets. A page found by name whose links are all different is another
 * entity with the same name. Entities without a page stay as unlinked values (their links still
 * written as tags), with a suggestion to create the page; pages missing some of the links get
 * a suggestion to add them. Used by the picker's `parseJson`, e.g. for performers an AI read
 * from a post.
 */

import { formatAddress } from '@stufftr/core/nostr/address';
import { pageFilters, pageIds } from '@stufftr/core/nostr/nip73';
import { dTagOf } from '@stufftr/core/nostr/tags';
import { resolveManifestRef } from '@stufftr/manifest/registered';
import type { FormJsonSuggestion } from '@stufftr/plugins/types';
import { fetchEvents } from '@stufftr/signer';
import {
  DEFAULT_WIKI_RELAYS,
  defaultResolver,
  entityTypeAffixes,
  groupByDTag,
  WIKI_KIND,
  type WikiEvent,
} from '@stufftr/wiki';
import {
  entityDataOf,
  entityTypeDTag,
  matchesEntityType,
  type WikiEntityConfig,
  type WikiEntityData,
} from './core';
import { type EntityItem, linkFields } from './entityJson';

const idsOf = (item: EntityItem): string[] => [...item.ids, ...item.links];

const addressOf = (event: WikiEvent): string =>
  formatAddress({ kind: WIKI_KIND, pubkey: event.pubkey, d: dTagOf(event) ?? '' });

/** The resolved page among `events` (one entity's versions, possibly of several entities) */
const pageOf = (events: WikiEvent[]): WikiEvent | undefined => {
  const [first] = [...groupByDTag(events).values()];
  return (first && defaultResolver(first)) ?? undefined;
};

/** What to add to the page: the item's links it doesn't have */
const missingLinks = (
  item: EntityItem,
  page: WikiEvent,
  linkFieldIds: string[]
): Record<string, unknown> | undefined => {
  const known = pageIds(page.tags);
  if (idsOf(item).every((id) => known.includes(id))) return undefined;
  const prefill = Object.fromEntries(
    linkFieldIds.flatMap((id) => (id in item.prefill ? [[id, item.prefill[id]]] : []))
  );
  return Object.keys(prefill).length ? prefill : undefined;
};

/**
 * The entities of `items` as picker values: their pages where found, else unlinked values; and
 * suggestions to create or update pages
 */
export async function resolveEntities(
  items: EntityItem[],
  config: Pick<WikiEntityConfig, 'entityManifest' | 'relays'> = {}
): Promise<{ entities: WikiEntityData[]; suggestions: FormJsonSuggestion[] }> {
  const manifest = await resolveManifestRef(config.entityManifest, config.relays);
  const affixes = manifest ? entityTypeAffixes(manifest) : { prefix: '', suffix: '' };
  const linkFieldIds = manifest ? linkFields(manifest).map((f) => f.id) : [];
  const dTags = items.map((item) => entityTypeDTag(item.name, affixes));
  const ids = [...new Set(items.flatMap(idsOf))];
  const wantedDTags = [...new Set(dTags.filter(Boolean))];
  const filters = [
    ...(wantedDTags.length ? [{ kinds: [WIKI_KIND], '#d': wantedDTags }] : []),
    ...pageFilters(ids),
  ];
  const events = filters.length
    ? ((await fetchEvents(filters, config.relays ?? DEFAULT_WIKI_RELAYS).catch(
        () => []
      )) as WikiEvent[])
    : [];
  const ofType = events.filter((e) => matchesEntityType(dTagOf(e) ?? '', affixes));

  const entities: WikiEntityData[] = [];
  const suggestions: FormJsonSuggestion[] = [];
  items.forEach((item, i) => {
    const own = idsOf(item);
    const byLink = pageOf(ofType.filter((e) => pageIds(e.tags).some((id) => own.includes(id))));
    const byName = pageOf(
      ofType.filter((e) => e.tags.some((t) => t[0] === 'd' && t[1] === dTags[i]))
    );
    // Same name, but none of the same links: another entity with that name
    const sameName =
      byName &&
      (own.length === 0 ||
        pageIds(byName.tags).length === 0 ||
        pageIds(byName.tags).some((id) => own.includes(id)));
    const page = byLink ?? (sameName ? byName : undefined);
    const unlinked: WikiEntityData = {
      dTag: '',
      resolvedPubkey: '',
      externalIds: item.ids,
      ...(item.links.length > 0 ? { links: item.links } : {}),
      displayName: item.name,
      unlinked: true,
      prefill: item.prefill,
    };
    if (!page) {
      entities.push(unlinked);
      suggestions.push({ label: item.name, action: 'create', prefill: item.prefill });
      return;
    }
    const entity = entityDataOf(page);
    if (entities.some((e) => !e.unlinked && e.dTag === entity.dTag)) return;
    entities.push({
      ...entity,
      externalIds: [...new Set([...entity.externalIds, ...item.ids])],
      // Found, not confirmed: the user checks it's this entity
      match: { by: byLink ? 'link' : 'name', instead: unlinked },
    });
    const missing = missingLinks(item, page, linkFieldIds);
    if (missing) {
      suggestions.push({
        label: entity.displayName ?? item.name,
        action: 'update',
        address: addressOf(page),
        prefill: missing,
      });
    }
  });
  return { entities, suggestions };
}
