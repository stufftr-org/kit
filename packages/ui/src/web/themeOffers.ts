/**
 * What <str-theme-editor> shows in a page inside an app (`embedded`, #924): the page's looks, each
 * as a tiny page in the look (a heading, text, a button, a chip), to add to the app's themes. Plain functions; the element keeps the state.
 */

import { html, nothing, type TemplateResult } from 'lit';
import type { StrTheme } from '../theme';
import { isHardToRead, type ThemePreset } from '../themeLooks';
import { applyTheme } from './applyTheme';
import type { LookPicker } from './lookPicker';
import type { ThemeEditorMessages } from './themeEditorMessages';

export const offersTemplate = (
  looks: readonly ThemePreset[],
  picker: LookPicker,
  m: ThemeEditorMessages
): TemplateResult => html`<div class="str-theme-editor" part="container">
  <p class="str-hint" part="hint">${m.offerHint}</p>
  <ul class="offers">
    ${looks.map(
      (look) => html`<li class="offer">
        <div class="preview str-theme">
          <span class="name" part="label">${look.label}</span>
          <span aria-hidden="true">${m.sampleText}</span>
          <span class="samples" aria-hidden="true">
            <span class="str-button str-filled str-small">${m.sampleButton}</span>
            <span class="str-chip">${m.sampleChip}</span>
          </span>
        </div>
        ${
          isHardToRead(look.theme)
            ? html`<span class="str-hint" part="hint">${m.hardToRead}</span>`
            : nothing
        }
        ${
          picker.has(look.theme)
            ? html`<span class="str-hint" part="hint" role="status">${m.lookAdded}</span>`
            : html`<button
                type="button"
                class="str-button str-tonal str-small"
                part="button"
                aria-label=${m.addLookNamed(look.label)}
                @click=${() => picker.add(look)}
              >
                ${m.addLook}
              </button>`
        }
      </li>`
    )}
  </ul>
</div>`;

/** Puts each look on its preview, in the order drawn; returns the function that takes them off */
export function drawPreviews(root: ParentNode, themes: readonly StrTheme[]): () => void {
  const removes = [...root.querySelectorAll<HTMLElement>('.preview')].flatMap((preview, i) => {
    const theme = themes[i];
    return theme ? [applyTheme(theme, preview)] : [];
  });
  return () => {
    for (const remove of removes) remove();
  };
}
