/**
 * @stufftr/web/render - The toolbar above a text field: the buttons of the fields attached to it
 * (media's "Add media", …). A button with a choice opens a panel with it (`<str-field-action-panel>`)
 */

import { iconOrText } from '@stufftr/ui/web';
import { html, nothing, type TemplateResult } from 'lit';
import type { BoundFieldAction } from './fieldPost';

/** The toolbar of `actions`; none without any */
export function fieldToolbar(
  actions: readonly BoundFieldAction[]
): TemplateResult | typeof nothing {
  if (actions.length === 0) return nothing;
  // The panel of an action with a choice, loaded on first use (the element upgrades)
  if (actions.some((action) => action.setting)) void import('../fieldActionPanel');
  return html`<div class="field-toolbar" part="toolbar">
    ${actions.map(({ setting, ...action }) =>
      setting
        ? html`<str-field-action-panel .action=${{ ...action, setting }}></str-field-action-panel>`
        : html`<button
            type="button"
            class="field-action str-icon-button"
            part="button"
            title=${action.label}
            aria-label=${action.label}
            @click=${() => action.run()}
          >${iconOrText(action.icon)}</button>`
    )}
  </div>`;
}
