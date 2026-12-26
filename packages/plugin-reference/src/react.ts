/** @stufftr/plugin-reference/react - References as React components */

import { fieldInput, strComponent } from '@stufftr/ui/react';
import type {
  StrReferenceInput as StrReferenceInputElement,
  StrReferenceView as StrReferenceViewElement,
} from './web';

/** The input of a `StrReference` field */
export const StrReferenceInput = /* @__PURE__ */ fieldInput<StrReferenceInputElement>(
  'str-reference-input',
  () => import('./web')
);

/** A `StrReference` field’s value */
export const StrReferenceView = /* @__PURE__ */ strComponent<StrReferenceViewElement>(
  'str-reference-view',
  () => import('./web')
);
