/**
 * @stufftr/render/persist - Keeping a page's state between visits (#713, Q28), without a UI
 * framework: the state at each pointer of the manifest's `persist` (`@stufftr/manifest`'s
 * `envelopePersist`) is read back when the page starts and written, shortly after it changes,
 * through `keeping` (the app's: `@stufftr/web` keeps it with `@stufftr/ui`'s keepers, asking the
 * user before anything leaves the device; a target nothing keeps in falls back, e.g.
 * `space:community` to the private space or this device). `space:community` is the group space
 * the host names (`/host/space`: `pageKeepTarget`); without one it falls back. Each value is kept under
 * `<page>#<pointer>`: the page is the manifest's address (`30078:<pubkey>:<d>`) when it was
 * published, else its id. A page's state never goes to the settings all the user's apps share
 * (`nostr`, `REFUSED_PERSIST_TARGETS`): neither the manifest's nor the app's `persist` reaches it.
 */

import { persistProblem, REFUSED_PERSIST_TARGETS } from '@stufftr/manifest/envelopePersist';
import { HOST_PATH, type HostState, type RenderRuntime, type StateChange } from './runtime';

/** Reads and writes kept values by target and key (`@stufftr/ui`'s `readKeptValue`/`writeKeptValue`) */
export interface PersistKeeping {
  /** The value kept; `data` undefined when nothing is */
  read: (target: string, key: string) => Promise<{ success: boolean; data?: unknown }>;
  /** Keeps `value`; `label` names it for the user when they are asked */
  write: (target: string, key: string, value: unknown, label: string) => Promise<unknown>;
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
}

/** How long a persisted value stays unchanged before it is written (ms) */
export const PERSIST_DELAY_MS = 500;

/** The key a page's value at `pointer` is kept under */
export const persistKey = (page: string, pointer: string): string => `${page}#${pointer}`;

const refused = (target: string): boolean => REFUSED_PERSIST_TARGETS.includes(target);

/** A community's values: kept in the group space the page runs in */
export const COMMUNITY_PERSIST_TARGET = 'space:community';

/**
 * The target a value is kept in on this page: `space:community` in the group space the host names
 * (`/host/space`): `space:community:<id>`, which `@stufftr/ui`'s keepers find (and fall back from
 * when that space isn't open here); without one, `space:community` itself, which falls back. Any
 * other target as it is (an app's `space:community:<id>` names its community itself)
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
    else if (persistProblem(pointer, 'local') === undefined && !refused(target)) {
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
 * is still waiting
 */
export function keepState(runtime: RenderRuntime, options: KeepStateOptions): () => void {
  const { page, keeping, delayMs = PERSIST_DELAY_MS } = options;
  const persist = Object.fromEntries(
    Object.entries(options.persist).filter(([, target]) => !refused(target))
  );
  const label = options.label ?? ((pointer: string) => `${page} ${pointer}`);
  const pointers = Object.keys(persist);
  /** Changed since the page started: not replaced by what was kept */
  const changed = new Set<string>();
  const waiting = new Set<string>();
  let restoring = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Where `pointer` is kept now: its target, a community's in the host's space */
  const targetOf = (pointer: string): string | undefined => {
    const target = persist[pointer];
    return target === undefined
      ? undefined
      : pageKeepTarget(target, runtime.store.get(HOST_PATH) as HostState | undefined);
  };

  const flush = (): void => {
    clearTimeout(timer);
    timer = undefined;
    for (const pointer of waiting) {
      const target = targetOf(pointer);
      if (target === undefined) continue;
      const value = runtime.store.get(pointer);
      void keeping.write(target, persistKey(page, pointer), value, label(pointer)).catch(() => {});
    }
    waiting.clear();
  };

  const stop = runtime.subscribe((changes: StateChange[]) => {
    if (restoring) return;
    for (const pointer of pointers) {
      if (!changes.some((change) => touches(change.path, pointer))) continue;
      changed.add(pointer);
      waiting.add(pointer);
    }
    if (waiting.size === 0) return;
    clearTimeout(timer);
    timer = setTimeout(flush, delayMs);
  });

  for (const pointer of pointers) {
    const target = targetOf(pointer) as string;
    void keeping
      .read(target, persistKey(page, pointer))
      .then((kept) => {
        if (!kept.success || kept.data === undefined || changed.has(pointer)) return;
        restoring = true;
        try {
          runtime.set(pointer, kept.data);
        } finally {
          restoring = false;
        }
      })
      .catch(() => {});
  }

  return () => {
    stop();
    flush();
  };
}
