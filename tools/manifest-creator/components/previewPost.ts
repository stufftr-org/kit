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
  values: Record<string, unknown>;
}

export function usePreview(
  envelope: Envelope,
  typed: RefObject<Record<string, unknown>>
): Preview | undefined {
  const [preview, setPreview] = useState<Preview>();
  useEffect(() => {
    let unregister: (() => void) | undefined;
    let current = true;
    void registerExamples().then((registerManifestAt) => {
      if (!current) return;
      previews += 1;
      const ref = `creator-preview-${previews}`;
      unregister = registerManifestAt(ref, envelope);
      setPreview({ ref, values: { ...typed.current } });
    });
    return () => {
      current = false;
      unregister?.();
    };
  }, [envelope, typed]);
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
