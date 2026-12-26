/**
 * @stufftr/render/persist - Keeping a page's state between visits (#713, Q28), without a UI
 * framework: the state at each pointer of the manifest's `persist` (`@stufftr/manifest`'s
 * `envelopePersist`) is read back when the page starts and written, shortly after it changes,
 * through `keeping` (the app's: `@stufftr/web` keeps it with `@stufftr/ui`'s keepers, asking the
 * user before anything leaves the device; a target nothing keeps in falls back, e.g.
 * `community` to the private space or this device). `community` is the group space
 * the host names (`/host/space`: `pageKeepTarget`); without one it falls back. Each value is kept under
 * `<page>#<pointer>`: the page is the manifest's address (`30078:<pubkey>:<d>`) when it was
 * published, else its id. A page's state never goes to the settings all the user's apps share
 * (`nostr`, `REFUSED_PERSIST_TARGETS`): neither the manifest's nor the app's `persist` reaches it.
 * A private value (`SpecRuntime.keepPrivate`) is kept under a key of its own, read only while its
 * path is private: a later version of the manifest without the component it is for never gets it.
 * It is never kept for a group.
 */

import { asError } from '@stufftr/core/helpers/result';
import { formatAddress, parseAddress } from '@stufftr/core/nostr/address';
import { persistProblem, REFUSED_PERSIST_TARGETS } from '@stufftr/manifest/envelopePersist';
import { bareRefAuthor, isRegisteredRef } from '@stufftr/manifest/lookup';
import { HOST_PATH, type HostState, type RenderRuntime, type StateChange } from './runtime';

/** Reads and writes kept values by target and key (`@stufftr/ui`'s `readKeptValue`/`writeKeptValue`) */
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

const refused = (target: string): boolean => REFUSED_PERSIST_TARGETS.includes(target);

/** A community's values: kept in the group space the page runs in */
export const COMMUNITY_PERSIST_TARGET = 'community';

/** The reader's private space */
const PRIVATE_PERSIST_TARGET = 'private';

/**
 * The target a value is kept in on this page: `community` in the group space the host names
 * (`/host/space`): `community:<id>`, which `@stufftr/ui`'s keepers find (and fall back from
 * when that space isn't open here); without one, `community` itself, which falls back. Any
 * other target as it is (an app's `community:<id>` names its community itself)
 */
export function pageKeepTarget(target: string, host: HostState | undefined): string {
  const id = host?.space?.id;
  return target === COMMUNITY_PERSIST_TARGET && typeof id === 'string' && id !== ''
    ? `${COMMUNITY_PERSIST_TARGET}:${id}`
    : target;
}

/**
 * The manifest's `persist` with the app's over it (the app overrides, as with `hideParts`): an
 * entry replaces the manifest's, `null` takes it out. The app's own targets are allowed, not
 * `nostr`; its pointers are checked as the manifest's are (not `/host`, not a post's fields)
 */
export function mergePersist(
  manifest: Readonly<Record<string, string>> = {},
  app: Readonly<Record<string, string | null>> = {}
): Record<string, string> {
  const merged: Record<string, string> = { ...manifest };
  for (const [pointer, target] of Object.entries(app)) {
    if (target === null) delete merged[pointer];
    else if (persistProblem(pointer, 'device') === undefined && !refused(target)) {
      merged[pointer] = target;
    }
  }
  return merged;
}

/** Whether a change at `path` touches the value at `pointer` (it, inside it, or a parent of it) */
const touches = (path: string, pointer: string): boolean =>
  path === pointer || path.startsWith(`${pointer}/`) || pointer.startsWith(`${path}/`);

/**
 * Keeps the state of `runtime` at the persisted pointers: reads each back (unless the user changed
 * it meanwhile), then writes it after it changed (`delayMs`). Returns the stop, which writes what
 * is still waiting.
 *
 * A community value follows its place (#691, 7973313764): when `/host/space` changes it is read
 * again from the new group (its value there, else the page's own), and a write still waiting
 * goes to the place it was made for; values kept elsewhere stay. With `keeping.watch` another
 * member's change shows while the page is open, unless the reader's own is still waiting; a
 * value read this way isn't written back
 */
export function keepState(runtime: RenderRuntime, options: KeepStateOptions): () => void {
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
  const initial = new Map(pointers.map((pointer) => [pointer, runtime.store.get(pointer)]));
  let restoring = false;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Where `pointer` is kept now: its target, a community's in the host's space */
  const targetOf = (pointer: string): string | undefined => {
    const target = persist[pointer];
    if (target === undefined) return undefined;
    if (runtime.isPrivate(pointer) && target.split(':')[0] === COMMUNITY_PERSIST_TARGET)
      return PRIVATE_PERSIST_TARGET;
    return pageKeepTarget(target, runtime.store.get(HOST_PATH) as HostState | undefined);
  };
  const keyOf = (pointer: string): string =>
    (runtime.isPrivate(pointer) ? privatePersistKey : persistKey)(page, pointer);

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
    const valueNow = (): unknown => (given ? given[0] : runtime.store.get(pointer));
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
      ? new Map(writes.map((w) => [w.pointer, [runtime.store.get(w.pointer)]]))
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
      runtime.set(pointer, value);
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

  const stop = runtime.subscribe((changes: StateChange[]) => {
    if (restoring) return;
    if (changes.some((change) => touches(change.path, `${HOST_PATH}/space`))) moved();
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
    if (runtime.isPrivate(pointer)) known.add(pointer);
    follow(pointer, targetOf(pointer) as string, false);
  };
  for (const pointer of pointers) start(pointer);
  // One that became private is read again, from where private values are kept
  const stopPrivate = runtime.onPrivate(() => {
    for (const pointer of pointers)
      if (!known.has(pointer) && runtime.isPrivate(pointer)) start(pointer);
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

/**
 * The key a page's values (and the reader's choices where they go) are kept under: its address
 * (`src`, author and d tag); a bare id the app registered, or the id of a manifest the app set
 * inline, as it is; a bare id found on relays with its author (`<pubkey>:<id>`), since anyone may
 * publish a manifest with any id (review on #705); undefined when nothing names it
 */
export function keptPageKey(src: string | undefined, id: string | undefined): string | undefined {
  if (!src) return id;
  const parts = parseAddress(src);
  if (parts?.d) return formatAddress(parts);
  if (isRegisteredRef(src)) return id;
  const author = bareRefAuthor(src);
  return author && id ? `${author}:${id}` : undefined;
}
