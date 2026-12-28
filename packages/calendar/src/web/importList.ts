/**
 * <str-import-list>: a calendar file's entries in `<str-calendar-import>`: which are published
 * already, the list to pick from, and publishing the ones picked. What the file says of the
 * published ones is kept on the device, to tell its next changes from the user's own.
 */

import { asError } from '@stufftr/core/helpers/result';
import {
  DRY_RUN_CHANGE_EVENT,
  getPublicKey,
  isDryRun,
  knownPublicKey,
  onKnownPublicKeyChange,
  type SignedEvent,
} from '@stufftr/signer';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { IcsDraft } from '../ics';
import {
  agendaWindows,
  copyAfter,
  draftEvent,
  type ImportChoice,
  type ImportEntry,
  type ImportGroup,
  importedEntry,
  importGroup,
  importStep,
} from '../importEntries';
import {
  type ImportAction,
  type ImportSettings,
  newImportId,
  parseImportSettings,
  readImportCopies,
  saveImportCopies,
} from '../importKept';
import {
  findImportEntries,
  type ImportedEvent,
  type ImportForm,
  type ImportReport,
  type ImportSource,
  type ImportTarget,
  importCalendars,
  importForm,
  loadImportTarget,
  publishImport,
} from '../importPublish';
import './agendaDays';
import type { AgendaRowParts } from './agendaRow';
import { type ActionForm, renderActionDialog } from './importDialogs';
import type { EntryAct } from './importEntryView';
import './importEntryView';
import { type CalendarImportMessages, DEFAULT_CALENDAR_IMPORT_MESSAGES } from './importMessages';
import { renderEventDialog, renderFormDialog } from './importPosts';
import { importStyles } from './importStyles';
import {
  renderActions,
  renderFilters,
  renderProgress,
  renderRowBadge,
  renderTags,
  stepCounts,
} from './importTemplates';

export type SettleImport = (change: (settings: ImportSettings) => ImportSettings) => Promise<void>;

type Dialog =
  | { type: 'action'; uids: string[]; form: ActionForm }
  | { type: 'event'; address: string }
  | { type: 'form'; form: ImportForm };

@customElement('str-import-list')
export class StrImportList extends StrElement {
  static override styles = [...strStyles, importStyles];

  /** The file's entries, one per UID */
  @property({ attribute: false }) drafts: readonly IcsDraft[] = [];
  @property({ attribute: false }) settings: ImportSettings = parseImportSettings(undefined);
  /** Changes the settings where they are kept */
  @property({ attribute: false }) settle?: SettleImport;
  /** The post type, tags and relays; another object looks for the entries again */
  @property({ attribute: false }) source: ImportSource = {};
  @property({ attribute: false }) messages: CalendarImportMessages =
    DEFAULT_CALENDAR_IMPORT_MESSAGES;

  /** What the entries searched for are, by UID */
  @state() _entries: Readonly<Record<string, ImportEntry>> = {};
  @state() _choices: Readonly<Record<string, ImportChoice>> = {};
  /** What was done with each here, or why it failed */
  @state() _results: Readonly<Record<string, ImportedEvent | Error>> = {};
  @state() _ticked: readonly string[] = [];
  /** Not listed until the user asks */
  @state() _hidden: readonly ImportGroup[] = ['past', 'skipped'];
  @state() _searching = false;
  @state() _progress?: { done: number; count: number };
  @state() _report?: ImportReport;
  @state() _notice = '';
  @state() _error = '';
  @state() _dialog?: Dialog;

  _stop?: AbortController;
  _searches = 0;
  /** Copies are kept one after another, as each write reads those there */
  _keeping: Promise<unknown> = Promise.resolve();
  _unfollow: (() => void)[] = [];

  override connectedCallback(): void {
    super.connectedCallback();
    const redraw = () => this.requestUpdate();
    window.addEventListener(DRY_RUN_CHANGE_EVENT, redraw);
    this._unfollow = [
      // Which events are the user's own depends on who it is
      onKnownPublicKeyChange(() => {
        if (!this._progress) void this._searchAgain();
      }),
      () => window.removeEventListener(DRY_RUN_CHANGE_EVENT, redraw),
    ];
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._stop?.abort();
    for (const stop of this._unfollow) stop();
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (!changed.has('drafts')) return;
    this._stop?.abort();
    this._choices = {};
    this._results = {};
    this._ticked = [];
    this._report = undefined;
    this._notice = '';
  }

