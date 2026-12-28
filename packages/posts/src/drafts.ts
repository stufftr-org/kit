/**
 * @stufftr/posts - Drafts in an outbox (@stufftr/local)
 *
 * A draft is a form, unsigned, with its manifest: saved, reopened in a composer, removed once
 * published. Its photos prepared to upload later are kept with it, so reopening it restores
 * them. The outbox is passed in (in a browser `browserOutbox()` of @stufftr/local/web).
 */

import {
  deferredUploadsIn,
  deferUpload,
  draftItem,
  markMissingUpload,
  nowSeconds,
  type Outbox,
  type OutboxItem,
  type OutboxUpload,
} from '@stufftr/local';
import type { NostrPostManifest } from '@stufftr/manifest/types';

/** A draft's name: the form's first text */
export const draftTitle = (formData: Record<string, unknown>, maxLength = 60): string => {
  const text = Object.values(formData)
    .find((v): v is string => typeof v === 'string' && v.trim() !== '')
    ?.replace(/\s+/g, ' ')
    .trim();
  if (!text) return '';
  return text.length > maxLength ? `${text.slice(0, maxLength - 1).trimEnd()}…` : text;
};

export interface SaveDraftOptions {
  pubkey: string;
  /** The manifest, or a published manifest's address */
  manifest: NostrPostManifest | string;
  formData: Record<string, unknown>;
  dTag?: string;
  /** The private space it goes to ('' for everyone): reopened with it (#785) */
  space?: string;
  /** An AI filled in parts of it (ADR-0029) */
  aiDraft?: boolean;
  /** Its name in lists; default: the form's first text */
  title?: string;
  /** The draft to replace, when editing one */
  draftId?: string;
}

/** Saves a form as a draft in `outbox`, with its photos to upload later */
export async function saveDraftItem(
  outbox: Outbox,
  { pubkey, manifest, formData, dTag, space, aiDraft, title, draftId }: SaveDraftOptions
): Promise<OutboxItem> {
  const deferred = deferredUploadsIn(formData);
  const previous = draftId ? (await outbox.list(pubkey)).find((i) => i.id === draftId) : undefined;
  const fresh = draftItem({
    pubkey,
    draft: {
      manifest,
      formData: { ...formData },
      ...(dTag ? { dTag } : {}),
      ...(space !== undefined ? { space } : {}),
      ...(aiDraft ? { aiDraft } : {}),
    },
    title: title ?? draftTitle(formData),
    ...(previous ? { id: previous.id, now: previous.createdAt } : {}),
  });
  const item: OutboxItem = {
    ...fresh,
    updatedAt: nowSeconds(),
    uploads: deferred.map((d) => d.upload),
  };
  return outbox.add(item, Object.fromEntries(deferred.map((d) => [d.upload.fileKey, d.file])));
}

/** What a composer needs to edit a draft */
export interface OpenedDraft {
  manifest?: NostrPostManifest;
  manifestRef?: string;
  prefill: Record<string, unknown>;
  dTag?: string;
  /** The private space it goes to ('' for everyone), when it was saved with one */
  space?: string;
  /** An AI filled in parts of it (ADR-0029) */
  aiDraft?: boolean;
  draftId: string;
  /** Its photos that are on another device (the draft synced from there): publish it there */
  missingFiles: OutboxUpload[];
}

/**
 * A draft for a composer (`manifest` or `manifestRef`, `prefill`, `dTag`, `space`, `aiDraft`, `draftId`); its photos
 * to upload later are deferred again, so publishing queues them
 */
export async function draftForComposer(outbox: Outbox, item: OutboxItem): Promise<OpenedDraft> {
  const missingFiles: OutboxUpload[] = [];
  for (const upload of item.uploads) {
    const file = await outbox.file(upload.fileKey);
    if (file) deferUpload(upload, file);
    else {
      markMissingUpload(upload);
      missingFiles.push(upload);
    }
  }
  const manifest = item.draft?.manifest;
  return {
    ...(typeof manifest === 'string'
      ? { manifestRef: manifest }
      : { manifest: manifest as NostrPostManifest }),
    prefill: { ...(item.draft?.formData ?? {}) },
    ...(item.draft?.dTag ? { dTag: item.draft.dTag } : {}),
    ...(item.draft?.space !== undefined ? { space: item.draft.space } : {}),
    ...(item.draft?.aiDraft ? { aiDraft: true } : {}),
    draftId: item.id,
    missingFiles,
  };
}
