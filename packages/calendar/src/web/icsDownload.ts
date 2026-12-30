/**
 * @stufftr/plugin-date - <str-ics-download>
 *
 * Downloads a calendar event as an `.ics` file, for calendar apps: a button for an app's own
 * page; a post's card has it in its "⋯" menu (`eventMenuItems.ts`). Accepts .target (the event's address) and .relays.
 */

import { StrElement, strStyles } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { downloadEventIcs } from '../browser/downloadIcs';
import { isCalendarEventAddress } from '../rsvp';
import { DEFAULT_ICS_MESSAGES, type IcsMessages } from './icsMessages';
import { rsvpStyles } from './rsvpStyles';

@customElement('str-ics-download')
export class StrIcsDownload extends StrElement {
  static override styles = [...strStyles, rsvpStyles];

  @property() target = '';
  @property({ type: Array }) relays?: string[];
  @property({ type: Object }) messages: Partial<IcsMessages> = {};

  @state() _busy = false;
  @state() _error = '';

  get _m(): IcsMessages {
    return { ...DEFAULT_ICS_MESSAGES, ...this.messages };
  }

  async _download(): Promise<void> {
    this._busy = true;
    this._error = '';
    try {
      const saved = await downloadEventIcs(this.target, this.relays);
      if (!saved) this._error = this._m.failed(this._m.notFound);
    } catch (error) {
      this._error = this._m.failed(error instanceof Error ? error.message : String(error));
    } finally {
      this._busy = false;
    }
  }

  override render() {
    if (!isCalendarEventAddress(this.target)) return nothing;
    const m = this._m;
    return html`
      <button type="button" class="str-chip" part="chip" title=${m.title} ?disabled=${this._busy} @click=${this._download}>
        ${this._busy ? m.preparing : m.download}
      </button>
      ${this._error ? html`<p class="error str-field-error" part="error" role="alert">${this._error}</p>` : nothing}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-ics-download': StrIcsDownload;
  }
}
