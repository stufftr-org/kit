/** Template parts of <str-render>: its issues and an action's confirmation */

import type { Confirmation } from '@stufftr/render/runtime';
import { html, nothing, type TemplateResult } from 'lit';
import '@stufftr/ui/web/confirm-dialog';
import type { RenderMessages } from './renderMessages';

export const issuesPart = (issues: readonly string[]): TemplateResult | typeof nothing =>
  issues.length > 0
    ? html`<div class="issues">
        ${issues.map((issue) => html`<p class="str-message str-error" part="error">${issue}</p>`)}
      </div>`
    : nothing;

/** The kept values that couldn't be saved (#705): a warning each, until it is saved again */
export const unsavedPart = (unsaved: readonly string[]): TemplateResult | typeof nothing =>
  unsaved.length > 0
    ? html`<div class="unsaved" role="status">
        ${unsaved.map((text) => html`<p class="str-message str-warning" part="warning">${text}</p>`)}
      </div>`
    : nothing;

/** The dialog asking to confirm an action; `answer` gets whether the user did */
export const confirmPart = (
  confirmation: Confirmation,
  m: RenderMessages,
  answer: (yes: boolean) => void
): TemplateResult => html`<str-confirm-dialog
  open
  exportparts="dialog, header, button, primary"
  heading=${confirmation.title}
  message=${confirmation.message}
  confirm-label=${confirmation.confirmLabel ?? m.confirm}
  cancel-label=${confirmation.cancelLabel ?? m.cancel}
  variant=${confirmation.variant ?? 'default'}
  @str-confirm=${() => answer(true)}
  @str-cancel=${() => answer(false)}
  >${
    confirmation.detail === undefined
      ? nothing
      : html`<pre class="str-code" part="code">${confirmation.detail}</pre>`
  }</str-confirm-dialog
>`;
