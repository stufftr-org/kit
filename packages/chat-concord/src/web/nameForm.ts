/** The dialog that changes a name and a text about it: of a community, or of a channel */

import '@stufftr/ui/web/dialog';
import { css, html, type TemplateResult } from 'lit';
import type { ConcordMessages } from './concordMessages';

export interface Named {
  title: string;
  about: string;
}

export const nameFormStyles = css`
  form {
    display: flex;
    flex-direction: column;
    gap: var(--str-space-3);
  }
`;

/** Only what the user changed: someone else may have changed the rest meanwhile */
const changeOf = (form: HTMLFormElement, before: Named): Partial<Named> => {
  const data = new FormData(form);
  const read = (name: string): string => String(data.get(name) ?? '').trim();
  const [title, about] = [read('title'), read('about')];
  return {
    ...(title && title !== before.title ? { title } : {}),
    ...(about !== before.about ? { about } : {}),
  };
};

/** `on.save` gets what changed, maybe nothing; the caller closes it */
export const nameForm = (
  {
    heading,
    aboutLabel,
    before,
    messages: m,
    extra,
  }: {
    heading: string;
    aboutLabel: string;
    before: Named;
    messages: ConcordMessages;
    extra?: TemplateResult;
  },
  on: { save: (change: Partial<Named>) => void; close: () => void }
): TemplateResult => html`<str-dialog open heading=${heading} @close=${on.close}>
  <form
    @submit=${(e: SubmitEvent) => {
      e.preventDefault();
      on.save(changeOf(e.target as HTMLFormElement, before));
    }}
  >
    ${extra}
    <label class="str-field">
      <span class="str-label">${m.title}</span>
      <input class="str-input" name="title" required .value=${before.title} />
    </label>
    <label class="str-field">
      <span class="str-label">${aboutLabel}</span>
      <textarea class="str-input" name="about" rows="4" .value=${before.about}></textarea>
    </label>
    <div class="str-dialog-actions">
      <button type="button" class="str-button" @click=${on.close}>${m.cancel}</button>
      <button type="submit" class="str-button str-filled">${m.save}</button>
    </div>
  </form>
</str-dialog>`;
