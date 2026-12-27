/**
 * Other people's versions of the page being edited (a wiki page has one per author), read as the
 * form's values: what AI fill offers before it asks an AI (#509)
 */

import { formatAddress } from '@stufftr/core/nostr/address';
import { dTagOf } from '@stufftr/core/nostr/tags';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { readerForKind } from '@stufftr/plugins/kindReaders';
import type { PostPublishing } from './postSettings';

export async function otherVersions(
  editing: Pick<PostPublishing, 'mode' | 'event'> | undefined,
  post: NostrPostManifest | undefined
): Promise<{ pubkey: string; values: Record<string, unknown> }[]> {
  const event = editing?.mode === 'edit' ? editing.event : undefined;
  const reader = event && readerForKind(event.kind);
  const d = event && dTagOf(event);
  if (!event || !post || !d || !reader?.versions || !reader.values) return [];
  const { versions, values } = reader;
  const events = await versions(formatAddress({ kind: event.kind, pubkey: event.pubkey, d }));
  return events
    .filter((other) => other.id !== event.id && other.pubkey !== event.pubkey)
    .sort((a, b) => b.created_at - a.created_at)
    .map((other) => ({ pubkey: other.pubkey, values: values(other, post) }));
}
