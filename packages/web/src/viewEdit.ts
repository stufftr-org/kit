/**
 * @stufftr/web - Inline edit UI helpers for a post's card (<str-post-card>)
 *
 * The inline editor (a `StrPost` in edit mode), shown when the user clicks "Edit" on an event. Its author republishes an addressable event;
 * anyone else's edit (and any edit of a kind 1 post) is an update comment, which the view applies
 * for the post's editors and shows as a suggestion otherwise.
 */

import { isAddressableKind } from '@stufftr/core/nostr/address';
import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import { destinationOf } from '@stufftr/local/private';
import { manifestOfEvent } from '@stufftr/manifest/envelopeNostr';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import {
  extractPrefillFromEvent,
  fieldsNotInUpdates,
  type PublishOutcome,
  type PublishRequest,
  publishUpdateComment,
} from '@stufftr/posts';
import type { TemplateResult } from 'lit';
import { html, nothing } from 'lit';
import './render/postElement';

/** User-facing text of the edit button and form */
export interface EditMessages {
  edit: string;
  close: string;
  /** The author's form's submit button: republishes the event */
  save: string;
  saving: string;
  /** Above the form when the editor isn't the author: the changes become an update comment */
  suggestHint: string;
  /** After it, when the post has fields a comment can't change */
  suggestFixed: string;
  /** The form's submit button then */
  suggestSubmit: string;
  suggestSubmitting: string;
}

export const DEFAULT_EDIT_MESSAGES: EditMessages = {
  edit: 'Edit',
  close: 'Close',
  save: 'Publish the changes',
  saving: 'Publishing...',
  suggestHint:
    "You didn't publish this, so your changes go out as a comment: applied where you're one of its editors, shown as a suggestion otherwise.",
  suggestFixed: "Fields shown without an input can't be changed this way.",
  suggestSubmit: 'Suggest the changes',
  suggestSubmitting: 'Sending...',
};

export interface EditState {
  showInlineComposer: boolean;
  /** The editor's pubkey once known ('' without a signer) */
  editPubkey: string | undefined;
  effectiveManifest: NostrPostManifest | undefined;
  /** The post type it is shown with, when the app chose it: edited with it too */
  postType?: string | undefined;
  onComposerClose: () => void;
  onError: (message: string) => void;
  messages: EditMessages;
}

/** `editable`: with a button to edit, where the "⋯" menu has none; Close is there while editing */
export function renderEditButton(
  event: DisplayableEvent,
  editable: boolean | undefined,
  showInlineComposer: boolean,
  onEditRequest: (event: DisplayableEvent) => void,
  messages: EditMessages = DEFAULT_EDIT_MESSAGES
): TemplateResult | typeof nothing {
  if (!editable && !showInlineComposer) return nothing;
  return html`
    <button type="button" class="view-edit-button str-button str-small" part="button" @click=${() => onEditRequest(event)}>
      ${showInlineComposer ? messages.close : messages.edit}
    </button>
  `;
}

export function renderInlineComposer(
  event: DisplayableEvent,
  state: EditState
): TemplateResult | typeof nothing {
  if (!state.showInlineComposer) return nothing;

  const { effectiveManifest: manifest, editPubkey, onComposerClose, messages: m } = state;
  // Who edits decides how: wait for the signer's answer
  if (editPubkey === undefined) return nothing;
  const prefill = manifest ? extractPrefillFromEvent(event, manifest) : undefined;

  // Only the author's key can replace an addressable event. A manifest has an editor of its own,
  // which writes somebody else's as the user's extension of it (`bindManifestEvent`, #944)
  if ((isAddressableKind(event.kind) && editPubkey === event.pubkey) || manifestOfEvent(event)) {
    return html`
      <div class="view-inline-composer">
        <str-post
          .mode=${'edit'}
          .event=${event}
          .postType=${state.postType}
          .space=${destinationOf(event)}
          .messages=${{ saveChanges: m.save, publishing: m.saving }}
          @str-post-published=${() => onComposerClose()}
        ></str-post>
      </div>
    `;
  }

  // Kind 1, or someone else's edit: the post type with its current values; what changed is
  // published as a kind 1 update comment replying to it. Published now only: a draft, a timed
  // post or a file uploaded later would go through `signLater` as a whole post (#705 review).
  // What such a comment can't say (tables, values kept as JSON) is shown, not editable (#509)
  const isAuthor = editPubkey === event.pubkey;
  const fixed = manifest ? fieldsNotInUpdates(manifest, event.kind) : [];
  const hint = [isAuthor ? '' : m.suggestHint, fixed.length > 0 ? m.suggestFixed : ''];
  return html`
    <div class="view-inline-composer">
      ${hint.some(Boolean) ? html`<p class="view-edit-hint str-hint">${hint.join(' ').trim()}</p>` : nothing}
      <str-post
        .mode=${'edit'}
        .event=${event}
        .postType=${state.postType}
        .publisher=${updatePublisher(event, prefill ?? {})}
        .readonlyFields=${fixed}
        .schedule=${false}
        .drafts=${false}
        .uploadLater=${false}
        .messages=${isAuthor ? { saveChanges: m.save, publishing: m.saving } : { saveChanges: m.suggestSubmit, publishing: m.suggestSubmitting }}
        @str-post-published=${() => onComposerClose()}
      ></str-post>
    </div>
  `;
}

/** Publishes what changed of the post's values as an update comment replying to it */
const updatePublisher =
  (event: DisplayableEvent, original: Record<string, unknown>) =>
  async (request: PublishRequest): Promise<PublishOutcome> => {
    const result = await publishUpdateComment({
      event,
      manifest: request.post,
      values: request.values,
      original,
      ...(request.aiDraft ? { aiDraft: true } : {}),
      ...(request.choices ? { choices: request.choices } : {}),
    });
    if (!result.success) return { refused: { errors: {}, message: result.error.message } };
    return { events: result.data ? [result.data] : [], afterPublishErrors: [] };
  };
