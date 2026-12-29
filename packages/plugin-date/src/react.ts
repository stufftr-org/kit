/** @stufftr/plugin-date/react - Dates and times as React components */

import { fieldInput, strComponent } from '@stufftr/ui/react';
import type { StrDateInput as StrDateInputElement, StrDateView as StrDateViewElement } from './web';

/** The input of a `StrDate` field */
export const StrDateInput = /* @__PURE__ */ fieldInput<StrDateInputElement>(
  'str-date-input',
  () => import('./web')
);

/** A `StrDate` field’s value */
export const StrDateView = /* @__PURE__ */ strComponent<StrDateViewElement>(
  'str-date-view',
  () => import('./web')
);
