/**
 * Entity creators: a plugin can offer its own "create" form for the entity
 * types it knows how to fill, e.g. the venue plugin creates a venue's wiki page
 * from an OpenStreetMap search. The wiki-entity picker shows that form for
 * "+ Create" instead of a blank wiki composer.
 *
 * A creator is an action (`registerAction`, `@stufftr/plugins/actions`) at the place
 * `entity-create`: its form is a custom element with `manifest`, `query` and `relays`
 * properties. When it has created or found the entity it dispatches
 * `wiki-entity-created` with `{ dTag, pubkey, displayName }`.
 */

import type { NostrPostManifest } from '@stufftr/manifest/types';
import { type Action, actionsFor } from '@stufftr/plugins/actions';

/** Detail of `wiki-entity-created` */
export interface CreatedEntity {
  dTag: string;
  pubkey: string;
  displayName?: string;
}

/**
 * The creator for a manifest's entity type, if a plugin registered one: an action at the place
 * `entity-create` with a `tagName` and `matches`
 */
export const entityCreatorFor = (manifest: NostrPostManifest): Action | undefined =>
  actionsFor('entity-create', manifest).find((action) => action.tagName);
