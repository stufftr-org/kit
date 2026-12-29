/**
 * @stufftr/local - Keeping state between visits (#713): the value at each pointer of `persist` is
 * read back at the start and written, shortly after it changes, through `keeping` (`choiceKeeping`:
 * the registered keepers, where the user agreed). The state is anyone's (`KeptState`): a drawn
 * manifest's runtime, a component's own.
 *
 * Each value is kept under `<page>#<pointer>`; the page is e.g. the manifest's address. `community`
 * is the group space named at `/host/space` (`pageKeepTarget`); without one it falls back. Nothing
 * goes to the settings all the user's apps share (`nostr`).
 *
 * A private value (`isPrivate`) is kept under a key of its own, read only while its path is private:
 * a later version of a manifest without the component it is for never gets it. It is never kept for
 * a group.
 */

import { asError } from '@stufftr/core/helpers/result';
import { DEVICE_KEEPER } from './keep';
import { keepPlaces } from './keepConsent';
import { COMMUNITY_KEEPER, communityTarget, isCommunityTarget } from './keepTargets';
import { readKeptValue, watchKeptValue, writeKeptValue } from './keptValues';

/** State with values at JSON Pointers, which tells when they change */
export interface KeptState {
  store: { get: (path: string) => unknown };
  set: (path: string, value: unknown) => void;
  subscribe: (listener: (changes: readonly { path: string }[]) => void) => () => void;
  /** Paths whose values are the reader's own */
  isPrivate: (path: string) => boolean;
  onPrivate: (listener: () => void) => () => void;
}

/** Where the state names the group space it runs in (`{ id }`) */
const SPACE_PATH = '/host/space';

/** Reads and writes kept values by target and key (`choiceKeeping`) */
export interface PersistKeeping {
  /** The value kept; `data` undefined when nothing is */
  read: (target: string, key: string) => Promise<{ success: boolean; data?: unknown }>;
  /**
   * Keeps `value`; `label` names it for the user when they are asked. `quiet` (the page is going
   * away): nothing is asked, a value the user hasn't placed yet stays on this device. Resolves to
   * a `Result` (`{ success: false, error }`: it wasn't kept) or rejects
   */
  write: (
    target: string,
    key: string,
    value: unknown,
    label: string,
    options?: { quiet?: boolean }
  ) => Promise<unknown>;
  /**
   * Before writing `values`: the user's say about the page's values (`all`), asked once per page
   * (#713): the keeping layer asks about every value of `all` not asked yet when one of `values`
   * would leave the device. Optional: without it, `write` alone decides
   */
  agree?: (values: readonly KeptEntry[], all: readonly KeptEntry[]) => Promise<unknown>;
  /**
   * Calls `onChange` when the value kept for `key` in `target` changes there (another member
   * of a group); returns the stop. Optional: without it values are read when the page starts and
   * when its place changes
   */
  watch?: (target: string, key: string, onChange: () => void) => () => void;
}

/** One persisted value of the page: where it goes, its key, its name for the user */
export interface KeptEntry {
  target: string;
  key: string;
  label: string;
}

export interface KeepStateOptions {
  /** Where each pointer is kept (the manifest's `persist`, the app's over it: `mergePersist`) */
  persist: Readonly<Record<string, string>>;
  /** The page: the manifest's address, else its id */
  page: string;
  keeping: PersistKeeping;
  /** Names a pointer's value for the user (default the page and the pointer) */
  label?: (pointer: string) => string;
  /** How long the state stays unchanged before it is written (ms) */
  delayMs?: number;
  /**
   * A value couldn't be kept (`error`: why; it is gone when the page closes), told once until it
   * is kept again, then without `error`
   */
  onUnsaved?: (entry: KeptEntry, error?: Error) => void;
}

/** How long a persisted value stays unchanged before it is written (ms) */
export const PERSIST_DELAY_MS = 500;

/** The key a page's value at `pointer` is kept under */
export const persistKey = (page: string, pointer: string): string => `${page}#${pointer}`;

/** The key a private value is kept under */
export const privatePersistKey = (page: string, pointer: string): string =>
  `${page}#private:${pointer}`;

/** The settings all the user's apps share: only written by components with their own button */
const refused = (target: string): boolean => target === 'nostr';

/** The reader's private space */
const PRIVATE_PERSIST_TARGET = 'private';

/**
 * The target a value is kept in here: `community` in the group space the state names, which falls
 * back when that space isn't open here; any other target as it is (an app's `community:<id>` names
 * its community itself)
 */
export function pageKeepTarget(target: string, space: unknown): string {
  const id = (space as { id?: unknown } | undefined)?.id;
  return target === COMMUNITY_KEEPER && typeof id === 'string' && id !== ''
    ? communityTarget(id)
    : target;
}

/**
 * Keeping through the user's choices: they are asked once per page, at the first change that would
 * leave this device, about every value it keeps (`keepPlaces`). `label` names the page in the
 * question; `beforeAsking` sees that something can ask it
 */