  override updated(changed: Map<string, unknown>): void {
    if (changed.has('drafts') || changed.has('source')) {
      void this._searchAgain();
    } else if (changed.has('settings')) {
      // One not skipped anymore wasn't looked for
      void this._search();
    }
  }

  async _target(): Promise<ImportTarget> {
    const target = await loadImportTarget(this.source);
    if (!target) throw new Error(this.messages.noPostType);
    return target;
  }

  async _searchAgain(): Promise<void> {
    this._entries = {};
    await this._search();
  }

  _group(draft: IcsDraft): ImportGroup {
    return importGroup(draft, this._entries[draft.uid], this.settings);
  }

  _isShown(draft: IcsDraft): boolean {
    const group = this._group(draft);
    return group !== 'private' && !this._hidden.includes(group);
  }

  /** Looks for the entries listed: those hidden (past, skipped) only once they are shown */
  async _search(): Promise<void> {
    const drafts = this.drafts.filter((draft) => this._isShown(draft) && !this._entries[draft.uid]);
    const search = ++this._searches;
    if (drafts.length === 0) {
      this._searching = false;
      return;
    }
    this._searching = true;
    this._error = '';
    try {
      const target = await this._target();
      const pubkey = knownPublicKey();
      const copies = pubkey ? await readImportCopies(pubkey) : {};
      const user = { copies, ...(pubkey ? { pubkey } : {}) };
      const entries = await findImportEntries(target, drafts, user);
      if (search !== this._searches) return;
      this._entries = {
        ...this._entries,
        ...Object.fromEntries(entries.map((entry) => [entry.draft.uid, entry])),
      };
      // Published another way and the same as the file: its next changes are the file's
      for (const entry of entries) {
        if (entry.status === 'published' && !entry.copy) this._keep(entry, []);
      }
    } catch (error) {
      if (search === this._searches) this._error = this.messages.failed(asError(error).message);
    } finally {
      if (search === this._searches) this._searching = false;
    }
  }

  /** Keeps what the file says of the user's own event; the copy */
  _keep(entry: ImportEntry, taken: readonly string[]) {
    const copy = copyAfter(entry, taken);
    const pubkey = knownPublicKey();
    // In test mode nothing is published: there is nothing to compare with later
    if (pubkey && !isDryRun()) {
      this._keeping = this._keeping.then(() =>
        saveImportCopies(pubkey, { [entry.draft.uid]: copy })
      );
    }
    return copy;
  }

  _skip(uids: readonly string[], skipped: boolean): void {
    this._ticked = this._ticked.filter((uid) => !uids.includes(uid));
    void this.settle?.((settings) => {
      const others = settings.skipped.filter((uid) => !uids.includes(uid));
      return { ...settings, skipped: skipped ? [...others, ...uids] : others };
    });
  }

  _step(entry: ImportEntry) {
    return importStep(entry, this._choices[entry.draft.uid]);
  }

  _chosen(uids: readonly string[]): ImportEntry[] {
    return uids.flatMap((uid) => this._entries[uid] ?? []);
  }

  /** Signed in only now: whether what was picked is still what it seemed */
  async _signedIn(uids: readonly string[]): Promise<boolean> {
    if (knownPublicKey()) return true;
    const steps = () =>
      this._chosen(uids)
        .map((entry) => this._step(entry) ?? '')
        .join();
    const before = steps();
    await getPublicKey();
    await this._searchAgain();
    if (steps() === before) return true;
    this._notice = this.messages.checkedAgain;
    return false;
  }

  /** Publishes, updates or suggests them; with an action also adds and answers them */
  async _run(uids: readonly string[], action?: Pick<ImportAction, 'calendars' | 'answer'>) {
    if (this._progress) return;
    this._notice = '';
    this._error = '';
    this._report = undefined;
    const stop = new AbortController();
    this._stop = stop;
    this._progress = { done: 0, count: uids.length };
    try {
      if (!(await this._signedIn(uids))) return;
      const target = await this._target();
      const entries = this._chosen(uids).filter((entry) => {
        const step = this._step(entry);
        return action ? step : step && step !== 'add';
      });
      this._report = await publishImport({
        target,
        entries,
        choices: this._choices,
        ...(action ? { action } : {}),
        onProgress: (done) => {
          this._progress = { done, count: entries.length };
        },
        onDone: (done) => this._imported(target, done),
        signal: stop.signal,
      });
      for (const { uid, error } of this._report.failed) {
        if (uid) this._results = { ...this._results, [uid]: error };
      }
    } catch (error) {
      this._error = this.messages.failed(asError(error).message);
    } finally {
      this._progress = undefined;
      void this._search();
    }
  }

