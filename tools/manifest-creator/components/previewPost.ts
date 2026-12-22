/**
 * What the preview's posts draw (#560 step 6): the manifest as written (`StrPost`'s `.manifest`),
 * with the examples registered as the parents its `extends` names. A wiki type is drawn under its
 * published address, when it has one, so its pages link it.
 */

import type { Envelope } from '@stufftr/manifest/envelope';
import { type OutboxItem, openDraft } from '@stufftr/react';
import type { StrPostForm } from '@stufftr/web/post';
import { useEffect, useState } from 'react';
import { EXAMPLES } from '../lib/examples';

/** The props of a preview `StrPost` that pick its post type */
export interface PreviewType {
  manifest: Envelope;
  postType?: string;
}

/** True once the examples are registered (the parents a manifest's `extends` may name) */
export function useExamples(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void import('@stufftr/render/byAddress').then(({ registerManifestAt }) => {
      for (const example of Object.values(EXAMPLES)) registerManifestAt(example.id, example);
      setReady(true);
    });
  }, []);
  return ready;
}

/** A draft from the outbox in the preview's post: its post type if another, d-tag and values */
export async function openDraftIn(post: StrPostForm, item: OutboxItem): Promise<void> {
  const draft = await openDraft(item);
  if (draft.manifestRef) post.postType = draft.manifestRef;
  post.dTag = draft.dTag;
  post.draftId = draft.draftId;
  post.values = { ...draft.prefill };
}
