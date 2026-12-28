/** <str-calendar-import>'s dialogs with a post in them: an event found, and an entry's form */

import type { SignedEvent } from '@stufftr/signer';
import { strExportParts } from '@stufftr/ui';
import '@stufftr/ui/web/dialog';
import type { PostPublishedDetail } from '@stufftr/web/render';
import { html } from 'lit';
import { ref } from 'lit/directives/ref.js';
import './calendarEvent';
import type { ImportForm } from '../importPublish';
import type { CalendarImportMessages } from './importMessages';
import { keptApart } from './keptApart';

/** An event found, with its RSVP */
export const renderEventDialog = (
  address: string,
  m: CalendarImportMessages,
  onClose: () => void
) => html`<str-dialog open backdrop-close .messages=${{ close: m.close }} @close=${onClose}>
  <str-calendar-event ${ref(keptApart)} exportparts=${strExportParts} .address=${address} editable></str-calendar-event>
</str-dialog>`;

/** An entry in the post type's form, to complete (also with AI) and publish there */
export function renderFormDialog(
  form: ImportForm,
  m: CalendarImportMessages,
  { onClose, onPublished }: { onClose: () => void; onPublished: (event: SignedEvent) => void }
) {
  void import('@stufftr/web/render');
  return html`<str-dialog open heading=${String(form.values.title || m.inForm)} .messages=${{ close: m.close }} @close=${onClose}>
    <div
      ${ref(keptApart)}
      @str-post-published=${(e: CustomEvent<PostPublishedDetail>) => {
        const [event] = e.detail.events;
        if (event) onPublished(event);
      }}
    >
      <str-post
        exportparts=${strExportParts}
        .mode=${'compose'}
        .postType=${form.postType}
        .format=${form.format}
        .dTag=${form.dTag}
        .values=${form.values}
        .extraTags=${form.extraTags}
      ></str-post>
    </div>
  </str-dialog>`;
}
