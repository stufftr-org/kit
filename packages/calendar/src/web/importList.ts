/**
 * <str-import-list>: a calendar file's entries in `<str-calendar-import>`: the list to pick from,
 * an opened entry, the buttons that publish and their dialogs. Draws the import's store
 * (`importStore`), which does the rest.
 */

import { DRY_RUN_CHANGE_EVENT, isDryRun, knownPublicKey, type SignedEvent } from '@stufftr/signer';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { agendaWindows, draftEvent } from '../importEntries';
import type { ImportForm } from '../importPublish';
import {
  type ImportRow,
  type ImportStore,
  importRows,
  type NewImportAction,
  stepCounts,
} from '../importStore';
import './agendaDays';
import type { AgendaRowParts } from './agendaRow';
import { renderActionDialog } from './importDialogs';
import type { EntryAct } from './importEntryView';
import './importEntryView';
import {
  type CalendarImportMessages,
  DEFAULT_CALENDAR_IMPORT_MESSAGES,
  problemText,
} from './importMessages';
import { renderEventDialog, renderFormDialog } from './importPosts';
import { importStyles } from './importStyles';
import {
  renderActions,
  renderFilters,
  renderProgress,
  renderRowBadge,
  renderTags,
} from './importTemplates';

type Dialog =
  | { type: 'action'; uids: readonly string[]; form: NewImportAction }
  | { type: 'event'; address: string }
  | { type: 'form'; form: ImportForm };

@customElement('str-import-list')
export class StrImportList extends StrElement {
  static override styles = [...strStyles, importStyles];

  /** Not followed here: the element around draws this one again with each `state` */
  @property({ attribute: false }) store?: ImportStore;
  @property({ attribute: false }) state?: ReturnType<ImportStore['get']>;
  /** The tags each event gets, to show them */
  @property({ attribute: false }) tags?: unknown;
  @property({ attribute: false }) messages: CalendarImportMessages =
    DEFAULT_CALENDAR_IMPORT_MESSAGES;

  @state() _dialog?: Dialog;

