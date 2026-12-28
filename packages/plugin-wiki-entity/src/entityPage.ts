/**
 * @stufftr/plugin-wiki-entity - Creating the pages of unlinked entities when a post is published
 *
 * The picker's `wiki-entity-page` field action (before publishing): an unlinked entity (e.g. a performer an AI read from a post)
 * gets its page created from its `prefill` (name and links), and the post links it (`a` tag),
 * like the venue hub does for venues. Always optional: the user unticks it next to the publish
 * button (`createPage`); without a page the entity stays as its name and links. A page that
 * appeared meanwhile (found by the entity's links) is linked instead, and so is one an earlier
 * try made when publishing failed after it (remembered here, or the user's own page with the
 * entity's name at its slug), so trying again doesn't make another. A slug another entity has
 * gets the first free qualifier (a profile handle, a genre, …), as in the wiki composer; when
 * none is free, nothing is published, so another entity's page is never overwritten.
 */

import { pageFilters, pageIds } from '@stufftr/core/nostr/nip73';
import { dTagOf } from '@stufftr/core/nostr/tags';
import { refIds } from '@stufftr/manifest/refValues';
import { type ManifestReference, resolveManifestRef } from '@stufftr/manifest/registered';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import type { PublishEvent } from '@stufftr/plugins/actions';
import { getField } from '@stufftr/plugins/fields';
import type { PostField } from '@stufftr/plugins/types';
import { fetchEvents, getPublicKey } from '@stufftr/signer';
import {
  buildWikiATag,
  checkEntitySlug,
  DEFAULT_WIKI_RELAYS,
  defaultResolver,
  distinguishingSuggestions,
  entityDTagFor,
  entityTitleFor,
  entityTypeAffixes,
  fetchEntityVersions,
  manifestToWikiEvent,
  type WikiEvent,
} from '@stufftr/wiki';
import { matchesEntityType, type WikiEntityConfig, type WikiEntityData } from './core';
import { prefillOf } from './entityJson';

type Tag = [string, ...string[]];

/** Whether publishing creates the entity's page: unlinked, named, and wanted (`createPage`) */
export const createsPage = (entity: WikiEntityData): boolean =>
  Boolean(entity.unlinked && entity.displayName) &&
  (entity.createPage ?? refIds(entity).length > 0);

/** The form data of the entity's new page: its prefill, else its name and ids */
export const pageData = (
  entity: WikiEntityData,
  manifest: NostrPostManifest
): Record<string, unknown> =>
  entity.prefill ??
  prefillOf(manifest, {
    name: entity.displayName ?? '',
    ids: entity.externalIds,
    links: entity.links ?? [],
  });

/** The entity's page published since it was read (by its links, of its type), e.g. by another post */
async function existingPage(
  entity: WikiEntityData,
  manifest: Parameters<typeof entityTypeAffixes>[0],
  relays: string[]
) {
  const filters = pageFilters(refIds(entity));
  if (!filters.length) return undefined;
  const events = (await fetchEvents(filters, relays).catch(() => [])) as WikiEvent[];
  const affixes = entityTypeAffixes(manifest);
  return (
    defaultResolver(events.filter((e) => matchesEntityType(dTagOf(e) ?? '', affixes))) ?? undefined
  );
}

/** Pages created here, by entity type and entity: a publish tried again links them */
const createdPages = new Map<string, Tag>();

/** Forget the pages created here (tests) */
export const forgetCreatedPages = (): void => createdPages.clear();

const createdKey = (manifestId: string, entity: WikiEntityData): string =>
  JSON.stringify([manifestId, entity.displayName?.trim().toLowerCase(), refIds(entity).sort()]);

/** A page title's name: without its " (qualifier)", compared loosely */
const nameKey = (title: string): string =>
  title
    .replace(/\s*\([^)]*\)\s*$/, '')
    .trim()
    .toLowerCase();

/**
 * The user's own page at `dTag` with the entity's name and links: made for it by an earlier try
 * whose post wasn't published (e.g. a relay or the signer failed after the page)
 */
async function ownPageAt(dTag: string, entity: WikiEntityData, relays: string[]) {
  const [versions, pubkey] = await Promise.all([
    fetchEntityVersions(dTag, relays).catch(() => []),
    getPublicKey().catch(() => undefined),
  ]);
  const name = nameKey(entity.displayName ?? '');
  return versions.find(
    (v) =>
      v.pubkey === pubkey &&
      nameKey(v.tags.find((t) => t[0] === 'title')?.[1] ?? '') === name &&
      refIds(entity).every((id) => pageIds(v.tags).includes(id))
  );
}

/**
 * Creates the unlinked entity's page and returns the tag that links the post to it (`a`); no
 * tags when it doesn't create one (`createsPage`). Rejects, so nothing is published, when the
 * page can't be made: no entity manifest, no free slug, or no relay took it. `publish` is the
 * `wiki-entity-page` action's (its output contract is checked before signing).
 */
export async function createEntityPage(
  value: unknown,
  field: PostField,
  publish: PublishEvent
): Promise<Tag[]> {
  const entity = value as WikiEntityData;
  if (!entity || typeof entity !== 'object' || !createsPage(entity)) return [];
  const config = (field.input ?? {}) as WikiEntityConfig;
  const relays = config.relays ?? DEFAULT_WIKI_RELAYS;
  const ref = config.entityManifest as ManifestReference;
  const manifest = await resolveManifestRef(ref, relays);
  if (!manifest) throw new Error(`Can't create the page of ${entity.displayName}: no page type`);

  const created = createdPages.get(createdKey(manifest.id, entity));
  if (created) return [created];
  const existing = await existingPage(entity, manifest, relays);
  if (existing) return [['a', buildWikiATag(existing.pubkey, dTagOf(existing) ?? '')]];

  const data = pageData(entity, manifest);
  const baseDTag = entityDTagFor(manifest, data);
  const own = baseDTag ? await ownPageAt(baseDTag, entity, relays) : undefined;
  if (own && baseDTag) return [['a', buildWikiATag(own.pubkey, baseDTag)]];
  const candidates = distinguishingSuggestions(manifest, data, (f, v) =>
    getField(f.uiPlugin)?.qualifiers?.(v, f)
  );
  const { status, qualifier } = await checkEntitySlug(manifest, data, { candidates, relays });
  const dTag = entityDTagFor(manifest, data, qualifier);
  if (status === 'taken' || !dTag) {
    throw new Error(
      `Another page already has the name ${entity.displayName}: create its page with "Create page", or untick it`
    );
  }
  // A published manifest's address: the page links it, like posts do
  const manifestRef = typeof ref === 'string' && ref.startsWith('30078:') ? ref : undefined;
  const unsigned = manifestToWikiEvent(manifest, data, {
    dTag,
    title: entityTitleFor(manifest, data, qualifier),
    manifestRef,
  });
  const signed = await publish(unsigned, relays).catch((error: unknown) => {
    const why = error instanceof Error ? error.message : String(error);
    throw new Error(`Could not publish the page of ${entity.displayName}: ${why}`);
  });
  const tag: Tag = ['a', buildWikiATag(signed.pubkey, dTag)];
  createdPages.set(createdKey(manifest.id, entity), tag);
  return [tag];
}
