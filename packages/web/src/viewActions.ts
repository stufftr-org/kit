/**
 * Plugins' controls for a post (actions at `event-header`, `@stufftr/plugins/actions`), shown in
 * <str-post-view>'s header, e.g. the list plugin's Save for manifests with `lists`
 */

import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { actionsFor } from '@stufftr/plugins/actions';
import { nothing } from 'lit';
import { html as staticHtml, unsafeStatic } from 'lit/static-html.js';

/** The event's address if it's addressable, else its id (none for an unsigned preview) */
export const eventTarget = (event: DisplayableEvent): string | undefined => {
  const dTag = event.tags.find((t) => t[0] === 'd')?.[1];
  return event.kind >= 30000 && event.kind < 40000 && dTag !== undefined
    ? `${event.kind}:${event.pubkey}:${dTag}`
    : event.id;
};

export function renderEventActions(
  event: DisplayableEvent,
  manifest: NostrPostManifest | undefined
) {
  const target = eventTarget(event);
  if (!manifest || !target) return nothing;
  return actionsFor('event-header', manifest).flatMap((action) => {
    if (!action.tagName) return [];
    const tag = unsafeStatic(action.tagName);
    return staticHtml`<${tag} class="view-action" .target=${target} .manifest=${manifest}></${tag}>`;
  });
}
