import { strComponent } from '@stufftr/ui/react';
import type { StrSearchList as StrSearchListElement } from '@stufftr/ui/web/search-list';

const EVENTS = { onPick: 'str-search-list-pick', onClose: 'str-search-list-close' } as const;

/** The results of a search, under its text field */
export const StrSearchList = /* @__PURE__ */ strComponent<StrSearchListElement, typeof EVENTS>(
  'str-search-list',
  () => import('@stufftr/ui/web/search-list'),
  EVENTS
);
