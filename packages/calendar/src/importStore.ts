/**
 * @stufftr/calendar - The state of an open import, without a UI: the file's entries and what each
 * is, what is ticked and chosen, publishing them, and the links and actions kept
 *
 * One store per import, as `@stufftr/map`'s store is one per map: a UI draws its state (`get`,
 * `subscribe`, as React's `useSyncExternalStore` takes them) and calls its functions.
 * `<str-calendar-import>` is one such UI.
 */

import { asError } from '@stufftr/core/helpers/result';
import { watchKeptValue } from '@stufftr/local';
import { loadFieldsFor } from '@stufftr/plugins/fields';
import {
  getPublicKey,
  isDryRun,
  knownPublicKey,
  onKnownPublicKeyChange,
  type SignedEvent,
} from '@stufftr/signer';
import { CALENDAR_EVENT_MANIFEST } from './calendarManifest';
import { type IcsDraft, icsToDrafts } from './ics';
import {
  copyAfter,
  type ImportChoice,
  type ImportCopy,
  type ImportEntry,
  type ImportGroup,
  type ImportStep,
  importedEntry,
  importGroup,
  importStep,
  uniqueDrafts,
} from './importEntries';
import {
  changeImportSettings,
  IMPORT_SETTINGS_KEY,
  type ImportAction,
  type ImportLink,
  type ImportSettings,
  newImportId,
  parseImportSettings,
  readImportCopies,
  readImportSettings,
  saveImportCopies,
} from './importKept';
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
} from './importPublish';
import type { RsvpStatus } from './rsvp';

/** What went wrong: the file couldn't be read, the post type wasn't found, or anything else */
export interface ImportProblem {
  type: 'notRead' | 'noPostType' | 'failed';
  reason: string;
}

export interface ImportState {
  /** The file's entries, one per UID; none before a file is opened */
  drafts?: readonly IcsDraft[];
  /** What the entries searched for are, by UID */
  entries: Readonly<Record<string, ImportEntry>>;
  choices: Readonly<Record<string, ImportChoice>>;
  /** What was done with each here, or why it failed */
  results: Readonly<Record<string, ImportedEvent | Error>>;
  ticked: readonly string[];
  /** Not listed until the user asks */
  hidden: readonly ImportGroup[];
  settings: ImportSettings;
  searching: boolean;
  progress?: { done: number; count: number } | undefined;
  report?: ImportReport | undefined;
  /** After signing in, some entries are something else than they seemed: nothing was published */
  isRechecked: boolean;
  problem?: ImportProblem | undefined;
}

/** What to do with entries besides publishing them; with a name it is kept */
export interface NewImportAction {
  /** A list field's value: addresses, and `new:<title>` */
  calendars: unknown;
  answer?: RsvpStatus | undefined;
  name: string;
}

export interface ImportStoreOptions {
  source?: ImportSource;
  /** What is kept, as the question where to keep it names it */
  keptLabel?: () => string;
  /** Before something is kept, e.g. to load the dialog that asks where */
  beforeKeep?: () => Promise<void>;
}

export interface ImportStore {
  get: () => ImportState;
  subscribe: (listener: () => void) => () => void;
  /** Follows who is signed in and what is kept, until the function returned is called */
  connect: () => () => void;
  setSource: (source: ImportSource) => void;
  /** Reads a calendar file; its entries replace the last one's */
  open: (file: Pick<Blob, 'text'>) => Promise<void>;
  setHidden: (hidden: readonly ImportGroup[]) => void;
  setTicked: (uids: readonly string[]) => void;
  tick: (uid: string, ticked: boolean) => void;
  choose: (uid: string, choice: ImportChoice) => void;
  skip: (uids: readonly string[], skipped: boolean) => Promise<void>;
  /** Publishes, updates or suggests them; with an action also adds and answers them */
  run: (
    uids: readonly string[],
    action?: Pick<ImportAction, 'calendars' | 'answer'>
  ) => Promise<void>;
  /** The same with a new action, kept first when it has a name */
  runNew: (uids: readonly string[], action: NewImportAction) => Promise<void>;
  /** Stops publishing before the next entry */
  stop: () => void;
  /** The event stays as it is: the file's changes so far aren't said again */
  keepPublished: (uid: string) => void;
  /** What the post form of an entry starts with */
  form: (uid: string) => Promise<ImportForm | undefined>;
  /** The entry was published in the form */
  publishedInForm: (uid: string, event: SignedEvent) => void;
  addLink: (link: Omit<ImportLink, 'id'>) => Promise<void>;
  removeLink: (id: string) => Promise<void>;
  removeAction: (id: string) => Promise<void>;
}

