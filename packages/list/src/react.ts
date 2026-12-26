/** @stufftr/list/react - Lists (NIP-51) as React components */

import { fieldInput, strComponent } from '@stufftr/ui/react';
import type { StrListInput as StrListInputElement } from './web/listInput';
import type { StrListSave as StrListSaveElement } from './web/listSave';
import type { StrListView as StrListViewElement } from './web/listView';

const LIST_VIEW_EVENTS = { onChange: 'str-list-change', onSelect: 'str-list-item-select' } as const;

/** A list with its items */
export const StrListView = /* @__PURE__ */ strComponent<
  StrListViewElement,
  typeof LIST_VIEW_EVENTS
>('str-list-view', () => import('./web/listView'), LIST_VIEW_EVENTS);

const LIST_SAVE_EVENTS = { onChange: 'str-list-change' } as const;

/** Saves a post or page to the reader’s lists */
export const StrListSave = /* @__PURE__ */ strComponent<
  StrListSaveElement,
  typeof LIST_SAVE_EVENTS
>('str-list-save', () => import('./web/listSave'), LIST_SAVE_EVENTS);

/** The input of a `StrList` field */
export const StrListInput = /* @__PURE__ */ fieldInput<StrListInputElement>(
  'str-list-input',
  () => import('./web/listInput')
);
