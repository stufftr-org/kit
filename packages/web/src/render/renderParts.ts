/** Template parts of <str-render>: its issues and an action's confirmation */

import type { Confirmation } from '@stufftr/render/runtime';
import { html, nothing, type TemplateResult } from 'lit';
import type { RenderMessages } from './renderMessages';

export const issuesPart = (issues: readonly string[]): TemplateResult | typeof nothing =>
  issues.length > 0
    ? html`<div class="issues">
        ${issues.map((issue) => html`<p class="str-message str-error" part="error">${issue}</p>`)}
      </div>`
    : nothing;

/** The dialog asking to confirm an action; `answer` gets whether the user did */
export const confirmPart = (
  confirmation: Confirmation,
  m: RenderMessages,
  answer: (yes: boolean) => void
): TemplateResult => html`<str-dialog
  open
  heading=${confirmation.title}
  @close=${() => answer(false)}
>
  <p>${confirmation.message}</p>
  <div class="confirm-actions">
    <button type="button" class="str-button" part="button" @click=${() => answer(false)}>
      ${confirmation.cancelLabel ?? m.cancel}
    </button>
    <button
      type="button"
      class="str-button str-filled ${confirmation.variant === 'danger' ? 'str-danger' : ''}"
      part="button primary"
      @click=${() => answer(true)}
    >
      ${confirmation.confirmLabel ?? m.confirm}
    </button>
  </div>
</str-dialog>`;
