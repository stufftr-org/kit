/**
 * Drafts in the outbox as what they will be (#1034): a post with its "⋯" to edit or publish it
 * (`<str-post-draft>`), a manifest as a page, a chat's message as its text.
 */

import type { OutboxItem } from '@stufftr/local';
import type { DraftPreview } from '@stufftr/local/web';
import { draftPostFor, MANIFEST_DRAFT, manifestDraftOf } from '@stufftr/posts/browser';
import { loadDraftType } from '@stufftr/render/draftType';
import { html } from 'lit';
import { until } from 'lit/directives/until.js';
import { DEFAULT_OUTBOX_PREVIEW_MESSAGES as m } from './outboxPreviewMessages';
import './postDraft';
import './render/dashboardElement';

const post = async (item: OutboxItem) => {
  const draft = await draftPostFor(item, loadDraftType);
  return draft
    ? html`<str-post-draft .draft=${draft}></str-post-draft>`
    : html`<p class="str-hint">${m.notLoaded}</p>`;
};

export function outboxPreview(item: OutboxItem): DraftPreview | undefined {
  const { draft } = item;
  if (!draft) return undefined;
  if (draft.owner) {
    const { text } = draft.formData;
    return { about: m.message, view: () => html`<p>${typeof text === 'string' ? text : ''}</p>` };
  }
  if (draft.manifest !== MANIFEST_DRAFT) return { about: m.post, view: () => until(post(item)) };
  const manifest = manifestDraftOf(item)?.manifest;
  return manifest
    ? {
        about: m.manifest(manifest.id),
        view: () => html`<str-dashboard anchors="false" .manifest=${manifest}></str-dashboard>`,
      }
    : undefined;
}
