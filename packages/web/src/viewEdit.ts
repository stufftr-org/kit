/**
 * @stufftr/web - Inline edit UI helpers for a post's card (<str-post-card>)
 *
 * The inline editor (a `StrPost` in edit mode), shown when the user clicks "Edit" on an event. Its author republishes an addressable event;
 * anyone else's edit (and any edit of a kind 1 post) is an update comment, which the view applies
 * for the post's editors and shows as a suggestion otherwise.
 */

import { isAddressableKind } from '@stufftr/core/nostr/comments';
import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import { destinationOf } from '@stufftr/local/private';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import {
  extractPrefillFromEvent,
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
  suggestSubmit: 'Suggest the changes',
  suggestSubmitting: 'Sending...',
};

export interface EditState {
  showInlineComposer: boolean;
  /** The editor's pubkey once known ('' without a signer) */
  editPubkey: string | undefined;
  effectiveManifest: NostrPostManifest | undefined;
  onComposerClose: () => void;
  onError: (message: string) => void;
  messages: EditMessages;
}

export function renderEditButton(
  event: DisplayableEvent,
  editable: boolean | undefined,
  showInlineComposer: boolean,
  onEditRequest: (event: DisplayableEvent) => void,
  messages: EditMessages = DEFAULT_EDIT_MESSAGES
): TemplateResult | typeof nothing {
  if (!editable) return nothing;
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
  const matchingFormat = manifest?.publishFormats?.find((f) => f.kinds.includes(event.kind));

  // Only the author's key can replace an addressable event
  if (isAddressableKind(event.kind) && editPubkey === event.pubkey) {
    return html`
      <div class="view-inline-composer">
        <str-post-form
          .mode=${'edit'}
          .event=${event}
          .format=${matchingFormat?.id}
          .space=${destinationOf(event)}
          .messages=${{ saveChanges: m.save, publishing: m.saving }}
          @str-post-published=${() => onComposerClose()}
        ></str-post-form>
      </div>
    `;
  }

  // Kind 1, or someone else's edit: the post type with its current values; what changed is
  // published as a kind 1 update comment replying to it. Published now only: a draft, a timed
  // post or a file uploaded later would go through `signLater` as a whole post (#705 review)
  const isAuthor = editPubkey === event.pubkey;
  return html`
    <div class="view-inline-composer">
      ${isAuthor ? nothing : html`<p class="view-edit-hint str-hint">${m.suggestHint}</p>`}
      <str-post-form
        .mode=${'edit'}
        .event=${event}
        .format=${matchingFormat?.id}
        .publisher=${updatePublisher(event, prefill ?? {})}
        .schedule=${false}
        .drafts=${false}
        .uploadLater=${false}
        .messages=${isAuthor ? { saveChanges: m.save, publishing: m.saving } : { saveChanges: m.suggestSubmit, publishing: m.suggestSubmitting }}
        @str-post-published=${() => onComposerClose()}
      ></str-post-form>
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
    });
    if (!result.success) return { refused: { errors: {}, message: result.error.message } };
    return { events: result.data ? [result.data] : [], afterPublishErrors: [] };
  };