  /** An entry was published, updated or added */
  _imported(target: ImportTarget, done: ImportedEvent): void {
    const { uid, event, step, taken } = done;
    const entry = this._entries[uid];
    if (!entry) return;
    this._results = { ...this._results, [uid]: done };
    this._ticked = this._ticked.filter((other) => other !== uid);
    const { [uid]: _done, ...choices } = this._choices;
    this._choices = choices;
    if (step === 'add' || event.pubkey !== knownPublicKey()) return;
    const isUpdate = step === 'update';
    const copy = this._keep(isUpdate ? entry : { ...entry, differences: [] }, taken);
    const next = importedEntry(target.post, entry, event, copy);
    this._entries = { ...this._entries, [uid]: next };
  }

  /** The event stays as it is: the file's changes so far aren't said again */
  _keepPublished(entry: ImportEntry): void {
    const { uid } = entry.draft;
    const copy = this._keep({ ...entry, differences: [] }, []);
    const next: ImportEntry = { ...entry, status: 'published', differences: [], copy };
    this._entries = { ...this._entries, [uid]: next };
  }

  _act(uid: string, act: EntryAct): void {
    const entry = this._entries[uid];
    if (!entry) return;
    if (act.type === 'choose') this._choices = { ...this._choices, [uid]: act.choice };
    if (act.type === 'run') void this._run([uid]);
    if (act.type === 'addTo') this._openAction([uid]);
    if (act.type === 'form') void this._openForm(entry);
    if (act.type === 'keep') this._keepPublished(entry);
    if (act.type === 'skip') this._skip([uid], !this.settings.skipped.includes(uid));
    if (act.type === 'open') this._dialog = { type: 'event', address: act.address };
  }

  async _openForm(entry: ImportEntry): Promise<void> {
    try {
      const form = importForm(await this._target(), entry, this._choices[entry.draft.uid]);
      this._dialog = { type: 'form', form };
    } catch (error) {
      this._error = this.messages.failed(asError(error).message);
    }
  }

  /** Checked by the user as a whole: the file says nothing they haven't seen */
  async _publishedInForm(uid: string, event: SignedEvent): Promise<void> {
    const entry = this._entries[uid];
    if (!entry) return;
    const step = entry.isOwn ? 'update' : 'publish';
    const taken = Object.keys(entry.draft.formData);
    this._imported(await this._target(), { uid, event, step, taken });
  }

  _openAction(uids: string[]): void {
    this._dialog = { type: 'action', uids, form: { calendars: null, name: '' } };
  }

  async _submitAction(uids: string[], form: ActionForm): Promise<void> {
    this._dialog = undefined;
    this._error = '';
    try {
      const calendars = await importCalendars(form.calendars, this.source.relays);
      const action = { calendars, ...(form.answer ? { answer: form.answer } : {}) };
      const name = form.name.trim();
      if (name) {
        await this.settle?.((settings) => ({
          ...settings,
          actions: [...settings.actions, { id: newImportId(), name, ...action }],
        }));
      }
      await this._run(uids, action);
    } catch (error) {
      this._error = this.messages.failed(asError(error).message);
    }
  }

