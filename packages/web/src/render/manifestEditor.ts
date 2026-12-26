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
 * (`manifestPublishTarget`): "Publishes a new post type", "Replaces your post type …", "… is
 * already published as it is" (exactly this manifest, #701), or that it couldn't be checked.
 */

import { dTagOf } from '@stufftr/core/nostr/tags';
import { type Envelope, isEnvelope } from '@stufftr/manifest/envelope';
import { NIP78_KIND, parseManifestDTag } from '@stufftr/manifest/nip78';
import type { JsonCodec } from '@stufftr/render/manifestForm';
import type { PublishTarget } from '@stufftr/render/publishManifest';
import { knownPublicKey, onKnownPublicKeyChange } from '@stufftr/signer';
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
  /** The note above Publish (`publishesNew`, `replaces`, `alreadyPublished`, `targetUnknown`) */
  messages?: Partial<ManifestMessages>;
  /** The name of someone else's manifest this one extends (`manifestExtension`), for the note */
  extending?: string;
}

/**
 * The manifest an event carries: a manifest's own event (kind 30078, its d tag), parsed. A post
 * kept as app data has such a d tag too, but its content isn't a manifest (#751)
 */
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
    return isEnvelope(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

/** Fired on the post once it edits a manifest: which one, as written (an extension of the one given) */
export const MANIFEST_EDITING_EVENT = 'str-manifest-editing';

/** `MANIFEST_EDITING_EVENT`'s detail */
export interface ManifestEditingDetail {
  manifest: Envelope;
  /** The name of someone else's manifest it extends, when it was opened from theirs */
  extending?: string;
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
  // Not "Fill with AI" in its menu: that fills a post's fields, a manifest is a tree
  post.setAttribute('no-ai-fill', '');
  const relays = options.relays ?? post.relays;
  const form = manifestForm(manifest, options.labels, relays);
  post.jsonCodec = manifestFormJson(form);
  post.publisher = manifestPublisher(form, relays ? { relays } : {}) as unknown as Publisher;
  post.values = form.values;
  post.manifest = manifestFormEnvelope(form);
  const written = post.jsonCodec.toJson(form.values) as Envelope;
  post.dispatchEvent(
    new CustomEvent<ManifestEditingDetail>(MANIFEST_EDITING_EVENT, {
      detail: { manifest: written, ...(options.extending ? { extending: options.extending } : {}) },
    })
  );
  followPublishTarget(
    post,
    relays,
    { ...DEFAULT_MANIFEST_MESSAGES, ...options.messages },
    options.extending
  );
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
  m: ManifestMessages,
  extending?: string
): void {
  following.get(post)?.();
  // The last lookup: for which user and id, and what it found
  let asked = '';
  let target: PublishTarget | undefined;
  // The values as they stand: the form's state, as its changes tell it
  let values: Record<string, unknown> = post.values ?? {};
  // `samePublished`, once its module is loaded
  let samePublishedNow: (event: { content: string }, manifest: Envelope) => boolean = () => false;
  const manifestNow = () => post.jsonCodec?.toJson(values) as Envelope | undefined;
  const note = (): string | undefined => {
    const id = manifestNow()?.id;
    if (!target) return undefined;
    if (target.status === 'unknown') return m.targetUnknown;
    if (target.status === 'new') return extending ? m.extendsTheirs(extending) : m.publishesNew;
    const name = manifestName(target.event.content) ?? String(id);
    const manifest = manifestNow();
    return manifest && samePublishedNow(target.event, manifest)
      ? m.alreadyPublished(name)
      : m.replaces(name);
  };
  const check = async (): Promise<void> => {
    const manifest = manifestNow();
    const id = typeof manifest?.id === 'string' ? manifest.id.trim() : '';
    const pubkey = knownPublicKey();
    const key = `${pubkey}:${id}`;
    if (key === asked) {
      post.publishNote = note();
      return;
    }
    asked = key;
    target = undefined;
    if (!id || !pubkey) {
      post.publishNote = undefined;
      return;
    }
    const { manifestPublishTarget, samePublished } = await import(
      '@stufftr/render/publishManifest'
    );
    samePublishedNow = samePublished;
    const found = await manifestPublishTarget(id, pubkey, relays);
    if (asked !== key) return;
    target = found;
    post.publishNote = note();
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

/**
 * A post editing a manifest's own event: the editor of that manifest (`editManifest`). Someone
 * else's (the event's author isn't the signed-in user) is written as the user's extension of it
 * (`manifestExtension`, #701): their elements inherited, the user's changes written as changes.
 * Signed out, it can't tell: it opens as an extension (publishing a copy is what's avoided) and
 * binds again once the user signs in (#705)
 */
export async function bindManifestEvent(
  post: ManifestEditing & {
    mode?: string;
    event?: Parameters<typeof manifestOfEvent>[0] & { pubkey?: string };
  }
): Promise<void> {
  waitingForKey.get(post)?.();
  waitingForKey.delete(post);
  if (post.mode === 'view' || !post.event) return;
  const event = post.event;
  const manifest = manifestOfEvent(event);
  if (!manifest) return;
  const author = event.pubkey;
  const mine = knownPublicKey();
  if (!author || author === mine) return editManifest(post, manifest);
  if (!mine) {
    const stop = onKnownPublicKeyChange((pubkey) => {
      if (!pubkey || post.event !== event) return;
      void bindManifestEvent(post);
    });
    waitingForKey.set(post, stop);
  }
  const { manifestExtension } = await import('@stufftr/render/publishManifest');
  // The post's event changed meanwhile: that one's editor wins
  if (post.event !== event) return;
  // Its address is the event's own: its d tag, whatever its content says (#705)
  const id = parseManifestDTag(dTagOf(event) ?? '') ?? manifest.id;
  const name = manifest.metadata?.name ?? id;
  return editManifest(post, manifestExtension({ ...manifest, id }, author), {
    extending: String(name),
  });
}

// Module state: the posts that wait for the user to sign in to know whose manifest it is
const waitingForKey = new WeakMap<object, () => void>();
