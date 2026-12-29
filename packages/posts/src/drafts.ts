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
import type { ReplyTarget } from './replies';

/** A draft's name: the form's first text */
export const draftTitle = (formData: Record<string, unknown>, maxLength = 60): string => {
  const text = Object.values(formData)
    .find((v): v is string => typeof v === 'string' && v.trim() !== '')
    ?.replace(/\s+/g, ' ')
    .trim();
  if (!text) return '';
  return text.length > maxLength ? `${text.slice(0, maxLength - 1).trimEnd()}…` : text;
};

/** What a draft keeps of how its form publishes it, besides its d-tag and space */
export interface DraftPublish {
  replyTo?: ReplyTarget;
  format?: string;
  extraTags?: string;
}

/** A draft's `DraftPublish`; a sign-later item's `publish` has other keys, and isn't one */
export const draftPublishOf = (item: Pick<OutboxItem, 'draft'>): DraftPublish =>
  draftPublish((item.draft?.publish ?? {}) as DraftPublish);

/** What a draft keeps of its form's settings, the empty ones left out */
export function draftPublish({ replyTo, format, extraTags }: DraftPublish): DraftPublish {
  return {
    ...(replyTo ? { replyTo } : {}),
    ...(format ? { format } : {}),
    ...(extraTags ? { extraTags } : {}),
  };
}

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
  /** How it is published besides: its reply target, format and tags */
  publish?: DraftPublish;
  /** Its name in lists; default: the form's first text */
  title?: string;
  /** The draft to replace, when editing one; its id from then on, when there is none yet */
  draftId?: string;
  /** What of the app it belongs to, when it is no post (`OutboxDraft.owner`) */
  owner?: string;
}

/** Saves a form as a draft in `outbox`, with its photos to upload later */
export async function saveDraftItem(
  outbox: Outbox,
  {
    pubkey,
    manifest,
    formData,
    dTag,
    space,
    aiDraft,
    publish,
    title,
    draftId,
    owner,
  }: SaveDraftOptions
): Promise<OutboxItem> {
  const deferred = deferredUploadsIn(formData);
  const previous = draftId ? (await outbox.list(pubkey)).find((i) => i.id === draftId) : undefined;
  // Files on the user's other device stay the draft's while its values name them
  const text = JSON.stringify(formData);
  const here = new Set(deferred.map((d) => d.upload.url));
  const elsewhere = (previous?.uploads ?? []).filter(
    (u) => !here.has(u.url) && text.includes(u.url)
  );
  const fresh = draftItem({
    pubkey,
    draft: {
      manifest,
      formData: { ...formData },
      ...(dTag ? { dTag } : {}),
      ...(space !== undefined ? { space } : {}),
      ...(aiDraft ? { aiDraft } : {}),
      ...(publish ? { publish: { ...publish } } : {}),
      ...(owner ? { owner } : {}),
    },
    title: title ?? draftTitle(formData),
    ...(draftId ? { id: draftId } : {}),
    ...(previous ? { now: previous.createdAt } : {}),
  });
  const item: OutboxItem = {
    ...fresh,
    updatedAt: nowSeconds(),
    uploads: [...deferred.map((d) => d.upload), ...elsewhere],
    ...(elsewhere.length > 0 && previous?.device ? { device: previous.device } : {}),
  };
  // Saved while typing: the files already kept aren't written again
  const kept = new Set(previous?.uploads.map((u) => u.fileKey));
  const files = deferred.filter((d) => !kept.has(d.upload.fileKey));
  return outbox.add(item, Object.fromEntries(files.map((d) => [d.upload.fileKey, d.file])));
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
  /** What it answers, and the format and tags it is published with */
  replyTo?: ReplyTarget;
  format?: string;
  extraTags?: string;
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
    ...draftPublishOf(item),
    draftId: item.id,
    missingFiles,
  };
}
