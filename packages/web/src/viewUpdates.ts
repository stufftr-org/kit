/**
 * The applied update comments under an event (`StrPost`'s card). The logic is
 * `@stufftr/posts`' updates and `@stufftr/core/eventUpdates`.
 */

import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import { fieldLabel } from '@stufftr/manifest/manifest';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { appliedUpdates } from '@stufftr/posts';
import type { TemplateResult } from 'lit';
import { html, nothing } from 'lit';

/** What update comments are read with: their post, its post type and names from relays */
export interface UpdateContext {
  /** The post as published */
  event?: DisplayableEvent | undefined;
  manifest?: NostrPostManifest | undefined;
  names?: ReadonlyMap<string, string> | undefined;
}

/** A field as its form calls it, else its id */
export const fieldName = (manifest: NostrPostManifest | undefined, id: string): string => {
  const field = manifest?.fields.find((f) => f.id === id);
  return field ? fieldLabel(field) : id;
};

/**
 * Render the collapsible update-comments section shown beneath an event.
 * Returns nothing when there are no update comments of the event's editors to show.
 */
export const renderUpdateComments = (
  interactionEvents: DisplayableEvent[] | undefined,
  editors: ReadonlySet<string>,
  /** The post, for the changes made with tags, and the names of pages and people they add */
  { event, manifest, names }: UpdateContext = {}
): TemplateResult | typeof nothing => {
  const updates = appliedUpdates(interactionEvents, editors, event, manifest, names);
  if (updates.length === 0) return nothing;

  return html`
    <details class="view-updates">
      <summary class="view-updates-summary">
        ${updates.length} applied update${updates.length > 1 ? 's' : ''}
      </summary>
      <ul class="view-updates-list">
        ${updates.map((u) => html`<li><strong>${fieldName(manifest, u.fieldId)}</strong>: ${u.rawValue}</li>`)}
      </ul>
    </details>
  `;
};
