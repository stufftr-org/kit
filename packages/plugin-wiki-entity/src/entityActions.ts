/**
 * @stufftr/plugin-wiki-entity - The picker's field actions (#598, ADR-0020)
 *
 * - `wiki-entity-page` (before publishing): creates the pages of unlinked entities the author left
 *   ticked (`createEntityPage`), so the post links them; runs per entity of a list. Its summary
 *   next to the publish button (`<str-wiki-entity-publish>`) has a tick per entity.
 * - `wiki-entity-resolve`: names read from JSON become the entities' pages, found by link or name
 *   (`resolveEntities`); unlinked values for the others, with suggestions.
 */

import { getManifest } from '@stufftr/manifest/registered';
import type { PublishStepAction, ResolveAction } from '@stufftr/plugins/actions';
import type { PostField } from '@stufftr/plugins/types';
import type { WikiEntityPickerConfig } from './core';
import { entityItems } from './entityJson';

const isMultiple = (field: PostField): boolean =>
  (field.input as WikiEntityPickerConfig | undefined)?.multiple === true;

export const wikiEntityPageAction: PublishStepAction = {
  id: 'wiki-entity-page',
  label: 'Create the pages of new entities',
  field: 'wiki-entity-picker',
  trigger: 'beforePublish',
  output: { events: [{ kind: 30818, requiredTags: ['d'] }] },
  needs: { consent: ['sign-events'] },
  tagName: 'str-wiki-entity-publish',
  // Loaded lazily, like the venue's page
  run: async ({ value, field, publish }) => {
    if (!field) return undefined;
    const { createEntityPage } = await import('./entityPage');
    return { tags: await createEntityPage(value, field, publish) };
  },
};

export const wikiEntityResolveAction: ResolveAction = {
  id: 'wiki-entity-resolve',
  label: 'Find pages by name',
  field: 'wiki-entity-picker',
  trigger: 'resolve',
  run: async ({ value, field }) => {
    const config = (field.input as WikiEntityPickerConfig | undefined) ?? {};
    const manifest = getManifest(config.entityManifest);
    const { resolveEntities } = await import('./resolveEntities');
    const { entities, suggestions } = await resolveEntities(entityItems(value, manifest), config);
    const picked = isMultiple(field) ? entities : entities[0];
    return { value: entities.length ? picked : undefined, suggestions };
  },
};

export const wikiEntityActions: [PublishStepAction, ResolveAction] = [
  wikiEntityPageAction,
  wikiEntityResolveAction,
];
