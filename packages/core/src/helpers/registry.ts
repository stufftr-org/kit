/**
 * @stufftr/core/helpers - Registries: one implementation for every sort of plugin
 *
 * Items are registered by `id`. The same rules everywhere:
 * - **later registration wins**, so an app can replace a package's item; unregistering it
 *   brings the earlier one back;
 * - **every registration can be undone** (`register` returns the function);
 * - **any item can be lazy**: an item with `load` is a stub; `load(id)` runs the newest pending
 *   `load` of that id once, again after it failed (it typically imports a module that registers the full item). A stub
 *   registered after the full item goes below it: its module is loaded already and wouldn't
 *   register the item again, so the stub would hide it for good (#668).
 *
 * State lives in the closure of `createRegistry`, not in a class.
 */

/** What every registered item has */
export interface RegistryItem {
  id: string;
  /** Loads the full item (e.g. imports the module that registers it); run once by `load(id)` */
  load?: () => Promise<unknown>;
}

export interface RegisterOptions {
  /** Listed before the others (e.g. tried first); default: after them */
  first?: boolean;
}

export interface Registry<T extends RegistryItem> {
  /** Adds an item; returns the function that removes this registration */
  register: (item: T, options?: RegisterOptions) => () => void;
  /** The newest item registered with `id` */
  get: (id: string) => T | undefined;
  /** The current item of every id, in the order the ids were first registered (`first` aside) */
  list: () => readonly T[];
  /** Runs the newest pending `load` of `id` once, then answers `get(id)` */
  load: (id: string) => Promise<T | undefined>;
  /** Calls `listener` after every change; returns the function that stops it */
  onChange: (listener: () => void) => () => void;
}

export function createRegistry<T extends RegistryItem>(): Registry<T> {
  // Registrations by id, oldest first; the last one is current
  const byId = new Map<string, T[]>();
  // Ids in list order
  let order: string[] = [];
  const listeners = new Set<() => void>();
  const loading = new Map<string, Promise<unknown>>();
  const loaded = new WeakSet<T>();

  const changed = () => {
    for (const listener of [...listeners]) listener();
  };

  const get = (id: string): T | undefined => byId.get(id)?.at(-1);

  const register = (item: T, options: RegisterOptions = {}): (() => void) => {
    const stack = byId.get(item.id) ?? [];
    const full = item.load ? stack.findIndex((i) => !i.load) : -1;
    byId.set(
      item.id,
      full < 0 ? [...stack, item] : [...stack.slice(0, full), item, ...stack.slice(full)]
    );
    if (options.first) order = [item.id, ...order.filter((id) => id !== item.id)];
    else if (!order.includes(item.id)) order = [...order, item.id];
    changed();
    return () => {
      const current = byId.get(item.id) ?? [];
      const at = current.lastIndexOf(item);
      if (at < 0) return;
      const rest = [...current.slice(0, at), ...current.slice(at + 1)];
      if (rest.length > 0) byId.set(item.id, rest);
      else {
        byId.delete(item.id);
        order = order.filter((id) => id !== item.id);
      }
      changed();
    };
  };

  const load = async (id: string): Promise<T | undefined> => {
    const running = loading.get(id);
    if (running) {
      await running;
      return get(id);
    }
    const pending = [...(byId.get(id) ?? [])].reverse().find((i) => i.load && !loaded.has(i));
    if (!pending?.load) return get(id);
    loaded.add(pending);
    const run = pending
      .load()
      .catch((error: unknown) => {
        // E.g. offline: the next `load` tries again
        loaded.delete(pending);
        throw error;
      })
      .finally(() => loading.delete(id));
    loading.set(id, run);
    await run;
    return get(id);
  };

  return {
    register,
    get,
    list: () => order.flatMap((id) => get(id) ?? []),
    load,
    onChange: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
