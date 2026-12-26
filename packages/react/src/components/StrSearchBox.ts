import { strComponent } from '@stufftr/ui/react';
import type { StrSearchBox as StrSearchBoxElement } from '@stufftr/ui/web/search-box';

const EVENTS = { onPick: 'str-search-pick' } as const;

/** A field that finds things as you type, with the searches it is given */
export const StrSearchBox = /* @__PURE__ */ strComponent<StrSearchBoxElement, typeof EVENTS>(
  'str-search-box',
  () => import('@stufftr/ui/web/search-box'),
  EVENTS
);
