/**
 * A `StrPost`'s publish area (#560): what Publish will do and the standards warnings
 * (`renderPublishNotes`), the post's status, the format picker, the consent, "Publish at" and the
 * outbox's menu when it is loaded, the Publish button, and the "Publish with warnings?" dialog
 */

import { html, nothing, type TemplateResult } from 'lit';
import type { StrPostForm } from './postElement';
import { renderFormatPicker } from './postFormParts';
import { renderPublishNotes, renderWarningsDialog } from './postWarnings';

/** The area under a post being composed or edited; `outbox` and `consent` once loaded */
export function renderPublishPart(
  post: StrPostForm,
  outbox: typeof import('./postOutbox') | undefined,
  consent: typeof import('./postConsent') | undefined
): TemplateResult {
  const status = post._status;
  const busy = post._busy;
  const said = post._said(status);
  const label = post.mode === 'edit' ? post._m.saveChanges : post._m.publish;
  const parts = outbox?.renderSendButton(post, {
    label,
    // Where it goes: an edited post stays where it is
    where: post.mode !== 'edit',
    submit: () => void post._submit(),
    onSaved: (message) => {
      post._status = { state: 'saved', message };
    },
  });
  return html`<div class="actions">
      ${renderPublishNotes(post)}
      ${
        said
          ? html`<p
            class="str-message ${status?.state === 'refused' ? 'str-error' : ''}"
            part=${status?.state === 'refused' ? 'error' : 'message'}
            role="status"
          >
            ${said}
          </p>`
          : nothing
      }
      ${renderFormatPicker(post, post._m)}
      ${consent?.renderPostConsent(post) ?? nothing}
      ${parts?.sendAt ?? nothing}
      <div class="str-toolbar" part="actions">
        ${
          parts?.button ??
          html`<button
            class="str-button str-filled"
            part="button primary"
            ?disabled=${busy}
            @click=${() => post._submit()}
          >
            ${label}
          </button>`
        }
        ${outbox?.renderComposeMenu(post) ?? nothing}
      </div>
      ${renderWarningsDialog(post)}
    </div>`;
}
