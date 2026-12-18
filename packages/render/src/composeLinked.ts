/**
 * @stufftr/render - `composeLinked` (#698): "Add" beside a list on an entity page, a post of
 * another type linking the viewed page (format 2's section `add`). The logic: what the action asks
 * for, from its params and `/host/event`, and what the composer starts with. `<str-render>`
 * dispatches it as `str-compose-linked`; `<str-compose-linked>` (`/web`) opens the composer.
 */

import type { NostrPostManifest } from '@stufftr/manifest/types';
import { isListField, listValue } from '@stufftr/manifest/valueSchema';
import type { HostState } from './runtime';

/** The DOM event `<str-render>` dispatches for the action (bubbling, composed) */
export const COMPOSE_LINKED_EVENT = 'str-compose-linked';

/** What to compose: the post type, its field that links the page, and the page's link */
export interface ComposeLinkedRequest {
  /** The post type: its manifest's id or `30078:` address */
  manifest: string;
  /** Its field that links the viewed page */
  field: string;
  /** The viewed page: its address, else its event id (`/host/event`) */
  link: string;
}

/** The request of a `composeLinked` action; a reason when it can't run */
export function composeLinkedRequest(
  params: Record<string, unknown> | undefined,
  host: HostState | undefined
): ComposeLinkedRequest | string {
  const manifest = params?.manifest;
  const field = params?.field;
  if (typeof manifest !== 'string' || !manifest) return 'composeLinked needs `manifest`';
  if (typeof field !== 'string' || !field) return 'composeLinked needs `field`';
  const link = host?.event?.address ?? host?.event?.id;
  if (!link) return 'composeLinked runs on a viewed post (`/host/event`)';
  return { manifest, field, link };
}

/** What the composer starts with: the field linking the page (a list for a field taking several) */
export function composeLinkedPrefill(
  post: NostrPostManifest,
  request: Pick<ComposeLinkedRequest, 'field' | 'link'>
): Record<string, unknown> {
  const field = post.fields.find((f) => f.id === request.field);
  if (!field) return {};
  return { [field.id]: isListField(field) ? listValue(request.link) : request.link };
}
