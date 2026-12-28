/**
 * @stufftr/calendar - <str-calendar-import>
 *
 * Publishing a calendar file's (`.ics`) events as posts of a post type. The entries are listed as
 * the agenda lists events, each with a tickbox and whether it is new, changed or published
 * already, by the user or someone else. The ticked ones are published, or added to calendars and
 * answered, by a button; what a button does can be kept under a name. The file is read on the
 * device; its entries, the links and the actions stay in this element: no event or property tells
 * the page of them. Here are the file, the links and what is kept; the list is `<str-import-list>`.
 */

import { asError } from '@stufftr/core/helpers/result';
import { watchKeptValue } from '@stufftr/local';
import { loadFieldsFor } from '@stufftr/plugins/fields';
import { strExportParts } from '@stufftr/ui';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/drop-zone';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { CALENDAR_EVENT_MANIFEST } from '../calendarManifest';
import { type IcsDraft, icsToDrafts } from '../ics';
import { uniqueDrafts } from '../importEntries';
import {
  changeImportSettings,
  IMPORT_SETTINGS_KEY,
  type ImportLink,
  type ImportSettings,
  newImportId,
  parseImportSettings,
  readImportSettings,
} from '../importKept';
import type { ImportSource } from '../importPublish';
import { renderLinkDialog } from './importDialogs';
import './importList';
import type { SettleImport } from './importList';
import { type CalendarImportMessages, DEFAULT_CALENDAR_IMPORT_MESSAGES } from './importMessages';
import { importStyles } from './importStyles';
import { renderLinks } from './importTemplates';

@customElement('str-calendar-import')
export class StrCalendarImport extends StrElement {
  static override styles = [...strStyles, importStyles];

  /** The post type the events are published as; default: calendar events */
  @property({ attribute: 'post-type' }) postType?: string;
  /** Tags each event gets, by tag name, e.g. `{ t: ['prague'] }` */
  @property({ attribute: false }) tags?: Record<string, string | string[]>;
  /** Relays besides the user's own */
  @property({ attribute: false }) relays?: string[];
  /** Overrides for the user-facing text (e.g. translations) */
  @property({ attribute: false }) messages?: Partial<CalendarImportMessages>;

  @state() _drafts?: IcsDraft[];
  @state() _settings: ImportSettings = parseImportSettings(undefined);
  @state() _error = '';
  /** The dialog for a new link: open, or open with one that is no link */
  @state() _linkDialog?: 'open' | 'invalid';

  _unwatch?: () => void;
  _source: ImportSource = {};

  get _m(): CalendarImportMessages {
    return { ...DEFAULT_CALENDAR_IMPORT_MESSAGES, ...this.messages };
  }

  override connectedCallback(): void {
    super.connectedCallback();
    const read = async () => {
      this._settings = await readImportSettings();
    };
    void read();
    this._unwatch = watchKeptValue('private', IMPORT_SETTINGS_KEY, () => void read());
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._unwatch?.();
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (!['postType', 'tags', 'relays'].some((name) => changed.has(name))) return;
    const { postType, tags, relays } = this;
    this._source = { postType, tags, relays };
  }

  async _read(file: File | undefined): Promise<void> {
    if (!file) return;
    this._error = '';
    try {
      // The date field writes each entry's day, for the list
      await loadFieldsFor(CALENDAR_EVENT_MANIFEST);
      this._drafts = uniqueDrafts(icsToDrafts(await file.text()));
    } catch (error) {
      this._error = this._m.notRead(asError(error).message);
    }
  }

  _settle: SettleImport = async (change) => {
    this._error = '';
    const { ensureKeepPrompt } = await import('@stufftr/local/web/keep');
    ensureKeepPrompt();
    const kept = await changeImportSettings(change, this._m.kept);
    if (kept.success) this._settings = kept.data;
    else this._error = this._m.failed(kept.error.message);
  };

  _changeLinks(change: (links: ImportLink[]) => ImportLink[]): void {
    void this._settle((settings) => ({ ...settings, links: change(settings.links) }));
  }

  _renderLinkDialog() {
    if (!this._linkDialog) return nothing;
    return renderLinkDialog({
      invalid: this._linkDialog === 'invalid',
      messages: this._m,
      onClose: () => {
        this._linkDialog = undefined;
      },
      onSubmit: (link) => {
        this._linkDialog = link ? undefined : 'invalid';
        if (link) this._changeLinks((links) => [...links, { id: newImportId(), ...link }]);
      },
    });
  }

  override render() {
    const m = this._m;
    const drafts = this._drafts;
    return html`<section>
      ${renderLinks(this._settings.links, m, {
        onAdd: () => {
          this._linkDialog = 'open';
        },
        onRemove: (id) => this._changeLinks((links) => links.filter((link) => link.id !== id)),
      })}
      <str-drop-zone
        exportparts=${strExportParts}
        .label=${drafts ? m.chooseOther : m.choose}
        .hint=${m.chooseHint}
        accept=".ics,text/calendar"
        @files=${(e: CustomEvent<File[]>) => {
          e.stopPropagation();
          void this._read(e.detail[0]);
        }}
      ></str-drop-zone>
      ${this._error ? html`<p class="str-message str-error" role="alert">${this._error}</p>` : nothing}
      ${
        drafts
          ? html`<str-import-list
              exportparts=${strExportParts}
              .drafts=${drafts}
              .settings=${this._settings}
              .settle=${this._settle}
              .source=${this._source}
              .messages=${m}
            ></str-import-list>`
          : nothing
      }
      ${this._renderLinkDialog()}
    </section>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-calendar-import': StrCalendarImport;
  }
}
