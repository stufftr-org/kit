/**
 * Drafts in the outbox as lists show them (#1034): a post or a manifest as its short preview
 * (`<str-post-preview>`), a chat's message as its text. Pressed, a post opens with its "⋯" to edit
 * or publish it (`<str-post-draft>`), a manifest where the app opens them.
 */

import type { OutboxItem } from '@stufftr/local';
import type { DraftOpening, DraftPreview } from '@stufftr/local/web';
import { isEnvelope } from '@stufftr/manifest/envelope';
import { envelopeToEvent } from '@stufftr/manifest/envelopeNostr';
import {
  draftPostFor,
  MANIFEST_DRAFT,
  type ManifestDraft,
  manifestDraftOf,
  manifestOpener,
} from '@stufftr/posts/browser';
import { loadDraftType } from '@stufftr/render/draftType';
import type { SignedEvent } from '@stufftr/signer';
import { html } from 'lit';
import { until } from 'lit/directives/until.js';
import { DEFAULT_OUTBOX_PREVIEW_MESSAGES as m } from './outboxPreviewMessages';
import './postDraft';
import './postPreview';

/** Without a name: they are all the user's own */
const displayName = () => '';

const preview = (event: SignedEvent, open: () => void, envelope?: unknown) =>
  html`<str-post-preview
    style="height: 5.5rem"
    .event=${event}
    .ctx=${{ displayName, ...(isEnvelope(envelope) ? { envelope } : {}) }}
    @str-open=${open}
  ></str-post-preview>`;

async function post(item: OutboxItem, { isOpen, toggle }: DraftOpening) {
  const draft = await draftPostFor(item, loadDraftType);
  if (!draft) return html`<p>${item.title}</p><p class="str-hint">${m.notLoaded}</p>`;
  // One that can't be published yet says what is missing
  if (isOpen || !draft.event) return html`<str-post-draft .draft=${draft}></str-post-draft>`;
  return preview(draft.event, toggle, item.draft?.manifest);
}

function manifestPreview(item: OutboxItem, { address, manifest }: ManifestDraft) {
  const id = `draft-${item.id}-${item.updatedAt}`;
  const { pubkey, updatedAt: created_at } = item;
  const event = { ...envelopeToEvent(manifest, pubkey), id, pubkey, created_at, sig: '' };
  return preview(event, () => manifestOpener()?.({ address }));
}

export function outboxPreview(item: OutboxItem): DraftPreview | undefined {
  const { draft } = item;
  if (!draft) return undefined;
  if (draft.owner) {
    const { text } = draft.formData;
    return { about: m.message, view: () => html`<p>${typeof text === 'string' ? text : ''}</p>` };
  }
  if (draft.manifest !== MANIFEST_DRAFT)
    return { about: m.post, view: (opening) => until(post(item, opening)) };
  const found = manifestDraftOf(item);
  return found
    ? { about: m.manifest(found.manifest.id), view: () => manifestPreview(item, found) }
    : undefined;
}
