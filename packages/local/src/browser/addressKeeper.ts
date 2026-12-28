/**
 * The page's address as a place to keep values (`persist`): what is open in an app made from a
 * manifest, e.g. `#chat=…` or `#manifest=…&section=…`. A reload, a link and the browser's Back then
 * work, and anything outside the manifest opens something by changing the address. Only for the
 * app's own `persist` (`<str-dashboard .persist>`): a manifest can't name it.
 */

import { ok } from '@stufftr/core/helpers/result';
import { type Keeper, registerKeeper } from '../keep';

/** The target of the page's address */
export const ADDRESS_KEEPER = 'address';

/** The value's name in the address: the last part of its pointer (`app#private:/chat` → `chat`) */
const nameOf = (key: string): string => key.slice(key.lastIndexOf('/') + 1);

const params = (): URLSearchParams => new URLSearchParams(location.hash.slice(1));

function addressKeeper(): Keeper {
  // Changed and not in the address yet: values that change together are one step for Back
  const changed = new Map<string, string>();
  const apply = (): void => {
    const next = params();
    for (const [name, value] of changed) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    changed.clear();
    const hash = next.size > 0 ? `#${next}` : '';
    if (`${next}` === `${params()}`) return;
    history.pushState(null, '', `${location.pathname}${location.search}${hash}`);
  };
  return {
    // One that isn't in the address is empty, not unknown: Back closes what was open
    read: async (key) => ok(params().get(nameOf(key)) ?? ''),
    write: async (key, value) => {
      if (changed.size === 0) queueMicrotask(apply);
      changed.set(nameOf(key), typeof value === 'string' ? value : '');
      return ok(undefined);
    },
    watch: (_key, onChange) => {
      addEventListener('popstate', onChange);
      return () => removeEventListener('popstate', onChange);
    },
    reach: 'device',
  };
}

/** Keeps values named `address` in an app's `persist` in the page's address; returns its removal */
export const registerAddressKeeper = (): (() => void) =>
  registerKeeper(ADDRESS_KEEPER, addressKeeper());
