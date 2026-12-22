/**
 * Writing a manifest is composing a post of the manifest form (#560, Q40.2): `editManifest` makes
 * a `StrPost` the editor of one, a manifest to start from or none. Its post type is the form
 * (`manifestFormEnvelope`), its values the manifest's keys and body, its Form / JSON switch shows
 * the manifest itself (`manifestFormJson`) and Publish publishes it as its kind-30078 event
 * (`manifestPublisher`). A `StrPost` editing a manifest's own event (kind 30078 with a manifest's
 * d tag) does it by itself (`bindManifestEvent`).
 */

import type { Envelope } from '@stufftr/manifest/envelope';
import { NIP78_KIND, parseManifestDTag } from '@stufftr/manifest/nip78';
import type { JsonCodec } from '@stufftr/render/manifestForm';
import type { Publisher } from './postEvents';

/** What `editManifest` sets on the post */
export interface ManifestEditing extends HTMLElement {
  manifest?: unknown;
  values?: Record<string, unknown>;
  jsonCodec?: JsonCodec;
  publisher?: Publisher;
  relays?: string[];
}

export interface EditManifestOptions {
  /** Where it is published, and the post types its body places inline (default: the user's relays) */
  relays?: string[];
  /** The form's labels by key (an app's texts), else the keys' titles */
  labels?: Readonly<Record<string, string>>;
}

/** The manifest an event carries: a manifest's own event (kind 30078, its d tag), parsed */
export function manifestOfEvent(event: {
  kind: number;
  tags: readonly string[][];
  content: string;
}): Envelope | undefined {
  if (event.kind !== NIP78_KIND) return undefined;
  const d = event.tags.find((tag) => tag[0] === 'd')?.[1];
  if (!d || !parseManifestDTag(d)) return undefined;
  try {
    const parsed: unknown = JSON.parse(event.content);
    return typeof parsed === 'object' && parsed !== null ? (parsed as Envelope) : undefined;
  } catch {
    return undefined;
  }
}

/** Makes `post` the editor of `manifest` (none: a new one) */
export async function editManifest(
  post: ManifestEditing,
  manifest: Partial<Envelope> = {},
  options: EditManifestOptions = {}
): Promise<void> {
  const [{ manifestForm, manifestFormEnvelope, manifestFormJson }, { manifestPublisher }] =
    await Promise.all([
      import('@stufftr/render/manifestForm'),
      import('@stufftr/render/publishManifest'),
    ]);
  const relays = options.relays ?? post.relays;
  const form = manifestForm(manifest, options.labels, relays);
  post.jsonCodec = manifestFormJson(form);
  post.publisher = manifestPublisher(form, relays ? { relays } : {}) as unknown as Publisher;
  post.values = form.values;
  post.manifest = manifestFormEnvelope(form);
}

/** A post editing a manifest's own event: the editor of that manifest (`editManifest`) */
export function bindManifestEvent(
  post: ManifestEditing & { mode?: string; event?: Parameters<typeof manifestOfEvent>[0] }
): void {
  if (post.mode === 'view' || !post.event) return;
  const manifest = manifestOfEvent(post.event);
  if (manifest) void editManifest(post, manifest);
}
