/**
 * Writing a manifest is composing a post of the manifest form (#560, Q40.2): `editManifest` makes
 * a `StrPost` the editor of one, a manifest to start from or none. Its post type is the form
 * (`manifestFormEnvelope`), its values the manifest's keys and body, its Form / JSON switch shows
 * the manifest itself (`manifestFormJson`) and Publish publishes it as its kind-30078 event
 * (`manifestPublisher`). A `StrPost` editing a manifest's own event (kind 30078 with a manifest's
 * d tag) does it by itself (`bindManifestEvent`).
 *
 * Opening a manifest makes no difference between composing and editing (Q40.6 on #560): above
 * Publish the post says what it will do, by the manifest's id and the signed-in user's events
 * (`manifestPublishTarget`): "Publishes a new post type" or "Replaces your post type …".
 */

import { dTagOf } from '@stufftr/core/nostr/tags';
import type { Envelope } from '@stufftr/manifest/envelope';
import { NIP78_KIND, parseManifestDTag } from '@stufftr/manifest/nip78';
import type { JsonCodec } from '@stufftr/render/manifestForm';
import { knownPublicKey } from '@stufftr/signer';
import { DEFAULT_MANIFEST_MESSAGES, type ManifestMessages } from './manifestMessages';
import type { Publisher } from './postEvents';

/** What `editManifest` sets on the post */
export interface ManifestEditing extends HTMLElement {
  manifest?: unknown;
  values?: Record<string, unknown>;
  jsonCodec?: JsonCodec;
  publisher?: Publisher;
  relays?: string[];
  publishNote?: string;
}

export interface EditManifestOptions {
  /** Where it is published, and the post types its body places inline (default: the user's relays) */
  relays?: string[];
  /** The form's labels by key (an app's texts), else the keys' titles */
  labels?: Readonly<Record<string, string>>;
  /** The note above Publish (`publishesNew`, `replaces`) */
  messages?: Partial<ManifestMessages>;
}

/** The manifest an event carries: a manifest's own event (kind 30078, its d tag), parsed */
export function manifestOfEvent(event: {
  kind: number;
  tags: readonly string[][];
  content: string;
}): Envelope | undefined {
  if (event.kind !== NIP78_KIND) return undefined;
  const d = dTagOf(event);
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
  const call = (calls.get(post) ?? 0) + 1;
  calls.set(post, call);
  const event = (post as { event?: unknown }).event;
  const [{ manifestForm, manifestFormEnvelope, manifestFormJson }, { manifestPublisher }] =
    await Promise.all([
      import('@stufftr/render/manifestForm'),
      import('@stufftr/render/publishManifest'),
    ]);
  // Asked again meanwhile (another manifest, or the post's event changed): the later one wins (#705)
  if (calls.get(post) !== call || (post as { event?: unknown }).event !== event) return;
  const relays = options.relays ?? post.relays;
  const form = manifestForm(manifest, options.labels, relays);
  post.jsonCodec = manifestFormJson(form);
  post.publisher = manifestPublisher(form, relays ? { relays } : {}) as unknown as Publisher;
  post.values = form.values;
  post.manifest = manifestFormEnvelope(form);
  followPublishTarget(post, relays, { ...DEFAULT_MANIFEST_MESSAGES, ...options.messages });
}

// Module state: how often each post was asked to edit a manifest, so only the last one sets it
const calls = new WeakMap<EventTarget, number>();

// Module state: the posts that follow their manifest's id, and how to stop each
const following = new WeakMap<EventTarget, () => void>();

/**
 * Keeps `post.publishNote` on what Publish will do as the manifest's id changes: one lookup per
 * id and user, the last one asked winning
 */
function followPublishTarget(
  post: ManifestEditing,
  relays: string[] | undefined,
  m: ManifestMessages
): void {
  following.get(post)?.();
  let asked = '';
  // The values as they stand: the form's state, as its changes tell it
  let values: Record<string, unknown> = post.values ?? {};
  const check = async (): Promise<void> => {
    const manifest = post.jsonCodec?.toJson(values) as { id?: unknown } | undefined;
    const id = typeof manifest?.id === 'string' ? manifest.id.trim() : '';
    const pubkey = knownPublicKey();
    const key = `${pubkey}:${id}`;
    if (key === asked) return;
    asked = key;
    if (!id || !pubkey) {
      post.publishNote = undefined;
      return;
    }
    const { manifestPublishTarget } = await import('@stufftr/render/publishManifest');
    const { replaces } = await manifestPublishTarget(id, pubkey, relays);
    if (asked !== key) return;
    const name = replaces ? manifestName(replaces.content) : undefined;
    post.publishNote = replaces ? m.replaces(name ?? id) : m.publishesNew;
  };
  const onChange = (e: Event) => {
    const changed = (e as CustomEvent<{ state?: { post?: Record<string, unknown> } }>).detail?.state
      ?.post;
    if (changed) values = changed;
    void check();
  };
  // Once published, Publish replaces it
  const onPublished = () => {
    asked = '';
    void check();
  };
  post.addEventListener('str-state-change', onChange);
  post.addEventListener('str-post-published', onPublished);
  following.set(post, () => {
    post.removeEventListener('str-state-change', onChange);
    post.removeEventListener('str-post-published', onPublished);
  });
  void check();
}

/** A published manifest's name, from its JSON */
const manifestName = (content: string): string | undefined => {
  try {
    const parsed = JSON.parse(content) as { metadata?: { name?: unknown } };
    return typeof parsed.metadata?.name === 'string' ? parsed.metadata.name : undefined;
  } catch {
    return undefined;
  }
};

/** A post editing a manifest's own event: the editor of that manifest (`editManifest`) */
export function bindManifestEvent(
  post: ManifestEditing & { mode?: string; event?: Parameters<typeof manifestOfEvent>[0] }
): void {
  if (post.mode === 'view' || !post.event) return;
  const manifest = manifestOfEvent(post.event);
  if (manifest) void editManifest(post, manifest);
}