export const choiceKeeping = (label: string, beforeAsking?: () => void): PersistKeeping => ({
  read: (target, key) => readKeptValue(target, key),
  agree: (values, all) => {
    if (values.some((value) => value.target !== DEVICE_KEEPER)) beforeAsking?.();
    return keepPlaces(values, { label, alongside: all });
  },
  write: (target, key, value, name, options) =>
    writeKeptValue(target, key, value, { label: name, ...options }),
  watch: (target, key, onChange) => watchKeptValue(target, key, onChange),
});

/** Whether a change at `path` touches the value at `pointer` (it, inside it, or a parent of it) */
const touches = (path: string, pointer: string): boolean =>
  path === pointer || path.startsWith(`${pointer}/`) || pointer.startsWith(`${path}/`);

/**
 * Keeps `state` at the persisted pointers: reads each back (unless the user changed
 * it meanwhile), then writes it after it changed (`delayMs`). Returns the stop, which writes what
 * is still waiting.
 *
 * A community value follows its place (#691, 7973313764): when `/host/space` changes it is read
 * again from the new group (its value there, else the page's own), and a write still waiting
 * goes to the place it was made for; values kept elsewhere stay. With `keeping.watch` another
 * member's change shows while the page is open, unless the reader's own is still waiting; a
 * value read this way isn't written back
 */