  _rowParts(draft: IcsDraft, first: boolean): AgendaRowParts {
    const m = this.messages;
    const { uid } = draft;
    const entry = this._entries[uid];
    const choice = this._choices[uid] ?? {};
    const title = String(draft.formData.title ?? '');
    const canTick = !!entry && !!importStep(entry, choice);
    return {
      // A later day of the same event has no second tickbox
      lead: html`<input
        type="checkbox"
        style=${first ? nothing : 'visibility: hidden'}
        aria-label=${m.select(title)}
        .checked=${this._ticked.includes(uid)}
        ?disabled=${!canTick || !!this._progress}
        @change=${(e: Event) => {
          const others = this._ticked.filter((other) => other !== uid);
          this._ticked = (e.target as HTMLInputElement).checked ? [...others, uid] : others;
        }}
      />`,
      badge: renderRowBadge(entry, this._results[uid], m),
      opened: html`<str-import-entry
        .entry=${entry}
        .choice=${choice}
        .skipped=${this.settings.skipped.includes(uid)}
        .busy=${!!this._progress}
        .messages=${m}
        .act=${(act: EntryAct) => this._act(uid, act)}
      ></str-import-entry>`,
    };
  }

  _renderDays(drafts: readonly IcsDraft[]) {
    const m = this.messages;
    const events = drafts.flatMap((draft) => draftEvent(draft, m.untitled) ?? []);
    if (events.length === 0) return html`<p class="str-empty">${m.nothingShown}</p>`;
    const byUid = new Map(drafts.map((draft) => [draft.uid, draft]));
    const threads = events.map((root) => ({ root }));
    const rowParts = (event: SignedEvent, first: boolean) => {
      const draft = byUid.get(event.id);
      return draft ? this._rowParts(draft, first) : {};
    };
    return agendaWindows(events).map(
      (window) => html`<str-calendar-days
        .threads=${threads}
        .window=${window}
        .rowParts=${rowParts}
      ></str-calendar-days>`
    );
  }

  _renderActions(shown: readonly IcsDraft[]) {
    const m = this.messages;
    if (this._progress) return renderProgress(this._progress, m, () => this._stop?.abort());
    const listed = shown.map(({ uid }) => uid);
    const ticked = this._ticked.filter((uid) => listed.includes(uid));
    const selectable = this._chosen(listed).filter((entry) => this._step(entry));
    return renderActions({
      count: ticked.length,
      steps: stepCounts(this._chosen(ticked), this._choices),
      canSelect: selectable.length > 0,
      actions: this.settings.actions,
      report: this._report,
      messages: m,
      onSelect: (all) => {
        this._ticked = all ? selectable.map(({ draft }) => draft.uid) : [];
      },
      onPublish: () => void this._run(ticked),
      onAction: (action) => void this._run(ticked, action),
      onAddTo: () => this._openAction(ticked),
      onRemove: (id) =>
        void this.settle?.((settings) => ({
          ...settings,
          actions: settings.actions.filter((action) => action.id !== id),
        })),
      onSkip: () => this._skip(ticked, true),
    });
  }

  _renderDialog() {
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
        onSubmit: () => void this._submitAction(dialog.uids, dialog.form),
      });
    }
    if (dialog?.type === 'event') return renderEventDialog(dialog.address, m, onClose);
    if (dialog?.type !== 'form') return nothing;
    const { form } = dialog;
    return renderFormDialog(form, m, {
      onClose,
      onPublished: (event) => {
        onClose();
        void this._publishedInForm(form.uid, event);
      },
    });
  }

  override render() {
    const m = this.messages;
    const { drafts } = this;
    if (drafts.length === 0) return html`<p class="str-empty">${m.noEvents}</p>`;
    const shown = drafts.filter((draft) => this._isShown(draft));
    const groups = drafts.map((draft) => this._group(draft));
    const isPrivate = groups.filter((group) => group === 'private').length;
    return html`
      ${renderTags(this.source.tags, m)}
      ${isDryRun() ? html`<p class="str-message str-info">${m.testMode}</p>` : nothing}
      ${knownPublicKey() ? nothing : html`<p class="str-hint">${m.signedOut}</p>`}
      ${renderFilters(groups, this._hidden, m, (hidden) => {
        this._hidden = hidden;
        void this._search();
      })}
      ${isPrivate ? html`<p class="str-hint">${m.hidden(isPrivate)}</p>` : nothing}
      <div role="status">${this._searching ? m.searching : nothing}</div>
      ${this._notice ? html`<p class="str-message str-warning" role="alert">${this._notice}</p>` : nothing}
      <div>${this._renderDays(shown)}</div>
      ${this._error ? html`<p class="str-message str-error" role="alert">${this._error}</p>` : nothing}
      ${this._renderActions(shown)}
      ${this._renderDialog()}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-import-list': StrImportList;
  }
}
