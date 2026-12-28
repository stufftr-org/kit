/**
 * @stufftr/calendar - <str-calendar-import>
 *
 * Publishing a calendar file's (`.ics`) events as posts of a post type. The entries are listed as
 * the agenda lists events, each with a tickbox and whether it is new, changed or published
 * already, by the user or someone else. The ticked ones are published, or added to calendars and
 * answered, by a button; what a button does can be kept under a name. The file is read on the
 * device; its entries, the links and the actions stay in this element: no event or property tells
 * the page of them. It draws
 * the import's store (`importStore`): here the file and the links, the list in `<str-import-list>`.
 */

import { strExportParts } from '@stufftr/ui';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/drop-zone';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { createImportStore } from '../importStore';
import { renderLinkDialog } from './importDialogs';
import './importList';
import {
  type CalendarImportMessages,
  DEFAULT_CALENDAR_IMPORT_MESSAGES,
  problemText,
} from './importMessages';
import { importStyles } from './importStyles';
import { renderLinks } from './importTemplates';

/** The dialog that asks where to keep something, loaded when it is needed */
const loadKeepPrompt = async (): Promise<void> => {
  const { ensureKeepPrompt } = await import('@stufftr/local/web/keep');
  ensureKeepPrompt();
};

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

  /** The dialog for a new link: open, or open with one that is no link */
  @state() _linkDialog?: 'open' | 'invalid';

  _store = createImportStore({
    keptLabel: () => this.messages?.kept ?? DEFAULT_CALENDAR_IMPORT_MESSAGES.kept,
    beforeKeep: loadKeepPrompt,
  });
  _stops: (() => void)[] = [];

  override connectedCallback(): void {
    super.connectedCallback();
    this._stops = [this._store.subscribe(() => this.requestUpdate()), this._store.connect()];
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    for (const stop of this._stops) stop();
  }

  override updated(changed: Map<string, unknown>): void {
    if (!['postType', 'tags', 'relays'].some((name) => changed.has(name))) return;
    const { postType, tags, relays } = this;
    this._store.setSource({ postType, tags, relays });
  }

  _renderLinkDialog(m: CalendarImportMessages) {
    if (!this._linkDialog) return nothing;
    return renderLinkDialog({
      invalid: this._linkDialog === 'invalid',
      messages: m,
      onClose: () => {
        this._linkDialog = undefined;
      },
      onSubmit: (link) => {
        this._linkDialog = link ? undefined : 'invalid';
        if (link) void this._store.addLink(link);
      },
    });
  }

  override render() {
    const m = { ...DEFAULT_CALENDAR_IMPORT_MESSAGES, ...this.messages };
    const store = this._store;
    const state = store.get();
    const { drafts, problem } = state;
    // The list says the others, next to its buttons
    const isSaidHere = problem && (!drafts?.length || problem.type === 'notRead');
    return html`<section>
      ${renderLinks(state.settings.links, m, {
        onAdd: () => {
          this._linkDialog = 'open';
        },
        onRemove: (id) => void store.removeLink(id),
      })}
      <str-drop-zone
        exportparts=${strExportParts}
        .label=${drafts ? m.chooseOther : m.choose}
        .hint=${m.chooseHint}
        accept=".ics,text/calendar"
        @files=${(e: CustomEvent<File[]>) => {
          e.stopPropagation();
          const [file] = e.detail;
          if (file) void store.open(file);
        }}
      ></str-drop-zone>
      ${isSaidHere ? html`<p class="str-message str-error" role="alert">${problemText(problem, m)}</p>` : nothing}
      ${
        drafts
          ? html`<str-import-list
              exportparts=${strExportParts}
              .store=${store}
              .state=${isSaidHere ? { ...state, problem: undefined } : state}
              .tags=${this.tags}
              .messages=${m}
            ></str-import-list>`
          : nothing
      }
      ${this._renderLinkDialog(m)}
    </section>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-calendar-import': StrCalendarImport;
  }
}
