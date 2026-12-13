/**
 * @stufftr/web - Inline edit UI helpers for <str-post-view>
 *
 * The inline composer's templates,
 * shown when the user clicks "Edit" on an event. Its author republishes an addressable event;
 * anyone else's edit (and any edit of a kind 1 post) is an update comment, which the view applies
 * for the post's editors and shows as a suggestion otherwise.
 */

import { isAddressableKind } from '@stufftr/core/nostr/comments';
import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import { destinationOf } from '@stufftr/local/private';
import type { EventBundle, NostrPostManifest } from '@stufftr/manifest/types';
import { extractPrefillFromEvent, publishUpdateComment } from '@stufftr/posts';
import type { TemplateResult } from 'lit';
import { html, nothing } from 'lit';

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
  const dTag = event.tags.find((t: string[]) => t[0] === 'd')?.[1];
  const prefill = manifest ? extractPrefillFromEvent(event, manifest) : undefined;
  const matchingFormat = manifest?.publishFormats?.find((f) => f.kinds.includes(event.kind));

  // Only the author's key can replace an addressable event
  if (isAddressableKind(event.kind) && editPubkey === event.pubkey) {
    return html`
      <div class="view-inline-composer">
        <str-post-composer
          .manifest=${manifest}
          .dTag=${dTag}
          .space=${destinationOf(event)}
          .prefill=${prefill}
          .defaultFormatId=${matchingFormat?.id}
          .messages=${{ submit: m.save, submitting: m.saving }}
          auto-publish
          @str-post-published=${() => onComposerClose()}
        ></str-post-composer>
      </div>
    `;
  }

  // Kind 1, or someone else's edit: the full manifest editor pre-filled with current values.
  // On submit, compute a diff and publish it as a kind-1 update-comment reply.
  const isAuthor = editPubkey === event.pubkey;
  return html`
    <div class="view-inline-composer">
      ${isAuthor ? nothing : html`<p class="view-edit-hint str-hint">${m.suggestHint}</p>`}
      <str-post-composer
        .manifest=${manifest}
        .prefill=${prefill}
        .pubkey=${editPubkey || undefined}
        .defaultFormatId=${matchingFormat?.id}
        .messages=${isAuthor ? { submit: m.save, submitting: m.saving } : { submit: m.suggestSubmit, submitting: m.suggestSubmitting }}
        @str-post-submit=${(e: Event) => {
          void submitUpdate(e, event, prefill ?? {}, state);
        }}
      ></str-post-composer>
    </div>
  `;
}

/** Publishes the form's changes as an update comment, and closes the form */
async function submitUpdate(
  e: Event,
  event: DisplayableEvent,
  original: Record<string, unknown>,
  state: EditState
): Promise<void> {
  const manifest = state.effectiveManifest;
  if (!manifest) return;
  const { bundle } = (e as CustomEvent<{ bundle: EventBundle }>).detail;
  const values = bundle.metadata?.sourceForm ?? {};
  const result = await publishUpdateComment({ event, manifest, values, original });
  if (result.success) state.onComposerClose();
  else state.onError(result.error.message);
}
