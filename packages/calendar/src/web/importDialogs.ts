/** <str-calendar-import>'s dialogs: an action's calendars and answer, and a calendar's link */

import { CALENDAR_LISTS } from '@stufftr/list';
import '@stufftr/list/web';
import '@stufftr/ui/web/dialog';
import { html, nothing } from 'lit';
import { type ImportLink, importLink } from '../importKept';
import type { NewImportAction } from '../importStore';
import { RSVP_STATUSES } from '../rsvp';
import { DEFAULT_CALENDAR_SAVE_MESSAGES } from './calendarMessages';
import type { CalendarImportMessages } from './importMessages';

interface ActionDialogOptions {
  form: NewImportAction;
  /** Events it goes on with */
  count: number;
  messages: CalendarImportMessages;
  onChange: (form: NewImportAction) => void;
  onSubmit: () => void;
  onClose: () => void;
}

const LIST_MESSAGES = { ...DEFAULT_CALENDAR_SAVE_MESSAGES, fieldHint: '' };

const buttons = (cancel: string, submit: string, onClose: () => void, disabled = false) =>
  html`<div class="str-dialog-actions" part="actions">
    <button type="button" class="str-button" part="button" @click=${onClose}>${cancel}</button>
    <button type="submit" class="str-button str-filled" part="button primary" ?disabled=${disabled}>
      ${submit}
    </button>
  </div>`;

const submitted = (then: (data: FormData) => void) => (e: SubmitEvent) => {
  e.preventDefault();
  then(new FormData(e.target as HTMLFormElement));
};

/** Picks calendars and an answer; with a name they stay as a button */
export function renderActionDialog(options: ActionDialogOptions) {
  const { form, messages: m, onChange, onClose } = options;
  const nothingPicked = !form.answer && ![form.calendars].flat().some(Boolean);
  return html`<str-dialog open heading=${m.actionHeading} .messages=${{ close: m.close }} @close=${onClose}>
    <form @submit=${submitted(options.onSubmit)}>
      <div role="group" aria-label=${m.calendars}>
        <span class="str-label">${m.calendars}</span>
        <str-list-input
          .listKind=${CALENDAR_LISTS}
          .messages=${LIST_MESSAGES}
          .value=${form.calendars}
          @str-value-changed=${(e: CustomEvent<{ value: unknown }>) => {
            e.stopPropagation();
            onChange({ ...form, calendars: e.detail.value });
          }}
        ></str-list-input>
      </div>
      <label class="str-field">
        <span class="str-label" part="label">${m.answer}</span>
        <select
          class="str-input"
          part="input"
          @change=${(e: Event) => {
            const { value } = e.target as HTMLSelectElement;
            onChange({ ...form, answer: RSVP_STATUSES.find((status) => status === value) });
          }}
        >
          <option value="" ?selected=${!form.answer}>${m.noAnswer}</option>
          ${RSVP_STATUSES.map(
            (status) =>
              html`<option value=${status} ?selected=${form.answer === status}>${m.answers[status]}</option>`
          )}
        </select>
      </label>
      <label class="str-field">
        <span class="str-label" part="label">${m.actionName}</span>
        <input
          class="str-input"
          part="input"
          .value=${form.name}
          @input=${(e: Event) => onChange({ ...form, name: (e.target as HTMLInputElement).value })}
        />
        <span class="str-hint" part="hint">${m.actionNameHint}</span>
      </label>
      ${buttons(m.cancel, m.doNow(options.count), onClose, nothingPicked)}
    </form>
  </str-dialog>`;
}

interface LinkDialogOptions {
  invalid: boolean;
  messages: CalendarImportMessages;
  onSubmit: (link: Omit<ImportLink, 'id'> | undefined) => void;
  onClose: () => void;
}

/** A calendar's link and its name; submits undefined when it is no link */
export function renderLinkDialog({ invalid, messages: m, onSubmit, onClose }: LinkDialogOptions) {
  return html`<str-dialog open heading=${m.addLink} .messages=${{ close: m.close }} @close=${onClose}>
    <form
      @submit=${submitted((data) =>
        onSubmit(importLink(String(data.get('name') ?? ''), String(data.get('url') ?? '')))
      )}
    >
      <label class="str-field">
        <span class="str-label" part="label">${m.linkName}</span>
        <input class="str-input" part="input" name="name" />
      </label>
      <label class="str-field">
        <span class="str-label" part="label">${m.linkUrl}</span>
        <input class="str-input" part="input" name="url" autocomplete="off" required />
        <span class="str-hint" part="hint">${m.linkUrlHint}</span>
      </label>
      ${invalid ? html`<p class="str-message str-error" role="alert">${m.linkInvalid}</p>` : nothing}
      ${buttons(m.cancel, m.save, onClose)}
    </form>
  </str-dialog>`;
}
