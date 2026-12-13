/**
 * @stufftr/plugins/registerAll - Plugins as data
 *
 * `registerAll([{ sort: 'field', id: 'stars', type: 'number', load }, …])` passes each item to
 * its sort's register function: for stubs (autoload), the CDN bundle, and plugins named by
 * installed manifests (#561). A package that adds a sort (payment methods) makes it known with
 * `addSort`, so `core` and this package needn't know every domain's sorts.
 */

import { type Action, registerAction } from './actions';
import { type Component, registerComponent } from './components';
import { registerField } from './fields';
import type { FieldPlugin } from './types';
import { registerView, type View } from './views';

/** A plugin as data: its sort and the item its sort's register function takes */
export type SortedPlugin =
  | ({ sort: 'field' } & FieldPlugin)
  | ({ sort: 'view' } & View)
  | ({ sort: 'action' } & Action)
  | ({ sort: 'component' } & Component)
  | ({ sort: string } & { id: string; [key: string]: unknown });

type Register = (item: never) => () => void;

// Module state: the sorts and their register functions
const sorts = new Map<string, Register>([
  ['field', registerField as Register],
  ['view', registerView as Register],
  ['action', registerAction as Register],
  ['component', registerComponent as Register],
]);

/** Makes a package's sort known to `registerAll` (e.g. `paymentMethod`) */
export const addSort = <T>(sort: string, register: (item: T) => () => void): void => {
  sorts.set(sort, register as Register);
};

/**
 * Registers each plugin with its sort's function; returns the function that removes them all.
 * A plugin of an unknown sort is skipped (its package isn't loaded).
 */
export function registerAll(plugins: readonly SortedPlugin[]): () => void {
  const undo = plugins.flatMap(({ sort, ...item }) => {
    const register = sorts.get(sort);
    return register ? [register(item as never)] : [];
  });
  return () => {
    for (const fn of undo) fn();
  };
}
