/** The component lookup of `<str-render>` without its `components` property (#693) */

import type { ComponentLookup } from '@stufftr/render/components';
import { registryLookup } from '@stufftr/render/registry';

// The registered components, wherever `<str-render>` is loaded from (a feed's post card too)
let fallbackLookup: ComponentLookup = registryLookup;

/** The component lookup `<str-render>` uses without its `components` property */
export const defaultLookup = (): ComponentLookup => fallbackLookup;

/** Sets the default component lookup (default: the registered components', `registryLookup`) */
export const setDefaultLookup = (lookup: ComponentLookup): void => {
  fallbackLookup = lookup;
};
