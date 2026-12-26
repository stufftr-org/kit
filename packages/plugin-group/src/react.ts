/** @stufftr/plugin-group/react - Groups as React components */

import { fieldInput, strComponent } from '@stufftr/ui/react';
import type {
  StrGroupInput as StrGroupInputElement,
  StrGroupView as StrGroupViewElement,
} from './web';

/** The input of a `StrGroup` field */
export const StrGroupInput = /* @__PURE__ */ fieldInput<StrGroupInputElement>(
  'str-group-input',
  () => import('./web')
);

/** A `StrGroup` field’s value */
export const StrGroupView = /* @__PURE__ */ strComponent<StrGroupViewElement>(
  'str-group-view',
  () => import('./web')
);
