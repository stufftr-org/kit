/** The component lookup of `<str-render>` without its `components` property (#693) */

import type { ComponentLookup } from '@stufftr/render/components';

let fallbackLookup: ComponentLookup = () => undefined;

/** The component lookup `<str-render>` uses without its `components` property */
export const defaultLookup = (): ComponentLookup => fallbackLookup;

/** Sets the default component lookup (the catalog sets the registered components') */
export const setDefaultLookup = (lookup: ComponentLookup): void => {
  fallbackLookup = lookup;
};