export function keepState(state: KeptState, options: KeepStateOptions): () => void {
  const { page, keeping, delayMs = PERSIST_DELAY_MS } = options;
  const persist = Object.fromEntries(
    Object.entries(options.persist).filter(([, target]) => !refused(target))
  );
  const label = options.label ?? ((pointer: string) => `${page} ${pointer}`);
  const pointers = Object.keys(persist);
  /** The user's changes per pointer: a read started before one isn't shown */
  const edits = new Map<string, number>();
  /** Changed and not written yet, with the place each change was made for */
  const waiting = new Map<string, string>();
  /** The page's own values, shown in a place that keeps none */
  const initial = new Map(pointers.map((pointer) => [pointer, state.store.get(pointer)]));
  let restoring = false;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Where `pointer` is kept now: its target, a community's in the host's space */
  const targetOf = (pointer: string): string | undefined => {
    const target = persist[pointer];
    if (target === undefined) return undefined;
    if (state.isPrivate(pointer) && isCommunityTarget(target)) return PRIVATE_PERSIST_TARGET;
    return pageKeepTarget(target, state.store.get(SPACE_PATH));
  };
  const keyOf = (pointer: string): string =>
    (state.isPrivate(pointer) ? privatePersistKey : persistKey)(page, pointer);

  const entryOf = (pointer: string, target = targetOf(pointer)): KeptEntry | undefined =>
    target === undefined ? undefined : { target, key: keyOf(pointer), label: label(pointer) };

  /** The keys whose last write failed: told once, until one is kept again */
  const unsaved = new Set<string>();
  /** The write running per key: the next waits for it, so the newest value is written last */
  const writing = new Map<string, Promise<void>>();
  const writeOne = (
    entry: KeptEntry,
    pointer: string,
    quiet: boolean,
    given?: unknown[]
  ): Promise<void> => {
    // The value as it stands now, not when the write was asked for (#705); leaving a place,
    // the value it had there
    const valueNow = (): unknown => (given ? given[0] : state.store.get(pointer));
    const writeOptions = quiet ? { quiet } : undefined;
    const run = async (): Promise<void> => {
      const result = await keeping
        .write(entry.target, entry.key, valueNow(), entry.label, writeOptions)
        .then(
          (written) => written as { success?: boolean; error?: unknown } | undefined,
          (error: unknown) => ({ success: false, error })
        );
      if (result?.success === false) {
        if (unsaved.has(entry.key)) return;
        unsaved.add(entry.key);
        options.onUnsaved?.(entry, asError(result.error ?? 'Not kept'));
      } else if (unsaved.delete(entry.key)) {
        options.onUnsaved?.(entry);
      }
    };
    // Started at once when none is running (a page going away writes before it's gone)
    const running = writing.get(entry.key);
    const next = running ? running.then(run, run) : run();
    writing.set(entry.key, next);
    void next.finally(() => {
      if (writing.get(entry.key) === next) writing.delete(entry.key);
    });
    return next;
  };

  /**
   * The reader's own changes not settled yet per pointer: asked about or being written. Until
   * they are, another member's change isn't shown (it would be written back as the reader's,
   * or undo theirs); one that came meanwhile is read once they are (review 6471350205)
   */
  const settling = new Map<string, number>();
  const missed = new Set<string>();
  const settle = (pointer: string, done: Promise<unknown>): void => {
    settling.set(pointer, (settling.get(pointer) ?? 0) + 1);
    void done
      .catch(() => {})
      .then(() => {
        const left = (settling.get(pointer) ?? 1) - 1;
        if (left > 0) {
          settling.set(pointer, left);
          return;
        }
        settling.delete(pointer);
        const place = places.get(pointer);
        if (missed.delete(pointer) && place && !waiting.has(pointer))
          read(pointer, place.target, false);
      });
  };

  /**
   * Writes what changed, each to the place it was changed for; `quiet` when the page goes away:
   * nothing is asked then. `only`: those pointers, with their values now (leaving their place)
   */
  const flush = (quiet = false, only?: readonly string[]): void => {
    if (!only) {
      clearTimeout(timer);
      timer = undefined;
    }
    const due = [...waiting].filter(([pointer]) => !only || only.includes(pointer));
    const writes = due.flatMap(([pointer, target]) => {
      waiting.delete(pointer);
      const entry = entryOf(pointer, target);
      return entry ? [{ entry, pointer }] : [];
    });
    if (writes.length === 0) return;
    const values = only
      ? new Map(writes.map((w) => [w.pointer, [state.store.get(w.pointer)]]))
      : undefined;
    const write = () =>
      Promise.all(
        writes.map(({ entry, pointer }) => writeOne(entry, pointer, quiet, values?.get(pointer)))
      );
    const asked =
      !keeping.agree || quiet
        ? write()
        : keeping
            .agree(
              writes.map((w) => w.entry),
              pointers.flatMap((pointer) => entryOf(pointer) ?? [])
            )
            .catch(() => {})
            .then(write);
    for (const { pointer } of writes) settle(pointer, asked);
  };

  /** Shows a value read from its place, not written back */
  const show = (pointer: string, value: unknown): void => {
    restoring = true;
    try {
      state.set(pointer, value);
    } finally {
      restoring = false;
    }
  };

  /** Where each pointer is read from now, and the stop of its watch there */
  const places = new Map<string, { target: string; unwatch?: () => void }>();

  /**
   * Reads `pointer` from its place (unless the user changes it meanwhile). `orInitial`: a place
   * that keeps none shows the page's own value (a group chosen after the page started)
   */
  const read = (pointer: string, target: string, orInitial: boolean): void => {
    const edit = edits.get(pointer) ?? 0;
    const key = keyOf(pointer);
    void keeping
      .read(target, key)
      .then((kept) => {
        const current =
          !stopped && places.get(pointer)?.target === target && keyOf(pointer) === key;
        if (!current || !kept.success || (edits.get(pointer) ?? 0) !== edit) return;
        if (kept.data !== undefined) show(pointer, kept.data);
        else if (orInitial) show(pointer, initial.get(pointer));
      })
      .catch(() => {});
  };

  /** Follows `pointer` in `target`: read there, and watched for other members' changes */
  const follow = (pointer: string, target: string, orInitial: boolean): void => {
    places.get(pointer)?.unwatch?.();
    const key = keyOf(pointer);
    const unwatch = keeping.watch?.(target, key, () => {
      // The reader's own change still waiting, asked about or being written stays
      if (waiting.has(pointer) || settling.has(pointer)) missed.add(pointer);
      else read(pointer, target, false);
    });
    places.set(pointer, { target, ...(unwatch ? { unwatch } : {}) });
    read(pointer, target, orInitial);
  };

  /** The host's space changed: values whose place changed are read from the new one */
  const moved = (): void => {
    const leaving = pointers.filter((pointer) => targetOf(pointer) !== places.get(pointer)?.target);
    // What waits is written where it was made, with the value it had there
    flush(false, leaving);
    for (const pointer of leaving) follow(pointer, targetOf(pointer) as string, true);
  };

  const stop = state.subscribe((changes) => {
    if (restoring) return;
    if (changes.some((change) => touches(change.path, SPACE_PATH))) moved();
    let any = false;
    for (const pointer of pointers) {
      if (!changes.some((change) => touches(change.path, pointer))) continue;
      edits.set(pointer, (edits.get(pointer) ?? 0) + 1);
      waiting.set(pointer, targetOf(pointer) as string);
      any = true;
    }
    if (!any) return;
    clearTimeout(timer);
    timer = setTimeout(() => flush(), delayMs);
  });

  /** The pointers read under their private key */
  const known = new Set<string>();
  const start = (pointer: string): void => {
    if (state.isPrivate(pointer)) known.add(pointer);
    follow(pointer, targetOf(pointer) as string, false);
  };
  for (const pointer of pointers) start(pointer);
  // One that became private is read again, from where private values are kept
  const stopPrivate = state.onPrivate(() => {
    for (const pointer of pointers)
      if (!known.has(pointer) && state.isPrivate(pointer)) start(pointer);
  });

  return () => {
    stop();
    stopPrivate();
    stopped = true;
    for (const place of places.values()) place.unwatch?.();
    // Leaving the page asks nothing (#705): what the user hasn't placed yet stays on this device
    flush(true);
  };
}