  _redraw = (): void => this.requestUpdate();

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener(DRY_RUN_CHANGE_EVENT, this._redraw);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener(DRY_RUN_CHANGE_EVENT, this._redraw);
  }

  _act(uid: string, act: EntryAct): void {
    const { store } = this;
    if (act.type === 'choose') store?.choose(uid, act.choice);
    if (act.type === 'run') void store?.run([uid]);
    if (act.type === 'addTo') this._openAction([uid]);
    if (act.type === 'form') void this._openForm(uid);
    if (act.type === 'keep') store?.keepPublished(uid);
    if (act.type === 'skip') void store?.skip([uid], !this.state?.settings.skipped.includes(uid));
    if (act.type === 'open') this._dialog = { type: 'event', address: act.address };
  }

  async _openForm(uid: string): Promise<void> {
    const form = await this.store?.form(uid);
    if (form) this._dialog = { type: 'form', form };
  }

  _openAction(uids: readonly string[]): void {
    this._dialog = { type: 'action', uids, form: { calendars: null, name: '' } };
  }

  _rowParts({ draft, entry, step }: ImportRow, first: boolean): AgendaRowParts {
    const m = this.messages;
    const { uid } = draft;
    const { ticked, choices, results, settings, progress } = this.state ?? {};
    return {
      // A later day of the same event has no second tickbox
      lead: html`<input
        type="checkbox"
        style=${first ? nothing : 'visibility: hidden'}
        aria-label=${m.select(String(draft.formData.title ?? ''))}
        .checked=${!!ticked?.includes(uid)}
        ?disabled=${!step || !!progress}
        @change=${(e: Event) => this.store?.tick(uid, (e.target as HTMLInputElement).checked)}
      />`,
      badge: renderRowBadge(entry, results?.[uid], m),
      opened: html`<str-import-entry
        .entry=${entry}
        .choice=${choices?.[uid] ?? {}}
        .skipped=${!!settings?.skipped.includes(uid)}
        .busy=${!!progress}
        .messages=${m}
        .act=${(act: EntryAct) => this._act(uid, act)}
      ></str-import-entry>`,
    };
  }

  _renderDays(shown: readonly ImportRow[]) {
    const m = this.messages;
    const events = shown.flatMap(({ draft }) => draftEvent(draft, m.untitled) ?? []);
    if (events.length === 0) return html`<p class="str-empty">${m.nothingShown}</p>`;
    const byUid = new Map(shown.map((row) => [row.draft.uid, row]));
    const threads = events.map((root) => ({ root }));
    const rowParts = (event: SignedEvent, first: boolean) => {
      const row = byUid.get(event.id);
      return row ? this._rowParts(row, first) : {};
    };
    return agendaWindows(events).map(
      (window) => html`<str-calendar-days
        .threads=${threads}
        .window=${window}
        .rowParts=${rowParts}
      ></str-calendar-days>`
    );
  }

  _renderActions(shown: readonly ImportRow[], store: ImportStore) {
    const m = this.messages;
    const { progress, ticked, settings, report } = store.get();
    if (progress) return renderProgress(progress, m, store.stop);
    const picked = shown.filter(({ draft }) => ticked.includes(draft.uid));
    const uids = picked.map(({ draft }) => draft.uid);
    const selectable = shown.filter(({ step }) => step).map(({ draft }) => draft.uid);
    return renderActions({
      count: uids.length,
      steps: stepCounts(picked),
      canSelect: selectable.length > 0,
      actions: settings.actions,
      report,
      messages: m,
      onSelect: (all) => store.setTicked(all ? selectable : []),
      onPublish: () => void store.run(uids),
      onAction: (action) => void store.run(uids, action),
      onAddTo: () => this._openAction(uids),
      onRemove: (id) => void store.removeAction(id),
      onSkip: () => void store.skip(uids, true),
    });
  }

  _renderDialog(store: ImportStore) {
    const dialog = this._dialog;
    const m = this.messages;
    const onClose = () => {
      this._dialog = undefined;
    };
    if (dialog?.type === 'action') {
      return renderActionDialog({
        form: dialog.form,
        count: dialog.uids.length,
        messages: m,
        onClose,
        onChange: (form) => {
          this._dialog = { ...dialog, form };
        },
        onSubmit: () => {
          onClose();
          void store.runNew(dialog.uids, dialog.form);
        },
      });
    }
    if (dialog?.type === 'event') return renderEventDialog(dialog.address, m, onClose);
    if (dialog?.type !== 'form') return nothing;
    const { form } = dialog;
    return renderFormDialog(form, m, {
      onClose,
      onPublished: (event) => {
        onClose();
        store.publishedInForm(form.uid, event);
      },
    });
  }

  override render() {
    const { messages: m, store, state } = this;
    if (!store || !state) return nothing;
    const { hidden, problem } = state;
    const rows = importRows(state);
    if (rows.length === 0) return html`<p class="str-empty">${m.noEvents}</p>`;
    const shown = rows.filter(({ isShown }) => isShown);
    const groups = rows.map(({ group }) => group);
    const isPrivate = groups.filter((group) => group === 'private').length;
    return html`
      ${renderTags(this.tags, m)}
      ${isDryRun() ? html`<p class="str-message str-info">${m.testMode}</p>` : nothing}
      ${knownPublicKey() ? nothing : html`<p class="str-hint">${m.signedOut}</p>`}
      ${renderFilters(groups, hidden, m, store.setHidden)}
      ${isPrivate ? html`<p class="str-hint">${m.hidden(isPrivate)}</p>` : nothing}
      <div role="status">${state.searching ? m.searching : nothing}</div>
      ${state.isRechecked ? html`<p class="str-message str-warning" role="alert">${m.checkedAgain}</p>` : nothing}
      <div>${this._renderDays(shown)}</div>
      ${problem ? html`<p class="str-message str-error" role="alert">${problemText(problem, m)}</p>` : nothing}
      ${this._renderActions(shown, store)}
      ${this._renderDialog(store)}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-import-list': StrImportList;
  }
}
