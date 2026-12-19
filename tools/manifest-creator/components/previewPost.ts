/**
 * The post type the preview's StrPost draws: the manifest as written, registered under a ref of
 * its own for each version (so the post loads it again), with the examples as the parents its
 * `extends` names. The values typed so far are kept when it's drawn again.
 */

import type { Envelope } from '@stufftr/manifest/envelope';
import { type OutboxItem, openDraft } from '@stufftr/react';
import type { StrPostForm } from '@stufftr/web/post';
import { type RefObject, useEffect, useState } from 'react';
import { EXAMPLES } from '../lib/examples';

let previews = 0;

const registerExamples = async () => {
  const { registerManifestAt } = await import('@stufftr/render/byAddress');
  for (const example of Object.values(EXAMPLES)) registerManifestAt(example.id, example);
  return registerManifestAt;
};

export interface Preview {
  /** The post type's ref for `postType` */
  ref: string;
  /** Counts registrations: a post drawn under a fixed address is keyed by it, to draw it again */
  version: number;
  values: Record<string, unknown>;
}

/**
 * The envelope registered for the preview's StrPost, under `address` when given (a published
 * manifest's: its events link it), else under a ref of the preview's own
 */
export function usePreview(
  envelope: Envelope,
  typed: RefObject<Record<string, unknown>>,
  address?: string
): Preview | undefined {
  const [preview, setPreview] = useState<Preview>();
  useEffect(() => {
    let unregister: (() => void) | undefined;
    let current = true;
    void registerExamples().then((registerManifestAt) => {
      if (!current) return;
      previews += 1;
      const ref = address ?? `creator-preview-${previews}`;
      unregister = registerManifestAt(ref, envelope);
      setPreview({ ref, version: previews, values: { ...typed.current } });
    });
    return () => {
      current = false;
      unregister?.();
    };
  }, [envelope, typed, address]);
  return preview;
}

/** A draft from the outbox in the preview's post: its post type if another, d-tag and values */
export async function openDraftIn(post: StrPostForm, item: OutboxItem): Promise<void> {
  const draft = await openDraft(item);
  if (draft.manifestRef) post.postType = draft.manifestRef;
  post.dTag = draft.dTag;
  post.draftId = draft.draftId;
  post.values = { ...draft.prefill };
}
