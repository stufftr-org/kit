/**
 * @stufftr/manifest/envelopeNostr - Envelopes (#694) on Nostr: kind 30078 with the `d` tag
 * `stufftr:<id>`, like format 2's manifests. A body whose root is a `StrPost` is a post type
 * (type label `manifest`); any other is a page of components (type label `dashboard`, #653).
 */

import type { UnsignedNostrEvent } from '@stufftr/core/nostr/event';
import { dTagOf } from '@stufftr/core/nostr/tags';
import type { Envelope } from './envelope';
import { POST_TYPE } from './envelopeFields';
import {
  buildManifestATag,
  buildManifestDTag,
  NAMESPACE,
  NIP78_KIND,
  parseManifestDTag,
  typeLabelTags,
} from './nip78';

/** Whether an envelope is a post type: one of its bodies has a `StrPost` at its root */
export const isPostType = (envelope: Pick<Envelope, 'body'>): boolean =>
  envelope.body.some((entry) => entry.spec?.elements?.[entry.spec.root]?.type === POST_TYPE);

const shortened = (text: string): string =>
  text.length > 280 ? `${text.slice(0, 279).trimEnd()}…` : text;

/** An envelope as an unsigned event: its JSON as content, its name, tags and type label */
export function envelopeToEvent(envelope: Envelope, pubkey = ''): UnsignedNostrEvent {
  const { name, description, tags = [] } = envelope.metadata ?? {};
  const postType = isPostType(envelope);
  const what = postType ? 'Post type' : 'Page';
  const tag = (...values: [string, ...string[]]): [string, ...string[]] => values;
  return {
    kind: NIP78_KIND,
    created_at: Math.floor(Date.now() / 1000),
    tags: [
      tag('d', buildManifestDTag(envelope.id)),
      ...(postType && pubkey ? [tag('a', buildManifestATag(pubkey, envelope.id))] : []),
      ...(name ? [tag('name', name)] : []),
      ...tags.map((t) => tag('t', t)),
      tag('t', NAMESPACE),
      ...typeLabelTags(postType ? 'manifest' : 'dashboard'),
      tag(
        'alt',
        shortened(
          `${what} (stufftr): ${name ?? envelope.id}${description ? `. ${description}` : ''}`
        )
      ),
    ],
    content: JSON.stringify(envelope),
    pubkey,
  };
}

/** An event's envelope (its content), unchecked; undefined when it isn't JSON with a `body` */
export function eventToEnvelope(event: { content: string }): Envelope | undefined {
  try {
    const data = JSON.parse(event.content) as unknown;
    return typeof data === 'object' && data !== null && Array.isArray((data as Envelope).body)
      ? (data as Envelope)
      : undefined;
  } catch {
    return undefined;
  }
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
  return eventToEnvelope(event);
}
