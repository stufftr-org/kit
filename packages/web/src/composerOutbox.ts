/**
 * `StrPost`'s outbox in the browser: posts' queue and drafts (@stufftr/posts,
 * `queuePost`, `saveDraftItem`, `draftForComposer`) with the browser outbox (`browserOutbox`),
 * and the outbox's `sign` job for posts signed later.
 */

import {
  deferredUploadsIn,
  forgetDeferredUploads,
  type OutboxItem,
  withUploadedUrls,
} from '@stufftr/local';
import {
  browserOutbox,
  ensureOutboxRunner,
  outboxConditions,
  registerOutboxJobs,
  uploadWaitingNow,
} from '@stufftr/local/browser';
import { publishToSpace, spaceById } from '@stufftr/local/private';
import {
  type QueuePostResult,
  queuePost,
  type SaveDraftOptions,
  saveDraftItem,
  signedInPubkey,
  signQueuedPost,
} from '@stufftr/posts';
import { MANIFEST_DRAFT, openDraft } from '@stufftr/posts/browser';
import { html, nothing } from 'lit';
import { composerSpace, type SpaceComposer } from './composerSpace';
import { ensurePluginsForManifest } from './pluginAutoLoad';
import type { MenuComposer } from './postMenu';
import './postMenu';
import { DEFAULT_POST_MESSAGES } from './render/postMessages';

type QueueArgs = Parameters<typeof queuePost> extends [unknown, ...infer Rest] ? Rest : never;

/**
 * Publishes to the private space of the composer, if any, else to the relays; or queues the post in
 * the browser outbox and runs it (on wifi: at once). A post for a private space can wait for its
 * files (#790), not for a time
 */
export async function publishOrQueue(
  composer: SpaceComposer,
  ...args: QueueArgs
): Promise<QueuePostResult> {
  const space = composerSpace(composer);
  if (space) {
    const [formData, , publish, { sendAt } = {}] = args;
    if (sendAt !== undefined) throw new Error(DEFAULT_POST_MESSAGES.notLaterInSpace);
    const open = spaceById(space);
    if (deferredUploadsIn(formData).length === 0) {
      return { published: await publishToSpace(open, publish) };
    }
  }
  const box = browserOutbox();
  const [formData, pubkey, publish, options] = args;
  const result = await queuePost(box, formData, pubkey, publish, {
    ...options,
    ...(space ? { space } : {}),
  });
  if (result.queued) {
    void box.run(result.queued.id, outboxConditions());
    ensureOutboxRunner();
  }
  return result;
}

/**
 * Uploads the files that only waited for their post to be published (`atPublish`), or with `all`
 * those waiting for Wi-Fi too; encrypted for a private space (`encrypt`). The values with their URLs,
 * and what forgets the files once the post is out
 */
export async function uploadWaiting(
  values: Record<string, unknown>,
  { encrypt, all = false }: { encrypt: boolean; all?: boolean }
): Promise<{ values: Record<string, unknown>; published: () => void }> {
  const waiting = deferredUploadsIn(values).filter((d) => all || d.upload.atPublish);
  if (waiting.length === 0) return { values, published: () => {} };
  const uploads = await uploadWaitingNow(waiting, { encrypt });
  return {
    values: withUploadedUrls(values, uploads),
    published: () => forgetDeferredUploads(uploads.map((upload) => upload.url)),
  };
}

/** Saves the form as a draft in the browser outbox */
export const saveDraft = (options: SaveDraftOptions): Promise<OutboxItem> =>
  saveDraftItem(browserOutbox(), options);

/** A composer's draft: saved under the signed-in user, or undefined when no one is */
export async function saveComposerDraft(
  composer: Omit<SaveDraftOptions, 'pubkey' | 'manifest'> & {
    pubkey?: string;
    autoPublish?: boolean;
    manifest: SaveDraftOptions['manifest'];
  }
): Promise<OutboxItem | undefined> {
  const pubkey = await signedInPubkey(composer.pubkey, composer.autoPublish ?? false);
  if (!pubkey) return undefined;
  const { manifest, formData, dTag, space, aiDraft, publish, title, draftId } = composer;
  return saveDraft({
    pubkey,
    manifest,
    formData,
    dTag,
    draftId,
    ...(space !== undefined ? { space } : {}),
    ...(aiDraft ? { aiDraft } : {}),
    ...(publish ? { publish } : {}),
    ...(title ? { title } : {}),
  });
}

/** Opens a draft in the composer whose menu it was chosen in */
const editHere = async (composer: MenuComposer, item: OutboxItem): Promise<void> => {
  const { missingFiles: _, ...draft } = await openDraft(item);
  // A manifest's draft opens in its editor, wherever it was chosen
  if (draft.manifestRef === MANIFEST_DRAFT && composer.openManifest) {
    composer.openManifest(draft.prefill);
    composer.draftId = draft.draftId;
    return;
  }
  Object.assign(
    composer,
    {
      manifest: undefined,
      manifestRef: undefined,
      dTag: undefined,
      space: undefined,
      aiDraft: undefined,
    },
    draft
  );
};

/** The composer's "⋯" menu, as posts have: its queue and the rest on this device, Embed / Share */
export const renderComposerMenu = (composer: MenuComposer & { hideMenu: boolean }) =>
  composer.hideMenu
    ? nothing
    : html`<str-post-menu
        exportparts="button, menu, dialog, header"
        .composer=${composer}
        @outbox-edit=${(e: CustomEvent<OutboxItem>) => {
          e.stopPropagation();
          void editHere(composer, e.detail);
        }}
      ></str-post-menu>`;

/** Removes a draft, once published */
export const removeDraft = (id: string): Promise<void> => browserOutbox().remove(id);

registerOutboxJobs({
  sign: (item) =>
    signQueuedPost(item, {
      ensurePlugins: async (manifest) => {
        await ensurePluginsForManifest(manifest);
      },
    }),
});