export type ImportStepCounts = Readonly<Record<ImportStep, number>>;

/** How many of the rows each step is done with */
export const stepCounts = (rows: readonly ImportRow[]): ImportStepCounts => {
  const count = (step: ImportStep) => rows.filter((row) => row.step === step).length;
  return { publish: count('publish'), update: count('update'), add: count('add') };
};

/** An entry of the file as a list shows it */
export interface ImportRow {
  draft: IcsDraft;
  group: ImportGroup;
  isShown: boolean;
  /** Unset until it was searched for */
  entry?: ImportEntry | undefined;
  /** What publishing does with it; none: nothing to do */
  step?: ImportStep | undefined;
}

export const importRows = (
  state: Pick<ImportState, 'drafts' | 'entries' | 'choices' | 'hidden' | 'settings'>
): ImportRow[] =>
  (state.drafts ?? []).map((draft) => {
    const entry = state.entries[draft.uid];
    const group = importGroup(draft, entry, state.settings);
    return {
      draft,
      group,
      isShown: group !== 'private' && !state.hidden.includes(group),
      entry,
      step: entry && importStep(entry, state.choices[draft.uid]),
    };
  });

export function createImportStore(options: ImportStoreOptions = {}): ImportStore {
  const listeners = new Set<() => void>();
  let source = options.source ?? {};
  let state: ImportState = {
    entries: {},
    choices: {},
    results: {},
    ticked: [],
    hidden: ['past', 'skipped'],
    settings: parseImportSettings(undefined),
    searching: false,
    isRechecked: false,
  };
  let running: AbortController | undefined;
  let searches = 0;
  /** Copies are kept one after another, as each write reads those there */
  let keeping: Promise<unknown> = Promise.resolve();

  const set = (next: Partial<ImportState>): void => {
    state = { ...state, ...next };
    for (const listener of [...listeners]) listener();
  };

  const failed = (error: unknown, type: ImportProblem['type'] = 'failed'): void =>
    set({ problem: { type, reason: asError(error).message } });

  const findTarget = async (): Promise<ImportTarget | undefined> => {
    const target = await loadImportTarget(source);
    if (!target) set({ problem: { type: 'noPostType', reason: source.postType ?? '' } });
    return target;
  };

  const setEntry = (uid: string, entry: ImportEntry): void =>
    set({ entries: { ...state.entries, [uid]: entry } });

  const chosen = (uids: readonly string[]): ImportEntry[] =>
    uids.flatMap((uid) => state.entries[uid] ?? []);

  const stepOf = (entry: ImportEntry) => importStep(entry, state.choices[entry.draft.uid]);

  /** Keeps what the file says of the user's own event; the copy */
  const keepCopy = (entry: ImportEntry, taken: readonly string[]): ImportCopy => {
    const copy = copyAfter(entry, taken);
    const pubkey = knownPublicKey();
    // In test mode nothing is published: there is nothing to compare with later
    if (pubkey && !isDryRun()) {
      keeping = keeping.then(() => saveImportCopies(pubkey, { [entry.draft.uid]: copy }));
    }
    return copy;
  };

  const lookUp = async (drafts: readonly IcsDraft[]): Promise<ImportEntry[]> => {
    const target = await findTarget();
    if (!target) return [];
    const pubkey = knownPublicKey();
    if (!pubkey) return findImportEntries(target, drafts);
    return findImportEntries(target, drafts, { pubkey, copies: await readImportCopies(pubkey) });
  };

  const setFound = (found: readonly ImportEntry[]): void => {
    const entries = Object.fromEntries(found.map((entry) => [entry.draft.uid, entry]));
    set({ entries: { ...state.entries, ...entries } });
    // Published another way and the same as the file: its next changes are the file's
    for (const entry of found) {
      if (entry.status === 'published' && !entry.copy) keepCopy(entry, []);
    }
  };

  /** Looks for the entries listed: those hidden (past, skipped) only once they are shown */
  const search = async (): Promise<void> => {
    const rows = importRows(state).filter(({ isShown, entry }) => isShown && !entry);
    const current = ++searches;
    if (rows.length === 0) return set({ searching: false });
    set({ searching: true, problem: undefined });
    const found = await lookUp(rows.map(({ draft }) => draft)).catch(asError);
    if (current !== searches) return;
    if (found instanceof Error) failed(found);
    else setFound(found);
    set({ searching: false });
  };

  const searchAgain = (): Promise<void> => {
    set({ entries: {} });
    return search();
  };

  const setSettings = (settings: ImportSettings): void => {
    set({ settings });
    // One not skipped anymore wasn't looked for
    void search();
  };

  /** Changes what is kept; whether it could be */
  const settle = async (change: (settings: ImportSettings) => ImportSettings): Promise<boolean> => {
    set({ problem: undefined });
    try {
      await options.beforeKeep?.();
      const kept = await changeImportSettings(change, options.keptLabel?.() ?? 'Calendar import');
      if (kept.success) setSettings(kept.data);
      else failed(kept.error);
      return kept.success;
    } catch (error) {
      failed(error);
      return false;
    }
  };

  /** Signed in only now: whether what was picked is still what it seemed */
  const isStillSo = async (uids: readonly string[]): Promise<boolean> => {
    if (knownPublicKey()) return true;
    const steps = () =>
      chosen(uids)
        .map((entry) => stepOf(entry) ?? '')
        .join();
    const before = steps();
    await getPublicKey();
    await searchAgain();
    const isSame = steps() === before;
    if (!isSame) set({ isRechecked: true });
    return isSame;
  };

  /** An entry was published, updated or added */
  const imported = (target: ImportTarget, done: ImportedEvent): void => {
    const { uid, event, step, taken } = done;
    const entry = state.entries[uid];
    if (!entry) return;
    const { [uid]: _done, ...choices } = state.choices;
    set({
      results: { ...state.results, [uid]: done },
      ticked: state.ticked.filter((other) => other !== uid),
      choices,
    });
    if (step === 'add' || event.pubkey !== knownPublicKey()) return;
    const copy = keepCopy(step === 'update' ? entry : { ...entry, differences: [] }, taken);
    setEntry(uid, importedEntry(target.post, entry, event, copy));
  };

  const run: ImportStore['run'] = async (uids, action) => {
    if (state.progress) return;
    const stop = new AbortController();
    running = stop;
    set({
      isRechecked: false,
      problem: undefined,
      report: undefined,
      progress: { done: 0, count: uids.length },
    });
    try {
      if (!(await isStillSo(uids))) return;
      const target = await findTarget();
      if (!target) return;
      const entries = chosen(uids).filter((entry) => {
        const step = stepOf(entry);
        return action ? step : step && step !== 'add';
      });
      const report = await publishImport({
        target,
        entries,
        choices: state.choices,
        ...(action ? { action } : {}),
        onProgress: (done) => set({ progress: { done, count: entries.length } }),
        onDone: (done) => imported(target, done),
        signal: stop.signal,
      });
      const errors = report.failed.flatMap(({ uid, error }) => (uid ? [[uid, error]] : []));
      set({ report, results: { ...state.results, ...Object.fromEntries(errors) } });
    } catch (error) {
      failed(error);
    } finally {
      set({ progress: undefined });
      // What failed to load stays said: a search would clear it
      if (!state.problem) void search();
    }
  };

  return {
    get: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    connect: () => {
      const read = async () => setSettings(await readImportSettings());
      void read();
      const stops = [
        watchKeptValue('private', IMPORT_SETTINGS_KEY, () => void read()),
        // Which events are the user's own depends on who it is
        onKnownPublicKeyChange(() => {
          if (!state.progress) void searchAgain();
        }),
      ];
      return () => {
        running?.abort();
        for (const stop of stops) stop();
      };
    },
    setSource: (next) => {
      source = next;
      void searchAgain();
    },
    open: async (file) => {
      set({ problem: undefined });
      try {
        // The date field writes each entry's day, for the list
        await loadFieldsFor(CALENDAR_EVENT_MANIFEST);
        const drafts = uniqueDrafts(icsToDrafts(await file.text()));
        running?.abort();
        set({
          drafts,
          choices: {},
          results: {},
          ticked: [],
          report: undefined,
          isRechecked: false,
        });
      } catch (error) {
        failed(error, 'notRead');
        return;
      }
      await searchAgain();
    },
    setHidden: (hidden) => {
      set({ hidden });
      void search();
    },
    setTicked: (ticked) => set({ ticked }),
    tick: (uid, ticked) => {
      const others = state.ticked.filter((other) => other !== uid);
      set({ ticked: ticked ? [...others, uid] : others });
    },
    choose: (uid, choice) => set({ choices: { ...state.choices, [uid]: choice } }),
    skip: async (uids, skipped) => {
      set({ ticked: state.ticked.filter((uid) => !uids.includes(uid)) });
      await settle((settings) => {
        const others = settings.skipped.filter((uid) => !uids.includes(uid));
        return { ...settings, skipped: skipped ? [...others, ...uids] : others };
      });
    },
    run,
    runNew: async (uids, { calendars, answer, name }) => {
      set({ problem: undefined });
      try {
        const action = {
          calendars: await importCalendars(calendars, source.relays),
          ...(answer ? { answer } : {}),
        };
        const kept = { id: newImportId(), name: name.trim(), ...action };
        const isKept =
          !kept.name ||
          (await settle((settings) => ({ ...settings, actions: [...settings.actions, kept] })));
        if (isKept) await run(uids, action);
      } catch (error) {
        failed(error);
      }
    },
    stop: () => running?.abort(),
    keepPublished: (uid) => {
      const entry = state.entries[uid];
      if (!entry) return;
      const same: ImportEntry = { ...entry, status: 'published', differences: [] };
      setEntry(uid, { ...same, copy: keepCopy(same, []) });
    },
    form: async (uid) => {
      const entry = state.entries[uid];
      if (!entry) return undefined;
      try {
        const target = await findTarget();
        return target && importForm(target, entry, state.choices[uid]);
      } catch (error) {
        failed(error);
        return undefined;
      }
    },
    publishedInForm: async (uid, event) => {
      const entry = state.entries[uid];
      if (!entry) return;
      try {
        const target = await findTarget();
        // Checked by the user as a whole: the file says nothing they haven't seen
        const taken = Object.keys(entry.draft.formData);
        const step = entry.isOwn ? 'update' : 'publish';
        if (target) imported(target, { uid, event, step, taken });
      } catch (error) {
        failed(error);
      }
    },
    addLink: async (link) => {
      await settle((settings) => ({
        ...settings,
        links: [...settings.links, { id: newImportId(), ...link }],
      }));
    },
    removeLink: async (id) => {
      await settle((settings) => ({
        ...settings,
        links: settings.links.filter((link) => link.id !== id),
      }));
    },
    removeAction: async (id) => {
      await settle((settings) => ({
        ...settings,
        actions: settings.actions.filter((action) => action.id !== id),
      }));
    },
  };
}
